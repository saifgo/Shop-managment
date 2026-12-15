<?php

declare(strict_types=1);

namespace App\Application\Storefront;

use App\Application\Sales\CartService;
use App\Application\Sales\OrderService;
use App\Domain\Customer\CustomerType;
use App\Domain\Sales\OrderStatus;
use App\Domain\Shared\EntityId;
use App\Infrastructure\Persistence\Entity\Customer\Address;
use App\Infrastructure\Persistence\Entity\Customer\Contact;
use App\Infrastructure\Persistence\Entity\Customer\Customer;
use App\Infrastructure\Persistence\Entity\Customer\CustomerIdentity;
use App\Infrastructure\Persistence\Entity\Sales\Order;
use App\Infrastructure\Persistence\UnitOfWork;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

/**
 * Guest checkout. No account: the customer is found or created from the phone number, the order is placed
 * through OrderService exactly like a portal order, and a private token lets the buyer follow it.
 */
final class StorefrontCheckoutService
{
    public const MAX_LINES = 40;
    public const MAX_QUANTITY = 99;
    private const PHONE_IDENTITY = 'phone';

    public function __construct(
        private EntityManagerInterface $entityManager,
        private StorefrontContext $context,
        private StorefrontCatalogService $catalog,
        private CartService $cartService,
        private OrderService $orderService,
        private UnitOfWork $unitOfWork,
    ) {
    }

    /**
     * @param list<array{variant_id: string, quantity: int|string}> $items
     *
     * @return array<string, mixed>
     */
    public function quote(array $items): array
    {
        $items = $this->normalizeItems($items, dropUnavailable: true);
        if ($items['lines'] === []) {
            return ['lines' => [], 'removed' => $items['removed'], 'total' => '0.000', 'item_count' => 0, 'valid' => false, 'currency' => 'TND'];
        }

        return $this->publicQuote($this->cartService->validate($this->context->user(), $items['lines']), $items['removed']);
    }

    /**
     * @param array{
     *     items: list<array{variant_id: string, quantity: int|string}>,
     *     name: string, phone: string, email?: string|null,
     *     governorate: string, city: string, address: string, postal_code?: string|null,
     *     note?: string|null, idempotency_key: string
     * } $data
     *
     * @return array{reference: string, token: string, total: string}
     */
    public function placeOrder(array $data): array
    {
        $phone = self::normalizePhone($data['phone']);
        if ($phone === null) {
            throw new UnprocessableEntityHttpException('Ce numéro de téléphone ne semble pas valide.');
        }

        $items = $this->normalizeItems($data['items'], dropUnavailable: false)['lines'];
        if ($items === []) {
            throw new UnprocessableEntityHttpException('Votre panier est vide.');
        }

        return $this->unitOfWork->transactional(function () use ($data, $phone, $items): array {
            $customer = $this->findOrCreateCustomer($data, $phone);
            // OrderService looks the customer up in the database, so it must be written first.
            $this->unitOfWork->flush();
            $notes = $this->orderNotes($data, $phone);

            try {
                $created = $this->orderService->create(
                    $this->context->user(),
                    $items,
                    $customer->getId(),
                    $notes,
                    'store:'.$data['idempotency_key'],
                );
            } catch (BadRequestHttpException $e) {
                // CartService refuses lines it cannot sell (stock policy, inactive variant): say it in the shop's words.
                if (str_contains($e->getMessage(), 'stock policy') || str_contains($e->getMessage(), 'not available')) {
                    throw new UnprocessableEntityHttpException('Certaines pièces ne sont plus disponibles. Revoyez votre panier.', $e);
                }

                throw $e;
            }

            /** @var Order $order */
            $order = $this->entityManager->getRepository(Order::class)->find($created['id']);
            if ($order->getTrackingToken() === null) {
                $order->markPlacedOnStorefront(self::token());
                $this->unitOfWork->flush();
            }

            return [
                'reference' => $order->getReference(),
                'token' => (string) $order->getTrackingToken(),
                'total' => StorefrontCatalogService::roundMillimes($order->getGrandTotal()->amount()),
            ];
        });
    }

