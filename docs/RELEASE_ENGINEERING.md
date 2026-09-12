# ArewaLink 2.0 Release Engineering

This document defines the Step 63 CI and staging contract. It does not deploy infrastructure or claim production readiness.

## CI Gates

The repository workflow at `.github/workflows/ci.yml` runs for pull requests and pushes to `main`:

1. `npm ci` using the committed `package-lock.json`
2. `npm run lint`
3. `npx tsx tests/foundation/run-tests.ts`
4. `npx tsx tests/e2e/step62-automated-testing-e2e-regression.test.ts`
5. `npm run build`

Any failed command fails the workflow. The foundation runner remains the authoritative 42-suite regression gate and is not modified by Step 63.

## Environment Contract

- `development`: local work and deterministic in-memory tests; frontend port `3000`, API port `4000`, API prefix `/api/v1`.
- `staging`: a production-shaped validation environment supplied by a later deployment system; use a staging-only database and Redis target, inject secrets through the environment/secrets manager, and keep `APP_ENV=staging`.
- `production`: intentionally outside Step 63. No deployment, infrastructure provisioning, or production service access is automated here.

Staging must never use `arewalink_db`, production credentials, or production provider endpoints. CI uses `NODE_ENV=test`, `APP_ENV=test`, `SEARCH_REPOSITORY=memory`, and no external service credentials.

## Release Sequence

Dependency installation -> static/type validation -> full regression -> Step 62 certification -> production build -> staging validation -> human release approval -> later production deployment.

Staging validation and production deployment are contracts only in Step 63. Infrastructure as code, monitoring, incident response, launch, and deployment automation belong to later roadmap steps.

## Safe Credentials

Workflow files contain no credential values. Future staging credentials must be supplied through the hosting platform's secret store or environment injection. `.env` files and private configuration must not be uploaded as CI artifacts.
