<?php

declare(strict_types=1);

namespace App\UI\Http\Controller;

use App\Application\Storefront\StorefrontCatalogService;
use App\Application\Storefront\StorefrontCheckoutService;
use App\Infrastructure\Http\RateLimit\PublicRateLimiter;
use OpenApi\Attributes as OA;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;

/**
 * The public shop (tittawin.com). No authentication: the catalogue is public, orders are placed as a
 * guest, and an order is followed with its private tracking token.
 */
#[OA\Tag(name: 'Storefront')]
final class StorefrontController extends AbstractController
{
    private const TOKEN = '[A-Za-z0-9_-]{16,64}';

    private const PRIVATE_HEADERS = [
        'Cache-Control' => 'private, no-store',
        'X-Robots-Tag' => 'noindex, nofollow',
    ];

    public function __construct(
        private StorefrontCatalogService $catalog,
        private StorefrontCheckoutService $checkout,
        private PublicRateLimiter $rateLimiter,
    ) {
    }

    #[Route('/api/store/catalog', name: 'api_store_catalog', methods: ['GET'])]
    #[OA\Get(path: '/api/store/catalog', summary: 'Public catalogue: collections with their products, prices incl. tax and availability')]
    public function catalog(): JsonResponse
    {
        return $this->json($this->catalog->catalog(), headers: ['Cache-Control' => 'public, max-age=30']);
    }

    #[Route('/api/store/products/{slug}', name: 'api_store_product', requirements: ['slug' => '[a-z0-9-]{1,220}'], methods: ['GET'])]
    #[OA\Get(path: '/api/store/products/{slug}', summary: 'One public product')]
    public function product(string $slug): JsonResponse
    {
        return $this->json($this->catalog->product($slug), headers: ['Cache-Control' => 'public, max-age=30']);
    }

    #[Route('/api/store/quote', name: 'api_store_quote', methods: ['POST'])]
    #[OA\Post(path: '/api/store/quote', summary: 'Price a basket on the server: lines, total, availability')]
    public function quote(#[MapRequestPayload] StoreQuoteRequest $payload, Request $request): JsonResponse
    {
        $this->rateLimiter->consume('store_quote', $request->getClientIp(), 120, 60);

        return $this->json($this->checkout->quote($payload->items), headers: self::PRIVATE_HEADERS);
    }

    #[Route('/api/store/orders', name: 'api_store_orders_create', methods: ['POST'])]
    #[OA\Post(path: '/api/store/orders', summary: 'Place a guest order (cash on delivery); returns its reference and tracking token')]
    public function placeOrder(#[MapRequestPayload] StoreOrderRequest $payload, Request $request): JsonResponse
    {
        $this->rateLimiter->consume('store_order', $request->getClientIp(), 8, 600);

        // Honeypot: a field people never see. Bots that fill it get a believable answer and no order.
        if ($payload->website !== null && $payload->website !== '') {
            return $this->json(['reference' => 'ORD-PENDING', 'token' => str_repeat('0', 32), 'total' => '0.000'], Response::HTTP_CREATED, self::PRIVATE_HEADERS);
        }

        $result = $this->checkout->placeOrder([
            'items' => $payload->items,
            'name' => $payload->name,
            'phone' => $payload->phone,
            'email' => $payload->email,
            'governorate' => $payload->governorate,
            'city' => $payload->city,
            'address' => $payload->address,
            'postal_code' => $payload->postalCode,
            'note' => $payload->note,
            'idempotency_key' => $payload->idempotencyKey,
        ]);

        return $this->json($result, Response::HTTP_CREATED, self::PRIVATE_HEADERS);
    }

    #[Route('/api/store/orders/lookup', name: 'api_store_orders_lookup', methods: ['POST'])]
    #[OA\Post(path: '/api/store/orders/lookup', summary: 'Find an order with its reference and the phone number used to place it')]
    public function lookup(#[MapRequestPayload] StoreLookupRequest $payload, Request $request): JsonResponse
    {
        $this->rateLimiter->consume('store_lookup', $request->getClientIp(), 10, 600);

        return $this->json(['token' => $this->checkout->lookup($payload->reference, $payload->phone)], headers: self::PRIVATE_HEADERS);
    }

    #[Route('/api/store/orders/{token}', name: 'api_store_orders_track', requirements: ['token' => self::TOKEN], methods: ['GET'])]
    #[OA\Get(path: '/api/store/orders/{token}', summary: 'Follow an order with its private tracking token')]
    public function track(string $token, Request $request): JsonResponse
    {
        $this->rateLimiter->consume('store_track', $request->getClientIp(), 60, 60);

        return $this->json($this->checkout->track($token), headers: self::PRIVATE_HEADERS);
    }
}

final readonly class StoreQuoteRequest
{
    /** @param list<array{variant_id: string, quantity: int}> $items */
    public function __construct(
        #[Assert\Count(max: StorefrontCheckoutService::MAX_LINES)]
        #[Assert\All([new Assert\Collection(fields: [
            'variant_id' => [new Assert\NotBlank(), new Assert\Type('string'), new Assert\Length(max: 26)],
            'quantity' => [new Assert\Type('integer'), new Assert\Range(min: 1, max: StorefrontCheckoutService::MAX_QUANTITY)],
        ])])]
        public array $items = [],
    ) {
    }
}

final readonly class StoreOrderRequest
{
    /** @param list<array{variant_id: string, quantity: int}> $items */
    public function __construct(
        #[Assert\Count(min: 1, max: StorefrontCheckoutService::MAX_LINES)]
        #[Assert\All([new Assert\Collection(fields: [
            'variant_id' => [new Assert\NotBlank(), new Assert\Type('string'), new Assert\Length(max: 26)],
            'quantity' => [new Assert\Type('integer'), new Assert\Range(min: 1, max: StorefrontCheckoutService::MAX_QUANTITY)],
        ])])]
        public array $items,
        #[Assert\NotBlank(message: 'Indiquez votre nom.')]
        #[Assert\Length(min: 2, max: 120)]
        public string $name,
        #[Assert\NotBlank(message: 'Indiquez votre numéro de téléphone.')]
        #[Assert\Length(max: 32)]
        public string $phone,
        #[Assert\NotBlank(message: 'Choisissez votre gouvernorat.')]
        #[Assert\Length(max: 60)]
        public string $governorate,
        #[Assert\NotBlank(message: 'Indiquez votre ville.')]
        #[Assert\Length(max: 100)]
        public string $city,
        #[Assert\NotBlank(message: 'Indiquez votre adresse de livraison.')]
        #[Assert\Length(min: 4, max: 200)]
        public string $address,
        #[SerializedName('idempotency_key')]
        #[Assert\NotBlank]
        #[Assert\Regex('/^[A-Za-z0-9_-]{8,64}$/')]
        public string $idempotencyKey,
        #[Assert\Email(message: 'Cette adresse e-mail ne semble pas valide.')]
        #[Assert\Length(max: 180)]
        public ?string $email = null,
        #[SerializedName('postal_code')]
        #[Assert\Length(max: 16)]
        public ?string $postalCode = null,
        #[Assert\Length(max: 500)]
        public ?string $note = null,
        public ?string $website = null,
    ) {
    }
}

final readonly class StoreLookupRequest
{
    public function __construct(
        #[Assert\NotBlank]
        #[Assert\Length(max: 32)]
        public string $reference,
        #[Assert\NotBlank]
        #[Assert\Length(max: 32)]
        public string $phone,
    ) {
    }
}