    /** @return array<string, mixed> */
    public function track(string $token): array
    {
        $order = $this->entityManager->getRepository(Order::class)->findOneBy([
            'trackingToken' => $token,
            'companyId' => $this->context->companyId()->toString(),
        ]);

        if (!$order instanceof Order) {
            throw new NotFoundHttpException('Commande introuvable.');
        }

        $items = [];
        foreach ($order->getItems() as $item) {
            $items[] = [
                'product_name' => $item->getProductName(),
                'variant_name' => $item->getVariantName(),
                'quantity' => (int) $item->getQuantityOrdered()->amount(),
                'line_total' => StorefrontCatalogService::roundMillimes($item->getLineTotal()->amount()),
            ];
        }

        $history = [];
        foreach ($order->getStatusHistory() as $entry) {
            $history[] = ['status' => $entry->getToStatus()->value, 'at' => $entry->getCreatedAt()->format(DATE_ATOM)];
        }

        $address = null;
        foreach ($order->getCustomer()->getAddresses() as $candidate) {
            if ($candidate->isDefault()) {
                $address = $candidate;
            }
        }

        return [
            'reference' => $order->getReference(),
            'status' => $order->getStatus()->value,
            'step' => self::step($order->getStatus()),
            'cancelled' => $order->getStatus() === OrderStatus::Cancelled,
            'created_at' => $order->getCreatedAt()->format(DATE_ATOM),
            'confirmed_at' => $order->getConfirmedAt()?->format(DATE_ATOM),
            'history' => $history,
            'customer_name' => $order->getCustomer()->getDisplayName(),
            'city' => $address?->getCity(),
            'items' => $items,
            'total' => StorefrontCatalogService::roundMillimes($order->getGrandTotal()->amount()),
            'currency' => $order->getCurrency(),
        ];
    }

    /** Reference + phone → tracking token. Same answer for a wrong reference and a wrong phone. */
    public function lookup(string $reference, string $phone): string
    {
        $phone = self::normalizePhone($phone);
        $order = $this->entityManager->getRepository(Order::class)->findOneBy([
            'reference' => strtoupper(trim($reference)),
            'companyId' => $this->context->companyId()->toString(),
            'channel' => 'storefront',
        ]);

        if ($phone !== null && $order instanceof Order && $order->getTrackingToken() !== null) {
            foreach ($order->getCustomer()->getIdentities() as $identity) {
                if ($identity->getType() === self::PHONE_IDENTITY && $identity->getValue() === $phone) {
                    return $order->getTrackingToken();
                }
            }
        }

        throw new NotFoundHttpException('Aucune commande ne correspond à cette référence et ce numéro.');
    }

    /** Progress shown to the buyer: 1 received, 2 confirmed, 3 ready, 4 delivered; 0 when cancelled. */
    public static function step(OrderStatus $status): int
    {
        return match ($status) {
            OrderStatus::Draft, OrderStatus::Submitted => 1,
            OrderStatus::Confirmed, OrderStatus::PartiallyAllocated => 2,
            OrderStatus::ReadyToDeliver, OrderStatus::PartiallyDelivered => 3,
            OrderStatus::Delivered => 4,
            OrderStatus::Cancelled => 0,
        };
    }

    /** Tunisian numbers become +216XXXXXXXX; other international numbers keep their country code. */
    public static function normalizePhone(string $raw): ?string
    {
        $raw = trim($raw);
        $international = str_starts_with($raw, '+') || str_starts_with($raw, '00');
        $digits = preg_replace('/\D+/', '', $raw) ?? '';

        if (str_starts_with($raw, '00')) {
            $digits = substr($digits, 2);
        }

        if (!$international && strlen($digits) === 8) {
            return '+216'.$digits;
        }

        if (str_starts_with($digits, '216')) {
            return strlen($digits) === 11 ? '+'.$digits : null;
        }

        return $international && strlen($digits) >= 8 && strlen($digits) <= 15 ? '+'.$digits : null;
    }

    /**
     * @param list<array<string, mixed>> $items lines as sent by the shop
     *
     * @return array{lines: list<array{variant_id: string, quantity: string}>, removed: list<string>}
     */
    private function normalizeItems(array $items, bool $dropUnavailable): array
    {
        if (count($items) > self::MAX_LINES) {
            throw new UnprocessableEntityHttpException('Votre panier contient trop de lignes.');
        }

        $merged = [];
        $removed = [];
        foreach ($items as $item) {
            $id = is_string($item['variant_id'] ?? null) ? $item['variant_id'] : '';
            $quantity = is_numeric($item['quantity'] ?? null) ? (int) $item['quantity'] : 0;

            if ($quantity < 1 || $quantity > self::MAX_QUANTITY) {
                throw new UnprocessableEntityHttpException(sprintf('Choisissez une quantité entre 1 et %d.', self::MAX_QUANTITY));
            }

            $variant = $this->catalog->sellableVariant($id);
            if ($variant === null || ($this->catalog->availability($variant) === 'sold_out' && $dropUnavailable)) {
                if ($dropUnavailable) {
                    $removed[] = $id;
                    continue;
                }
                throw new UnprocessableEntityHttpException('Certaines pièces ne sont plus en vente. Revoyez votre panier.');
            }

            $merged[$id] = min(self::MAX_QUANTITY, ($merged[$id] ?? 0) + $quantity);
        }

        $lines = [];
        foreach ($merged as $id => $quantity) {
            $lines[] = ['variant_id' => (string) $id, 'quantity' => (string) $quantity];
        }

        return ['lines' => $lines, 'removed' => $removed];
    }

