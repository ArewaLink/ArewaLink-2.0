# ArewaLink 2.0 Infrastructure

Local orchestration configuration for development services including PostgreSQL 16+ and Redis 7+.

## Commands:
- Start services: `docker compose -f infrastructure/docker-compose.yml up -d`
- Stop services: `docker compose -f infrastructure/docker-compose.yml down`
- Logs: `docker compose -f infrastructure/docker-compose.yml logs -f`
