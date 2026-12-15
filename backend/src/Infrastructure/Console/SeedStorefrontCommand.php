<?php

declare(strict_types=1);

namespace App\Infrastructure\Console;

use App\Application\Settings\TaxSettingsService;
use App\Application\Storefront\StorefrontContext;
use App\Domain\Catalog\BackorderPolicy;
use App\Domain\Catalog\Visibility;
use App\Domain\Shared\EntityId;
use App\Domain\Shared\Money;
use App\Infrastructure\Persistence\Entity\Catalog\Category;
use App\Infrastructure\Persistence\Entity\Catalog\Product;
use App\Infrastructure\Persistence\Entity\Catalog\ProductMedia;
use App\Infrastructure\Persistence\Entity\Catalog\ProductVariant;
use App\Infrastructure\Persistence\Entity\Identity\User;
use App\Infrastructure\Persistence\UnitOfWork;
use App\Infrastructure\Storage\DocumentStorage;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Sets up the public shop: its system user and the 2026 Tittawin catalogue (collections Piment and
 * Grenade, prices from the printed catalogue, pictures uploaded to storage). Safe to run again: existing
 * collections, products and the user are left as they are.
 */
#[AsCommand(name: 'app:seed-storefront', description: 'Create the shop user and the Tittawin 2026 catalogue')]
final class SeedStorefrontCommand extends Command
{
    /**
     * Prices are the catalogue's consumer prices in DT, tax included.
     * Each variant: [attributes, price]. Media: [file, alt].
     */
    private const COLLECTIONS = [
        'piment' => [
            'name' => 'Piment',
            'sort' => 1,
            'code' => 'PIM',
            'products' => [
                ['tajine-piment', 'Tajine piment', 'Le tajine de Nabeul, couvercle conique et un piment rouge modelé à la main pour prise. Pour la cuisson lente comme pour le service.',
                    ['Émail' => ['Blanc' => [['30 cm', 85], ['25 cm', 65], ['20 cm', 35], ['12 cm', 20], ['8 cm', 15]], 'Vert' => [['30 cm', 110], ['25 cm', 85], ['20 cm', 45], ['12 cm', 25], ['8 cm', 20]]]], 'Taille',
                    [['tajine-blanc', 'Tajines blancs au piment rouge, émail blanc'], ['tajine-vert', 'Tajines verts au piment rouge, émail vert']]],
                ['assiette-piment', 'Assiette piment', 'Émail blanc crème ou vert profond, un piment rouge posé en relief sur le bord. Chaque piment est modelé un par un.',
                    ['Émail' => ['Blanc' => [['Grande assiette 27 cm', 30], ['Assiette moyenne 20 cm', 25], ['Assiette creuse 20 cm', 30], ['Petite assiette 14 cm', 15]], 'Vert' => [['Grande assiette 27 cm', 40], ['Assiette moyenne 20 cm', 30], ['Assiette creuse 20 cm', 40], ['Petite assiette 14 cm', 20]]]], 'Modèle',
                    [['assiettes-blanches', 'Assiettes blanches au piment rouge, émail blanc'], ['assiettes-vertes', 'Assiette et bol verts au piment rouge, émail vert']]],
                ['bol-piment', 'Bol piment', 'Le bol de tous les jours, 13 cm. En blanc avec son piment, ou en vert, simple.',
                    ['Émail' => ['Blanc' => [['Avec piment, 13 cm', 20]], 'Vert' => [['Simple, 13 cm', 10]]]], 'Modèle',
                    [['assiettes-blanches', 'Bol blanc au piment rouge, émail blanc'], ['assiettes-vertes', 'Bol vert, émail vert']]],
                ['tebsi-piment', 'Tebsi piment', 'Le plat de service tunisien, de la salade méchouia au plat pour six. Un piment rouge au bord.',
                    ['Émail' => ['Blanc' => [['6 personnes, 35 cm', 55], ['4 personnes, 30 cm', 45], ['1 personne, 23 cm', 25], ['Salade, 15 cm', 20]], 'Vert' => [['6 personnes, 35 cm', 65], ['4 personnes, 30 cm', 55], ['1 personne, 23 cm', 35], ['Salade, 15 cm', 25]]]], 'Taille',
                    [['tebsi-blanc', 'Tebsi blanc au piment rouge, émail blanc'], ['tebsi-vert', 'Tebsi vert au piment rouge, émail vert']]],
                ['plat-ovale-piment', 'Plat ovale piment', 'Plat de service ovale de 35 cm, pour le poisson, le couscous ou les fruits.',
                    ['Émail' => ['Vert' => [['35 cm', 50]], 'Blanc' => [['35 cm', 40]]]], 'Taille',
                    [['plat-ovale', 'Plat ovale au piment rouge']]],
                ['saladier-piment', 'Saladier piment', 'Grand bol de 22 cm à bord ondulé, un piment rouge posé dedans.',
                    ['Émail' => ['Blanc' => [['22 cm', 45]], 'Vert' => [['22 cm', 55]]]], 'Taille',
                    [['saladier-blanc', 'Saladier blanc à bord ondulé et piment rouge, émail blanc'], ['saladier-vert', 'Saladier vert à bord ondulé et piment rouge, émail vert']]],
                ['huilier-piment', 'Huilier piment', 'Petite cruche pour l’huile d’olive ou le vinaigre, bouchon en bois.',
                    ['Contenance' => ['500 ml' => 45, '150 ml' => 20]], null,
                    [['huiliers', 'Huiliers au piment rouge, bouchon en bois']]],
                ['vide-poche-hendi', 'Vide-poche hendi', 'La raquette du figuier de barbarie, hendi en tunisien, et sa fleur jaune, modelées à la main.',
                    ['Modèle' => ['Moyen' => 55, 'Petit' => 35]], null,
                    [['vide-poche', 'Vide-poche en forme de raquette de figuier de barbarie avec sa fleur jaune']]],
                ['tasse-anse-piment', 'Tasse anse piment', 'Tasse à café turc et sa sous-tasse. L’anse est un piment.',
                    ['Modèle' => ['Café turc, tasse et sous-tasse' => 20]], null,
                    [['tasse-piment', 'Tasse à café dont l’anse est un piment rouge']]],
                ['tasse-simple-piment', 'Tasse et sous-tasse piment', 'Tasse lisse, le piment rouge posé sur la sous-tasse.',
                    ['Modèle' => ['Café au lait' => 25, 'Café turc' => 20]], null,
                    [['tasse-simple', 'Tasse blanche et sous-tasse au piment rouge']]],
                ['tasse-faconnee', 'Tasse façonnée', 'Tasse modelée à la main, irrégulière comme il se doit, en vert ou en blanc.',
                    ['Émail' => ['Vert' => [['Tasse et sous-tasse', 40], ['Tasse seule', 25]], 'Blanc' => [['Tasse et sous-tasse', 30], ['Tasse seule', 20]]]], 'Modèle',
                    [['tasse-faconnee', 'Tasses façonnées à la main, blanc et vert']]],
                ['porte-couverts-piment', 'Porte-couverts piment', 'Un piment rouge qui tient les couverts ou la serviette.',
                    ['Modèle' => ['Porte-couverts' => 10]], null,
                    [['porte-couverts', 'Porte-couverts en forme de piment rouge']]],
            ],
        ],
        'grenade' => [
            'name' => 'Grenade',
            'sort' => 2,
            'code' => 'GRE',
            'products' => [
                ['bol-aux-grenades', 'Bol aux grenades', 'Bol blanc, grenades et feuilles modelées en relief tout autour.',
                    ['Taille' => ['Grand modèle, 20 cm' => 55, 'Petit modèle, 13 cm' => 30]], null,
                    [['bol-grenades', 'Bol blanc orné de grenades et de feuilles en relief']]],
                ['tajine-grenade', 'Tajine grenade', 'Le fruit entier en tajine : sa couronne sert de prise. Trois tailles.',
                    ['Taille' => ['Grand modèle' => 95, 'Modèle moyen' => 65, 'Petit modèle' => 50]], null,
                    [['tajine-grenade', 'Tajines en forme de grenade rouge, trois tailles']]],
                ['grenade-decorative', 'Grenade décorative', 'À poser sur une table ou une étagère. Couronne modelée à la main, en quatre émaux.',
                    ['Émail' => ['Rouge' => [['Modèle moyen', 30], ['Petit modèle', 7]], 'Vert' => [['Modèle moyen', 30], ['Petit modèle', 7]], 'Blanc' => [['Modèle moyen', 30], ['Petit modèle', 7]], 'Orange' => [['Modèle moyen', 30], ['Petit modèle', 7]]]], 'Modèle',
                    [['grenade-deco', 'Deux grenades décoratives, émail rouge'], ['quatre-emaux', 'Les quatre émaux de la grenade décorative : rouge, vert, blanc et orange']]],
                ['bougeoir-grenade', 'Bougeoir grenade', 'Ajouré à la main : la flamme passe entre les grains.',
                    ['Modèle' => ['Bougeoir' => 40]], null,
                    [['bougeoir', 'Bougeoir en forme de grenade ajourée']]],
                ['assiette-et-bol-grenade', 'Assiette et bol grenade', 'Bol blanc dans une assiette creuse rouge, grenades en relief.',
                    ['Modèle' => ['Plat à fruits, 35 cm' => 60, 'Grande assiette, 27 cm' => 35, 'Assiette creuse rouge, 20 cm' => 30, 'Bol, 13 cm' => 10]], null,
                    [['assiette-bol-grenade', 'Bol blanc dans une assiette creuse rouge ornée de grenades']]],
                ['assiette-verte-bol-rouge', 'Assiette verte et bol rouge', 'Grenades en relief sur le bord, l’assiette en vert ou en blanc et le bol rouge.',
                    ['Modèle' => ['Assiette moyenne verte, 20 cm' => 35, 'Assiette moyenne blanche, 20 cm' => 30, 'Bol simple rouge, 13 cm' => 15]], null,
                    [['assiette-verte-bol-rouge', 'Assiette verte et bol rouge ornés de grenades']]],
                ['plateau-rond-grenade', 'Plateau rond grenade', 'Grand plateau rouge de 27 cm, grains de grenade en relief.',
                    ['Taille' => ['27 cm' => 35]], null,
                    [['plateau-grenade', 'Plateau rond rouge, grains de grenade en relief']]],
                ['tasse-grenade', 'Tasse et sous-tasse grenade', 'Tasse à café turc, une petite grenade posée sur la sous-tasse.',
                    ['Modèle' => ['Café turc' => 20]], null,
                    [['tasse-grenade', 'Tasse et sous-tasse ornée d’une petite grenade']]],
                ['service-cafe-grenade', 'Service à café grenade', 'Tasses rouges et blanches, sous-tasses en forme de grenade.',
                    ['Modèle' => ['Café au lait, rouge' => 35, 'Café au lait, blanc' => 25, 'Café turc' => 30]], null,
                    [['service-cafe', 'Service à café, tasses rouges et blanches, sous-tasses en forme de grenade']]],
                ['ronds-de-serviette-grenade', 'Ronds de serviette grenade', 'Anneaux rouges, une grenade modelée sur chacun.',
                    ['Modèle' => ['Rond de serviette' => 7]], null,
                    [['ronds-serviette', 'Ronds de serviette rouges ornés d’une grenade']]],
            ],
        ],
    ];