    /**
     * @param array<string, mixed> $validation CartService::validate output
     * @param list<string> $removed
     *
     * @return array<string, mixed>
     */
    private function publicQuote(array $validation, array $removed): array
    {
        $lines = [];
        $count = 0;
        foreach ($validation['lines'] as $line) {
            $variant = $this->catalog->sellableVariant($line['variant_id']);
            $quantity = (int) $line['quantity'];
            $count += $quantity;
            $lines[] = [
                'variant_id' => $line['variant_id'],
                'product_slug' => $variant?->getProduct()->getSlug(),
                'product_name' => $line['product_name'],
                'variant_name' => $line['variant_name'],
                'quantity' => $quantity,
                'unit_price' => $this->catalog->withTax($line['unit_price']['amount']),
                'line_total' => StorefrontCatalogService::roundMillimes($line['line_total']['amount']),
                'availability' => $variant !== null ? $this->catalog->availability($variant) : 'sold_out',
                'blocked' => $line['blocked'],
            ];
        }

        return [
            'currency' => $validation['currency'],
            'lines' => $lines,
            'removed' => $removed,
            'item_count' => $count,
            'total' => StorefrontCatalogService::roundMillimes($validation['grand_total']['amount']),
            'tax_included' => StorefrontCatalogService::roundMillimes($validation['tax_total']['amount']),
            'valid' => $validation['valid'],
        ];
    }

    /** @param array<string, mixed> $data */
    private function findOrCreateCustomer(array $data, string $phone): Customer
    {
        $companyId = $this->context->companyId();
        $name = trim((string) $data['name']);
        $email = isset($data['email']) && trim((string) $data['email']) !== '' ? strtolower(trim((string) $data['email'])) : null;

        /** @var CustomerIdentity|null $identity */
        $identity = $this->entityManager->createQueryBuilder()
            ->select('i', 'c')
            ->from(CustomerIdentity::class, 'i')
            ->join('i.customer', 'c')
            ->where('i.type = :type')
            ->andWhere('i.value = :value')
            ->andWhere('c.companyId = :companyId')
            ->setParameter('type', self::PHONE_IDENTITY)
            ->setParameter('value', $phone)
            ->setParameter('companyId', $companyId->toString())
            ->setMaxResults(1)
            ->getQuery()
            ->getOneOrNullResult();

        $customer = $identity?->getCustomer();

        if ($customer === null) {
            $customer = new Customer(
                id: EntityId::generate(),
                companyId: $companyId,
                type: CustomerType::Person,
                displayName: $name,
                notes: 'Client de la boutique en ligne.',
            );
            $this->entityManager->persist($customer);

            $identity = new CustomerIdentity(EntityId::generate(), $customer, self::PHONE_IDENTITY, $phone);
            $customer->addIdentity($identity);
            $this->entityManager->persist($identity);

            $contact = new Contact(EntityId::generate(), $customer, $name, $email, $phone, null, true);
            $customer->addContact($contact);
            $this->entityManager->persist($contact);
        }

        $line1 = trim((string) $data['address']);
        $city = trim((string) $data['city']);
        $known = false;
        foreach ($customer->getAddresses() as $address) {
            if (mb_strtolower($address->getCity()) === mb_strtolower($city) && mb_strtolower($address->getLine1()) === mb_strtolower($line1)) {
                $known = true;
                $address->markDefault(true);
            } else {
                $address->markDefault(false);
            }
        }

        if (!$known) {
            $address = new Address(
                id: EntityId::generate(),
                customer: $customer,
                type: 'shipping',
                line1: mb_substr($line1, 0, 200),
                city: mb_substr($city, 0, 100),
                postalCode: mb_substr(trim((string) ($data['postal_code'] ?? '')), 0, 32),
                country: 'TN',
                line2: mb_substr(trim((string) $data['governorate']), 0, 200),
                isDefault: true,
            );
            $customer->addAddress($address);
            $this->entityManager->persist($address);
        }

        return $customer;
    }

    /** @param array<string, mixed> $data */
    private function orderNotes(array $data, string $phone): string
    {
        $lines = [
            'Commande passée sur la boutique en ligne (paiement à la livraison).',
            sprintf('Client : %s, %s%s', trim((string) $data['name']), $phone, !empty($data['email']) ? ', '.trim((string) $data['email']) : ''),
            sprintf('Livraison : %s, %s (%s)%s', trim((string) $data['address']), trim((string) $data['city']), trim((string) $data['governorate']), !empty($data['postal_code']) ? ' '.trim((string) $data['postal_code']) : ''),
        ];

        if (!empty($data['note']) && trim((string) $data['note']) !== '') {
            $lines[] = 'Note du client : '.trim((string) $data['note']);
        }

        return implode("\n", $lines);
    }

    private static function token(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    }
}
