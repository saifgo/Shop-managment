<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261114100000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Orders: sales channel (admin or storefront) and the private tracking token of shop orders';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE orders ADD channel VARCHAR(16) DEFAULT 'admin' NOT NULL");
        $this->addSql('ALTER TABLE orders ADD tracking_token VARCHAR(64) DEFAULT NULL');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_ORDER_TRACKING_TOKEN ON orders (tracking_token)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX UNIQ_ORDER_TRACKING_TOKEN');
        $this->addSql('ALTER TABLE orders DROP tracking_token');
        $this->addSql('ALTER TABLE orders DROP channel');
    }
}
