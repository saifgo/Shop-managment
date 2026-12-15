<?php

declare(strict_types=1);

namespace App\Application\Storefront;

use App\Application\Catalog\PricingService;
use App\Application\Inventory\AvailabilityService;
use App\Application\Settings\TaxSettingsService;
use App\Domain\Catalog\BackorderPolicy;
use App\Domain\Catalog\ProductKind;
use App\Domain\Catalog\Visibility;
use App\Infrastructure\Persistence\Entity\Catalog\Category;
use App\Infrastructure\Persistence\Entity\Catalog\Product;
use App\Infrastructure\Persistence\Entity\Catalog\ProductMedia;
use App\Infrastructure\Persistence\Entity\Catalog\ProductVariant;
use App\Infrastructure\Persistence\Entity\Inventory\StockBalance;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * The public catalogue: public, active, finished goods with at least one active variant. Prices are the
 * resolved list price with the company's tax included, rounded to the millime, as the shop displays them.
 */
final class StorefrontCatalogService
{
    /** @var array<string, string>|null variant id => available to sell */
    private ?array $stock = null;

    private ?string $taxRate = null;

    public function __construct(
        private EntityManagerInterface $entityManager,
        private StorefrontContext $context,
        private PricingService $pricingService,
        private AvailabilityService $availabilityService,
        private TaxSettingsService $taxSettingsService,
    ) {
    }

    /** @return array<string, mixed> */
    public function catalog(): array
    {
        $products = $this->storeProducts();
        $this->preloadStock($products);

        $collections = [];
        foreach ($products as $product) {
            $category = $product->getCategory();
            $key = $category?->getId() ?? '_';

            if (!isset($collections[$key])) {
                $collections[$key] = [
                    'slug' => $category?->getSlug() ?? 'autres',
                    'name' => $category?->getName() ?? 'Autres pièces',
                    'sort' => $category?->getSortOrder() ?? PHP_INT_MAX,
                    'products' => [],
                ];
            }

            $collections[$key]['products'][] = $this->serializeProduct($product);
        }

        usort($collections, static fn (array $a, array $b): int => [$a['sort'], $a['name']] <=> [$b['sort'], $b['name']]);

        return [
            'currency' => 'TND',
            'tax_included' => true,
            'collections' => array_map(static function (array $c): array {
                unset($c['sort']);
                $c['product_count'] = count($c['products']);

                return $c;
            }, $collections),
        ];
    }

    /** @return array<string, mixed> */
    public function product(string $slug): array
    {
        $product = $this->entityManager->getRepository(Product::class)->findOneBy([
            'slug' => $slug,
            'companyId' => $this->context->companyId()->toString(),
        ]);

        if (!$product instanceof Product || !self::isOnSale($product)) {
            throw new NotFoundHttpException('Cette pièce n’est pas en vente.');
        }

        $this->preloadStock([$product]);

        return $this->serializeProduct($product);
    }

    /**
     * A variant the shop may sell, or null. CartService does not look at visibility, so the shop checks it.
     */
    public function sellableVariant(string $variantId): ?ProductVariant
    {
        $variant = $this->entityManager->getRepository(ProductVariant::class)->findOneBy([
            'id' => $variantId,
            'companyId' => $this->context->companyId()->toString(),
        ]);

        if (!$variant instanceof ProductVariant || !$variant->isActive() || !self::isOnSale($variant->getProduct())) {
            return null;
        }

        return $variant;
    }

    /** Price with tax, rounded to the millime (3 decimals), as a string. */
    public function withTax(string $amount): string
    {
        $this->taxRate ??= $this->taxSettingsService->defaultTaxRate($this->context->companyId());

        return self::roundMillimes(bcmul($amount, bcadd('1', bcdiv($this->taxRate, '100', 6), 6), 6));
    }

    public static function roundMillimes(string $amount): string
    {
        $shift = bccomp($amount, '0', 6) >= 0 ? '0.0005' : '-0.0005';

        return bcadd($amount, $shift, 3);
    }

    /** @return 'in_stock'|'made_to_order'|'sold_out' */
    public function availability(ProductVariant $variant): string
    {
        $available = $this->stock[$variant->getId()] ?? null;

        if ($available === null) {
            $available = $this->availabilityService->forVariant($this->context->companyId(), $variant)['available_to_sell'];
        }

        if (bccomp($available, '1', 4) >= 0) {
            return 'in_stock';
        }

        return $variant->getProduct()->getBackorderPolicy() === BackorderPolicy::Allow ? 'made_to_order' : 'sold_out';
    }

    private static function isOnSale(Product $product): bool
    {
        return $product->isActive()
            && $product->getVisibility() === Visibility::Public
            && $product->getKind() === ProductKind::FinishedGood;
    }

