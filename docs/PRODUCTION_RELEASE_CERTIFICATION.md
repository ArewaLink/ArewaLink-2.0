# ArewaLink 2.0 Production Release Certification

This document defines the Step 66 release-certification foundation for ArewaLink 2.0. It is intentionally a provider-neutral and auditable contract for production launch readiness. It does not perform a production deployment, does not publish to a store, and does not claim that cloud infrastructure or real production credentials are available or active.

## 1. Release Identity

The release record must capture:

- product: ArewaLink 2.0
- release version contract: a release version must be assigned before production approval
- Git commit/SHA: the release candidate must be tied to the exact source revision used for the build
- release candidate: a release tag or candidate identifier must be associated with the build record
- build identification: artifact metadata or build hash must be retained for traceability
- environment identification: the exact target environment must be documented as development, staging, or production

The release certification gate must document the build, runtime contract, and environment mapping before it can be considered for controlled staging or later production authorization.

## 2. Production Environment

The production environment contract must preserve the canonical runtime boundaries and explicitly distinguish local/development, staging, and production:

- local/development: local runtime boundary for development validation only; frontend and API remain on the canonical ports but must not be treated as production-ready
- staging: isolated pre-production environment used to verify runtime readiness, dependencies, and release behavior before production approval
- production: isolated production runtime with explicit approval gate and readiness evidence before launch authorization
- frontend: localhost or production frontend service at port 3000
- backend/API: port 4000
- production API: the production API must run on the canonical API port 4000 with the /api/v1 prefix and must only be considered ready when health, database, Redis, and dependency checks pass
- production frontend: the production frontend must be validated as a distinct runtime from local or staging build artifacts
- API prefix: /api/v1
- health endpoint: GET /api/v1/health
- database target: arewalink_v2_db
- Redis dependency: required runtime dependency for cache, rate limiting, and queue behaviors where applicable
- environment separation: development, staging, and production remain logically isolated
- production secrets: supplied only through the approved environment and secrets management mechanism
- no development credentials in production
- no demo credentials in production
- no test accounts in production
- no legacy database usage
- release approval: explicit release approval is required before production authorization is granted
- rollback readiness: a rollback plan and safe fallback path are required before production launch authorization

The production API readiness gate must require all of the following before production authorization is granted:

- GET /api/v1/health returns healthy status for the target production instance
- PostgreSQL connectivity and migration readiness are validated for arewalink_v2_db
- Redis connectivity and runtime health are validated
- dependency health is validated for the API path and downstream services
- the environment is explicitly identified as production and remains isolated from development and staging values
- production approval is recorded before launch authorization
- release approval is documented and retained before final production authorization
- the legacy database is rejected and not used as the production target
- no hard-coded production secrets or demo credentials are committed in source or release artifacts
- rollback readiness is explicitly documented for the release, including the fallback path if health or dependency checks fail

The release certification gate must expressly reject the use of the legacy database and must prohibit unapproved production environment leakage.

## 3. Application Health

This section reuses the Step 65 observability contract and requires explicit verification before release approval. Required health certification concepts are: liveness, readiness, dependency health, API availability, Database connectivity, Redis connectivity, Degraded state, and Unavailable state.

### liveness

The service must be alive and still running. Liveness is not the same as active request readiness.

### readiness

The service must be ready to accept work and pass dependency checks before it is considered live for production traffic.

### API availability

The API must pass the canonical health endpoint and respond in a way consistent with the product contract.

### Database connectivity

The application must validate PostgreSQL connectivity, migration readiness, and database dependency health before production authorization.

### Redis connectivity

Redis must be reachable and healthy for cache, rate limiting, and queue use where relevant.

### Dependency health

Critical upstream or downstream dependencies must be explicitly validated. A service is not considered release-ready if a required dependency cannot be verified.

### Degraded state

A degraded state must remain controlled and evidence-backed. It must not be represented as healthy production readiness.

### Unavailable state

An unavailable state is a release-blocking condition unless there is explicit evidence of mitigation and recovery with controlled operator approval.

## 4. Build Certification

Release certification must document whether the project passed the relevant build checks and the exact state of the evidence.

- dependency installation: repository-defined dependencies must be installed according to the project workflow
- TypeScript/build verification: the TypeScript contract and build process must be checked with the canonical repository commands
- production frontend build: the frontend production build must be generated in the repository-defined workflow
- backend startup verification: the API must start and answer the canonical health endpoint
- generated build artifacts: the build artifact must be retained and associated with the release candidate
- reproducibility expectations: the release should be reproducible from the same source and environment contract

No check may be marked as passed unless the repository evidence confirms it.

## 5. Regression Certification

The release gate must document:

- full regression suite status
- Step-specific certification tests such as Step 64 and Step 65
- release-blocking failures
- known baseline issues that remain unresolved

The existing repository-wide lint issue must not be hidden or falsely marked as passed. If repository-wide lint or a broad suite remains red because of a pre-existing issue, it must be represented honestly as a release-gate condition.

## 6. Database Release Readiness

The production release gate must cover:

- correct production database target: arewalink_v2_db
- migration policy: migration execution must remain controlled and explicit; production migrations are not part of the local release certification contract
- migration approval: production schema changes require explicit authorization
- backup requirement: backup and restore evidence must exist before any high-risk recovery action
- rollback strategy: a documented rollback path or safe fallback is required for meaningful runtime or schema changes
- schema compatibility: schema compatibility and migration status must be checked against the production candidate and environment contract
- legacy database protection: the legacy database remains off-limits for production usage
- prohibition on unapproved production migrations

This document does not execute any production migration or database change.

## 7. Redis and Runtime Readiness

- Redis availability and reachability must be validated for the target runtime
- queue and worker behavior must be checked for backlog, worker heartbeat, and failure pressure
- cache behavior must not hide or distort health status
- degraded or failing Redis conditions must be treated as service-risk conditions
- production configuration must remain separated from local development or testing settings

## 8. Security Release Gate

The release certification shall confirm:

- no hard-coded production secrets
- no demo credentials
- authentication boundary remains in place
- authorization/RBAC remains enforced
- CORS is restricted to approved origins
- security headers are enabled according to the configured runtime contract
- request limits and abuse protections remain enabled
- webhook/payment protections remain active
- media access controls remain enforced
- IDOR protections remain mandatory
- secrets are managed through secure secret management only

The release gate must not create false claims of production readiness by using a local or test credential model in production.

## 9. Store Readiness

The mobile release readiness checklist covers required Android production store readiness, without performing a store submission:

- Android application identity
- package/application ID
- version name
- version code
- release signing configuration
- AAB generation
- production build verification
- app icon
- splash/startup presentation
- permissions
- privacy policy
- terms of service
- data handling and retention requirements

This is a release readiness checklist and not a real App Store or Google Play publication step. It is a certification artifact for controlled release evaluation and must not imply that store publication or real production deployment has already occurred.

## 10. Operational Acceptance Contract

The production release gate is considered ready only when:

- the environment is explicitly mapped
- the release identity is attached to the build
- health checks are documented and verified
- dependency status is known
- build status is recorded accurately
- regression and Step-specific tests are documented honestly
- database and Redis readiness are mapped to the release
- security controls are verified
- store-readiness requirements are documented
- no false claim is made about production deployment occurring

## 11. Release Gate Summary

This Step 66 creates the release certification foundation for later controlled staging and production authorization. It does not replace operational deployment approvals, does not bypass security review, and does not perform a real production launch.
