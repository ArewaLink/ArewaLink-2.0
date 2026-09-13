# ArewaLink 2.0 Infrastructure and Deployment Contract

This is the Step 64 infrastructure foundation. It defines reproducible environment and deployment contracts; it does not provision cloud resources or perform a production deployment.

## Discovered Topology

```text
Internet/client
      |
      v
Frontend :3000
      |
      v
API /api/v1 :4000
      +---- PostgreSQL 16 (`arewalink_v2_db`)
      +---- Redis 7 (cache, rate limits, queues)
      +---- background workers through the existing queue contract
```

The local dependency stack is [infrastructure/docker-compose.yml](../infrastructure/docker-compose.yml). It is for local development and uses environment injection for the database password. It must not be pointed at production services.

## Environment Contract

The machine-readable contract is [infrastructure/environment-contract.json](../infrastructure/environment-contract.json).

- `development`: localhost frontend/API and local-only PostgreSQL/Redis.
- `staging`: isolated production-shaped services, `APP_ENV=staging`, platform-managed secrets, and explicit approval before deployment.
- `production`: separate PostgreSQL/Redis targets and platform-managed secrets. Deployment remains manual and belongs to a later roadmap step.

All environments preserve frontend port `3000`, API port `4000`, and `/api/v1`. The application database is `arewalink_v2_db`; `arewalink_db` is legacy and must be rejected by deployment validation.

## Secrets and Configuration

Required database and Redis values come from environment variables or a deployment platform secret store. Secret values are never committed, placed in images, or echoed into CI logs. CI continues to use `SEARCH_REPOSITORY=memory` and does not connect to PostgreSQL or Redis.

Required database variables are `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DB_SSL_MODE`. Redis uses `REDIS_HOST`, `REDIS_PORT`, and optional `REDIS_DB`. Environment validation should report only whether a secret is present, never its value.

## Deployment Sequence

1. Step 63 CI validation
2. Build the frontend artifact
3. Package the application using the target platform's controlled mechanism
4. Deploy to isolated staging
5. Smoke-check `GET /api/v1/health`
6. Obtain human release approval
7. Deploy to production in a later authorized step
8. Perform later post-deployment verification

Step 64 does not include Terraform/Pulumi apply, Kubernetes apply, cloud provisioning, DNS, certificates, production migrations, monitoring, incident response, or production launch.

## Migration and Database Safety

Existing migrations are consumed by an operator-controlled deployment process. No migration is changed or executed by local Step 64 validation. No database reset or destructive command is part of the contract. The legacy `arewalink_db` target is never an application deployment target.