    /** @return list<Product> */
    private function storeProducts(): array
    {
        /** @var list<Product> $products */
        $products = $this->entityManager->createQueryBuilder()
            ->select('p', 'c', 'v', 'm')
            ->from(Product::class, 'p')
            ->leftJoin('p.category', 'c')
            ->leftJoin('p.variants', 'v')
            ->leftJoin('p.media', 'm')
            ->where('p.companyId = :companyId')
            ->andWhere('p.isActive = true')
            ->andWhere('p.visibility = :visibility')
            ->andWhere('p.kind = :kind')
            ->setParameter('companyId', $this->context->companyId()->toString())
            ->setParameter('visibility', Visibility::Public->value)
            ->setParameter('kind', ProductKind::FinishedGood->value)
            ->getQuery()
            ->getResult();

        $products = array_values(array_filter($products, fn (Product $p): bool => $this->activeVariants($p) !== []));
        // Catalogue order: SKUs are numbered in the order of the printed catalogue.
        usort($products, fn (Product $a, Product $b): int => $this->activeVariants($a)[0]->getSku() <=> $this->activeVariants($b)[0]->getSku());

        return $products;
    }

    /** @param list<Product> $products */
    private function preloadStock(array $products): void
    {
        $location = $this->availabilityService->resolveDefaultLocation($this->context->companyId());
        $this->stock = [];

        $variantIds = [];
        foreach ($products as $product) {
            foreach ($this->activeVariants($product) as $variant) {
                $variantIds[] = $variant->getId();
                $this->stock[$variant->getId()] = '0.0000';
            }
        }

        if ($location === null || $variantIds === []) {
            return;
        }

        /** @var list<StockBalance> $balances */
        $balances = $this->entityManager->createQueryBuilder()
            ->select('b')
            ->from(StockBalance::class, 'b')
            ->where('b.companyId = :companyId')
            ->andWhere('b.location = :location')
            ->andWhere('IDENTITY(b.variant) IN (:ids)')
            ->setParameter('companyId', $this->context->companyId()->toString())
            ->setParameter('location', $location)
            ->setParameter('ids', $variantIds)
            ->getQuery()
            ->getResult();

        foreach ($balances as $balance) {
            $this->stock[$balance->getVariant()->getId()] = $balance->getAvailableToSell()->amount();
        }
    }

    /** @return list<ProductVariant> */
    private function activeVariants(Product $product): array
    {
        $variants = array_values(array_filter($product->getVariants()->toArray(), static fn (ProductVariant $v): bool => $v->isActive()));
        usort($variants, static fn (ProductVariant $a, ProductVariant $b): int => $a->getSku() <=> $b->getSku());

        return $variants;
    }

    /** @return array<string, mixed> */
    private function serializeProduct(Product $product): array
    {
        $variants = [];
        $prices = [];
        $options = [];

        foreach ($this->activeVariants($product) as $variant) {
            $pricing = $this->pricingService->resolveForVariant($variant, $this->context->companyId());
            $price = $this->withTax($pricing['amount']);
            $prices[] = $price;
            $attributes = [];

            foreach ($variant->getAttributes() as $name => $value) {
                if ((string) $value === '') {
                    continue;
                }
                $attributes[(string) $name] = (string) $value;
                $options[(string) $name] ??= [];
                if (!in_array((string) $value, $options[(string) $name], true)) {
                    $options[(string) $name][] = (string) $value;
                }
            }

            $variants[] = [
                'id' => $variant->getId(),
                'sku' => $variant->getSku(),
                'name' => $variant->getName(),
                'attributes' => $attributes,
                'price' => $price,
                'availability' => $this->availability($variant),
            ];
        }

        $media = $product->getMedia()->toArray();
        usort($media, static fn (ProductMedia $a, ProductMedia $b): int => [$b->isPrimary(), $a->getSortOrder()] <=> [$a->isPrimary(), $b->getSortOrder()]);

        usort($prices, static fn (string $a, string $b): int => bccomp($a, $b, 3));
        $category = $product->getCategory();

        return [
            'id' => $product->getId(),
            'slug' => $product->getSlug(),
            'name' => $product->getName(),
            'description' => $product->getDescription(),
            'collection' => $category instanceof Category ? ['slug' => $category->getSlug(), 'name' => $category->getName()] : null,
            'price_from' => $prices[0] ?? null,
            'price_to' => $prices[count($prices) - 1] ?? null,
            'options' => array_map(static fn (string $name, array $values): array => ['name' => $name, 'values' => $values], array_keys($options), array_values($options)),
            'variants' => $variants,
            'media' => array_map(static fn (ProductMedia $m): array => [
                'id' => $m->getId(),
                'url' => $m->getUrl(),
                'alt' => $m->getAltText(),
                'stored' => $m->getStorageKey() !== null,
            ], $media),
        ];
    }
}