    public function __construct(
        private EntityManagerInterface $entityManager,
        private UnitOfWork $unitOfWork,
        private DocumentStorage $storage,
        private TaxSettingsService $taxSettings,
        private StorefrontContext $context,
        #[Autowire('%kernel.project_dir%/fixtures/storefront')]
        private string $fixturesDir,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('hide-others', null, InputOption::VALUE_NONE, 'Hide every other public product from the shop (demo data)');
        $this->addOption('refresh-pictures', null, InputOption::VALUE_NONE, 'Replace the pictures of existing catalogue products with the files in fixtures/storefront');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $companyId = $this->context->companyId();
        $rate = $this->taxSettings->defaultTaxRate($companyId);
        $created = 0;
        $refreshed = 0;
        $slugs = [];
        $refresh = (bool) $input->getOption('refresh-pictures');

        $this->unitOfWork->transactional(function () use ($companyId, $rate, $refresh, &$created, &$refreshed, &$slugs): void {
            $this->seedUser($companyId);

            foreach (self::COLLECTIONS as $slug => $collection) {
                $category = $this->entityManager->getRepository(Category::class)->findOneBy(['slug' => $slug, 'companyId' => $companyId->toString()])
                    ?? new Category(EntityId::generate(), $companyId, $collection['name'], $slug, null, $collection['sort']);
                $this->entityManager->persist($category);

                foreach ($collection['products'] as $index => [$productSlug, $name, $description, $options, $secondName, $media]) {
                    $slugs[] = $productSlug;
                    $existing = $this->entityManager->getRepository(Product::class)->findOneBy(['slug' => $productSlug, 'companyId' => $companyId->toString()]);
                    if ($existing instanceof Product) {
                        if ($refresh) {
                            $this->replacePictures($existing, $media);
                            ++$refreshed;
                        }
                        continue;
                    }

                    $product = new Product(EntityId::generate(), $companyId, $name, $productSlug, Visibility::Public, BackorderPolicy::Allow, $category, $description);
                    $this->entityManager->persist($product);

                    $n = 0;
                    foreach ($this->variants($options, $secondName) as [$attributes, $price]) {
                        ++$n;
                        $variant = new ProductVariant(
                            EntityId::generate(),
                            $companyId,
                            $product,
                            sprintf('TTW-%s-%02d-%02d', $collection['code'], $index + 1, $n),
                            implode(', ', array_values($attributes)),
                            Money::of($this->withoutTax((string) $price, $rate), 'TND'),
                            $attributes,
                        );
                        $product->addVariant($variant);
                        $this->entityManager->persist($variant);
                    }

                    foreach ($media as $order => [$file, $alt]) {
                        $this->attachPicture($product, $file, $alt, $order);
                    }

                    ++$created;
                }
            }
        });

        $hidden = 0;
        if ($input->getOption('hide-others')) {
            $hidden = $this->hideOthers($slugs);
        }

        $io->success(sprintf(
            'Shop ready: %d new products%s%s.',
            $created,
            $refreshed > 0 ? sprintf(', pictures replaced on %d', $refreshed) : '',
            $hidden > 0 ? sprintf(', %d other products hidden from the shop', $hidden) : '',
        ));

        return Command::SUCCESS;
    }

