.PHONY: up down logs migrate seed seed-storefront storefront-dev test lint quality shell-api shell-frontend build deploy deploy-down

COMPOSE = docker compose -f docker-compose.dev.yml
COMPOSE_PROD = docker compose

up:
	$(COMPOSE) up -d --build

down:
	$(COMPOSE) down

deploy:
	$(COMPOSE_PROD) up -d --build

deploy-down:
	$(COMPOSE_PROD) down

logs:
	$(COMPOSE) logs -f

migrate:
	$(COMPOSE) exec api php bin/console doctrine:migrations:migrate --no-interaction

seed:
	$(COMPOSE) exec api php bin/console app:seed-identity
	$(COMPOSE) exec api php bin/console app:seed-catalog
	$(COMPOSE) exec api php bin/console app:seed-inventory
	$(COMPOSE) exec api php bin/console app:seed-production-config
	$(COMPOSE) exec api php bin/console app:seed-storefront --hide-others

seed-storefront:
	$(COMPOSE) exec api php bin/console app:seed-storefront

storefront-dev:
	cd storefront && npm run dev

test: test-backend test-frontend

test-backend:
	$(COMPOSE) exec api php bin/phpunit

test-frontend:
	cd frontend && npm run test

lint: lint-backend lint-frontend

lint-backend:
	$(COMPOSE) exec api composer cs-check
	$(COMPOSE) exec api composer phpstan

lint-frontend:
	cd frontend && npm run lint && npm run typecheck

quality:
	$(COMPOSE) exec api composer quality

build:
	$(COMPOSE) build
	cd frontend && npm run build

shell-api:
	$(COMPOSE) exec api sh

shell-frontend:
	$(COMPOSE) exec frontend sh
