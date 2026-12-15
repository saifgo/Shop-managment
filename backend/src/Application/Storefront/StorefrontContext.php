<?php

declare(strict_types=1);

namespace App\Application\Storefront;

use App\Domain\Shared\EntityId;
use App\Infrastructure\Persistence\Entity\Identity\User;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;

/**
 * The shop acts inside one company, as one system user. Orders placed on the shop go through the same
 * CartService and OrderService as orders entered in the portal, so pricing, tax, references and history
 * stay identical; the system user only appears as their creator.
 */
final class StorefrontContext
{
    public const USER_EMAIL = 'boutique@tittawin.local';

    private ?User $user = null;

    public function __construct(
        private EntityManagerInterface $entityManager,
        #[Autowire('%env(default:storefront_default_company:STOREFRONT_COMPANY_ID)%')]
        private string $companyId,
    ) {
    }

    public function companyId(): EntityId
    {
        return EntityId::fromString($this->companyId);
    }

    public function user(): User
    {
        if ($this->user !== null) {
            return $this->user;
        }

        /** @var User|null $user */
        $user = $this->entityManager->getRepository(User::class)->findOneBy([
            'email' => self::USER_EMAIL,
            'companyId' => $this->companyId,
        ]);

        if ($user === null) {
            // The shop is not set up yet: `php bin/console app:seed-storefront` creates this user.
            throw new ServiceUnavailableHttpException(null, 'The shop is not set up yet.');
        }

        return $this->user = $user;
    }
}