    /**
     * Expands either ['Option' => ['value' => price]] or ['Option' => ['value' => [[second, price], …]]].
     *
     * @param array<string, array<string, int|list<array{0: string, 1: int}>>> $options
     *
     * @return list<array{0: array<string, string>, 1: int}>
     */
    private function variants(array $options, ?string $secondName): array
    {
        $out = [];
        foreach ($options as $optionName => $values) {
            foreach ($values as $value => $priceOrRows) {
                if (is_array($priceOrRows)) {
                    foreach ($priceOrRows as [$second, $price]) {
                        $out[] = [[$optionName => (string) $value, (string) $secondName => (string) $second], $price];
                    }
                } else {
                    $out[] = [[$optionName => (string) $value], $priceOrRows];
                }
            }
        }

        return $out;
    }

    /** Catalogue prices include tax; the ERP stores prices before tax (4 decimals, rounded half up). */
    private function withoutTax(string $priceWithTax, string $rate): string
    {
        $divisor = bcadd('1', bcdiv($rate, '100', 6), 6);

        return bcadd(bcdiv($priceWithTax, $divisor, 6), '0.00005', 4);
    }

    /** @param list<array{0: string, 1: string}> $media */
    private function replacePictures(Product $product, array $media): void
    {
        foreach ($product->getMedia()->toArray() as $old) {
            if ($old->getStorageKey() !== null) {
                $this->storage->delete($old->getStorageKey());
            }
            $product->removeMedia($old);
            $this->entityManager->remove($old);
        }

        foreach ($media as $order => [$file, $alt]) {
            $this->attachPicture($product, $file, $alt, $order);
        }
    }

