.PHONY: up down build migrate shell test seed backfill lint format

up:
	docker compose -f infra/docker-compose.yml up -d

down:
	docker compose -f infra/docker-compose.yml down

build:
	docker compose -f infra/docker-compose.yml build

logs:
	docker compose -f infra/docker-compose.yml logs -f

migrate:
	docker compose -f infra/docker-compose.yml exec backend python manage.py migrate

makemigrations:
	docker compose -f infra/docker-compose.yml exec backend python manage.py makemigrations

shell:
	docker compose -f infra/docker-compose.yml exec backend python manage.py shell

test:
	docker compose -f infra/docker-compose.yml exec backend pytest

seed:
	docker compose -f infra/docker-compose.yml exec backend python manage.py seed_stocks

backfill:
	docker compose -f infra/docker-compose.yml exec backend python manage.py backfill_data

lint:
	docker compose -f infra/docker-compose.yml exec backend flake8 .
	cd frontend && bun run lint

format:
	docker compose -f infra/docker-compose.yml exec backend black .

flower:
	docker compose -f infra/docker-compose.yml up flower
