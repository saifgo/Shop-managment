<?php

declare(strict_types=1);

namespace App\Tests\UI\Http\Controller;

use App\Infrastructure\Console\SeedStorefrontCommand;
use App\Infrastructure\Persistence\Entity\Catalog\Product;
use App\Infrastructure\Persistence\Entity\Customer\Customer;
use App\Infrastructure\Persistence\Entity\Sales\Order;
use App\Tests\Support\AuthenticatedApiTestCase;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\NullOutput;

final class StorefrontControllerTest extends AuthenticatedApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        static::getContainer()->get(SeedStorefrontCommand::class)->run(new ArrayInput(['--hide-others' => true]), new NullOutput());
    }

    public function testCatalogIsPublicAndPricedWithTaxLikeThePrintedCatalogue(): void
    {
        $catalog = $this->get('/api/store/catalog');

        self::assertSame(['piment', 'grenade'], array_column($catalog['collections'], 'slug'));
        self::assertSame(12, $catalog['collections'][0]['product_count']);
        self::assertSame(10, $catalog['collections'][1]['product_count']);

        $tajine = $catalog['collections'][0]['products'][0];
        self::assertSame('tajine-piment', $tajine['slug']);
        self::assertSame(['Émail', 'Taille'], array_column($tajine['options'], 'name'));
        self::assertSame('85.000', $tajine['variants'][0]['price'], 'Blanc 30 cm costs 85 DT in the catalogue');
        self::assertSame('made_to_order', $tajine['variants'][0]['availability']);
        self::assertSame('15.000', $tajine['price_from']);
        self::assertSame('110.000', $tajine['price_to']);

        $slugs = array_merge(...array_map(static fn (array $c): array => array_column($c['products'], 'slug'), $catalog['collections']));
        self::assertNotContains('berber-tagine', $slugs, 'demo products are hidden from the shop');
    }

    public function testUnknownProductIs404(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/store/products/does-not-exist');
        self::assertResponseStatusCodeSame(404);
    }

    public function testQuoteIsPricedOnTheServerAndDropsPiecesThatAreNotForSale(): void
    {
        $tajine = $this->variant('tajine-piment', 0);
        $hidden = $this->hiddenVariantId();

        $quote = $this->post('/api/store/quote', ['items' => [
            ['variant_id' => $tajine, 'quantity' => 2],
            ['variant_id' => $hidden, 'quantity' => 1],
            ['variant_id' => 'NOT-A-VARIANT', 'quantity' => 1],
        ]]);

        self::assertCount(1, $quote['lines']);
        self::assertSame('170.000', $quote['lines'][0]['line_total']);
        self::assertSame('170.000', $quote['total']);
        self::assertEqualsCanonicalizing([$hidden, 'NOT-A-VARIANT'], $quote['removed']);
        self::assertTrue($quote['valid']);
    }

    public function testGuestCheckoutCreatesCustomerAndTrackableOrder(): void
    {
        $tajine = $this->variant('tajine-piment', 0);
        $payload = $this->orderPayload($tajine, phone: '22 123 456', key: 'guest-order-0001');

        $placed = $this->post('/api/store/orders', $payload, 201);
        self::assertMatchesRegularExpression('/^ORD-\d{8}-\d{4}$/', $placed['reference']);
        self::assertSame('170.000', $placed['total']);

        // Same idempotency key (double click, retry): same order, no duplicate.
        $again = $this->post('/api/store/orders', $payload, 201);
        self::assertSame($placed['reference'], $again['reference']);
        self::assertSame($placed['token'], $again['token']);

        $em = static::getContainer()->get(EntityManagerInterface::class);
        $em->clear();
        $orders = $em->getRepository(Order::class)->findBy(['channel' => 'storefront']);
        self::assertCount(1, $orders);
        self::assertSame('SUBMITTED', $orders[0]->getStatus()->value);
        self::assertStringContainsString('12 rue des Potiers, Nabeul (Nabeul)', (string) $orders[0]->getNotes());
        $customer = $orders[0]->getCustomer();
        self::assertSame('Amira Ben Salah', $customer->getDisplayName());
        self::assertSame('+21622123456', $customer->getIdentities()->first()->getValue());

        $tracked = $this->get('/api/store/orders/'.$placed['token']);
        self::assertSame($placed['reference'], $tracked['reference']);
        self::assertSame(1, $tracked['step']);
        self::assertSame('Nabeul', $tracked['city']);
        self::assertSame(2, $tracked['items'][0]['quantity']);

        // A second order with the same phone, written differently, reuses the customer.
        $this->post('/api/store/orders', $this->orderPayload($tajine, phone: '+216 22 123 456', key: 'guest-order-0002'), 201);
        $em->clear();
        self::assertCount(1, $em->getRepository(Customer::class)->findBy(['displayName' => 'Amira Ben Salah']));

        $lookup = $this->post('/api/store/orders/lookup', ['reference' => strtolower($placed['reference']), 'phone' => '0021622123456']);
        self::assertSame($placed['token'], $lookup['token']);

        $client = static::createClient();
        $client->request('POST', '/api/store/orders/lookup', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode(['reference' => $placed['reference'], 'phone' => '22 999 999'], JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(404);
    }

    public function testHiddenProductsCannotBeOrdered(): void
    {
        $client = static::createClient();
        $client->request('POST', '/api/store/orders', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($this->orderPayload($this->hiddenVariantId(), key: 'hidden-order-01'), JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(422);
    }

    public function testInvalidPhoneIsRefused(): void
    {
        $payload = $this->orderPayload($this->variant('tajine-piment', 0), phone: '12', key: 'bad-phone-0001');
        $client = static::createClient();
        $client->request('POST', '/api/store/orders', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($payload, JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(422);
    }

    public function testHoneypotGetsAnAnswerButNoOrder(): void
    {
        $payload = $this->orderPayload($this->variant('tajine-piment', 0), key: 'bot-order-0001');
        $payload['website'] = 'http://spam.example';
        $this->post('/api/store/orders', $payload, 201);

        $em = static::getContainer()->get(EntityManagerInterface::class);
        self::assertSame([], $em->getRepository(Order::class)->findBy(['channel' => 'storefront']));
    }

    public function testUnknownTrackingTokenIs404(): void
    {
        $client = static::createClient();
        $client->request('GET', '/api/store/orders/'.str_repeat('x', 32));
        self::assertResponseStatusCodeSame(404);
    }

    /** @return array<string, mixed> */
    private function orderPayload(string $variantId, string $phone = '22 123 456', string $key = 'order-key-0001'): array
    {
        return [
            'items' => [['variant_id' => $variantId, 'quantity' => 2]],
            'name' => 'Amira Ben Salah',
            'phone' => $phone,
            'governorate' => 'Nabeul',
            'city' => 'Nabeul',
            'address' => '12 rue des Potiers',
            'idempotency_key' => $key,
        ];
    }

    private function variant(string $slug, int $index): string
    {
        return $this->get('/api/store/products/'.$slug)['variants'][$index]['id'];
    }

    private function hiddenVariantId(): string
    {
        $em = static::getContainer()->get(EntityManagerInterface::class);
        $product = $em->getRepository(Product::class)->findOneBy(['slug' => 'berber-tagine']);
        self::assertInstanceOf(Product::class, $product);

        return $product->getVariants()->first()->getId();
    }

    /** @return array<string, mixed> */
    private function get(string $uri): array
    {
        $client = static::createClient();
        $client->request('GET', $uri);
        self::assertResponseIsSuccessful();

        return json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
    }

    /**
     * @param array<string, mixed> $body
     *
     * @return array<string, mixed>
     */
    private function post(string $uri, array $body, int $status = 200): array
    {
        $client = static::createClient();
        $client->request('POST', $uri, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($body, JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame($status, (string) $client->getResponse()->getContent());

        return json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
    }
}