    private function attachPicture(Product $product, string $file, string $alt, int $order): void
    {
        $path = sprintf('%s/%s.webp', $this->fixturesDir, $file);
        if (!is_file($path)) {
            return;
        }

        $id = EntityId::generate();
        $key = sprintf('products/%s/%s.webp', $product->getId(), $id->toString());
        $this->storage->store($key, (string) file_get_contents($path), 'image/webp');

        $media = new ProductMedia($id, $product, '/api/media/'.$id->toString(), $alt, $order, $order === 0, $key, 'image/webp');
        $product->addMedia($media);
        $this->entityManager->persist($media);
    }

    private function seedUser(EntityId $companyId): void
    {
        if ($this->entityManager->getRepository(User::class)->findOneBy(['email' => StorefrontContext::USER_EMAIL]) !== null) {
            return;
        }

        // No role and an unusable password: this user can never sign in, it only signs shop orders.
        $user = new User(EntityId::generate(), $companyId, StorefrontContext::USER_EMAIL, '!', 'Boutique', 'en ligne');
        $this->entityManager->persist($user);
    }

    /** @param list<string> $keep */
    private function hideOthers(array $keep): int
    {
        $hidden = 0;
        /** @var list<Product> $products */
        $products = $this->entityManager->getRepository(Product::class)->findBy([
            'companyId' => $this->context->companyId()->toString(),
            'visibility' => Visibility::Public,
        ]);

        foreach ($products as $product) {
            if (in_array($product->getSlug(), $keep, true)) {
                continue;
            }
            $product->update(
                name: $product->getName(),
                slug: $product->getSlug(),
                description: $product->getDescription(),
                visibility: Visibility::Hidden,
                backorderPolicy: $product->getBackorderPolicy(),
                category: $product->getCategory(),
                isActive: $product->isActive(),
                kind: $product->getKind(),
                unit: $product->getUnit(),
            );
            ++$hidden;
        }

        $this->unitOfWork->flush();

        return $hidden;
    }
}
