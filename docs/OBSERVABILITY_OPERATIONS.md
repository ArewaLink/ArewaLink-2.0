# ArewaLink 2.0 Observability Operations Contract

This document defines the Step 65 operational monitoring, alerting, incident-response, and runbook contract for ArewaLink 2.0. It is intentionally provider-neutral and does not claim that Prometheus, Grafana, Datadog, Sentry, CloudWatch, or any other monitoring platform is already installed or configured.

## 1. Service Health Model

Required health concepts: liveness, readiness, dependency health, API availability, database connectivity, Redis connectivity, degraded state, and unavailable state.

### Liveness

Liveness answers the question: is the process still alive and running?

- Primary checks: process uptime, active scheduler heartbeats, and service heartbeat signals
- Healthy: the service is responsive and running
- Degraded: the service is alive but shows unhealthy or slow behavior
- Unavailable: the service has stopped or cannot safely respond

### Readiness

Readiness answers the question: is the service ready to accept work and serve traffic?

- Required evidence: database connectivity, Redis connectivity, dependency health, and startup validation
- API availability is only considered healthy when the service passes readiness and dependency checks
- Healthy: dependencies pass readiness checks and requests can safely be served
- Degraded: server is up but dependency health is partial or unstable
- Not ready: startup or dependency checks failed and traffic should be withheld

### Dependency Health

Dependency health captures the state of the service-critical paths that the application depends on.

- API dependency checks: PostgreSQL, Redis, queue workers, payment gateway reachability, and auth validators
- Database connectivity and health: Postgres health, migration availability, and pool readiness must be validated before the API is considered ready
- Redis connectivity and health: cache and queue dependencies must be validated before read/write workloads are considered safe
- Degraded dependency health: partial dependency access; requests may continue with reduced safety or scope
- Unavailable dependency health: critical upstream path is failing and the service should preserve safety or route to a degraded mode

### Health States

- Healthy: service and dependencies are validated and operating within expected boundaries
- Degraded state: service remains available but cannot fully meet the expected SLA or dependency contract
- Unavailable state: service cannot safely serve requests and should be considered out of service

## 2. Monitoring Contract

### API monitoring

- Request rate by route and method
- Latency distribution and p95/p99 tracking
- Error rate by route and status code bucket
- HTTP status distribution for 2xx, 4xx, and 5xx responses
- Request IDs and trace IDs propagated through logs and request correlation

### Database monitoring

- Connectivity success and failure rate
- Query failure count and timeout detection
- Connection pressure and pool saturation
- Query latency distribution
- Migration state and drift detection

### Redis monitoring

- Connectivity and ping success
- Command failure rate and timeout tracking
- Redis latency distribution
- Queue health and backlog metrics where used by workers or ratelimiting

### Frontend monitoring

- Page and asset availability
- Client-side asset loading failures
- API connectivity errors from the browser to the backend

### Worker monitoring

- Queue depth and backlog age
- Job failure and retry rate
- Retry pressure and stalled worker backlog
- Worker heartbeat and active executor count

### Authentication and security monitoring

- Authentication failures and token validation errors
- Authorization failures and privilege issues
- Rate-limit events and suspicious burst activity
- Suspicious activity signals, blocked requests, and anomaly spikes

### Payments monitoring

- Payment failure signals, gateway errors, and timeout patterns
- Webhook failure and retry patterns
- Reconciliation exceptions and ledger mismatch detection

## 3. Alerting Severity Model

### SEV-1: Critical production outage / security incident

- Trigger: critical outage or active security incident affecting trust, availability, or data safety
- Response: establish incident bridge and trigger immediate containment
- Escalation: incident commander, service owner, security lead, and operations leadership
- Communication: immediate status message with impact and planned response
- Resolution: restore or contain the incident with evidence and a documented recovery record

### SEV-2: Major production degradation

- Trigger: a production service is materially degraded and user-critical workflows are impacted
- Response: active triage and mitigation with stakeholder updates
- Escalation: owner and senior engineering on-call
- Communication: incident channel update and user-impact summary
- Resolution: restore service or reduce impact with verification evidence

### SEV-3: Limited issue with workaround

- Trigger: partial degradation with a workaround or lower impact
- Response: investigation and mitigation within regular operational response windows
- Escalation: service owner and relevant support or platform owners
- Communication: operational status note and tracking ticket
- Resolution: restore normal service or a safe reduced-capability mode

### SEV-4: Minor issue or non-urgent defect

- Trigger: limited operational issue with low user impact
- Response: track and address through standard operational work
- Escalation: service owner or queue-based triage
- Communication: issue tracker update as needed
- Resolution: resolve in regular work and verify no operational risk remains

## 4. Alert Deduplication and Noise Control

- Group alerts by service, environment, and root cause
- Collapse multiple notifications into one active incident until recovery is verified
- Use cooldown windows to suppress repeated alerts for the same issue while it remains active
- Suppress repeated failures when the incident is already acknowledged and action is underway
- Emit recovery notifications only after the service returns to healthy or acceptable degraded state
- Escalate only when the issue remains active beyond the configured response window or severity changes
- Honor maintenance windows and temporarily suppress non-critical alerts during approved work
- Reclassify or close false-positive alerts supported by clear evidence

## 5. Incident Lifecycle

The required lifecycle is:

DETECTED → TRIAGED → ACKNOWLEDGED → INVESTIGATING → MITIGATING → RECOVERING → RESOLVED → POST-INCIDENT REVIEW

Operational ownership expectations:

- The owning service team is responsible for triage and mitigation ownership
- The incident commander is responsible for coordination when the issue becomes severe
- Evidence must be collected and preserved for every major incident
- Recovery is not considered complete until health and dependency checks are re-verified

## 6. Incident Evidence

During an incident, capture:

- timestamp
- affected service
- severity
- request IDs and trace IDs where available
- relevant logs
- health status
- deployment version
- environment
- dependency status
- mitigation actions
- recovery evidence
- final root cause
- follow-up actions

Protective requirements:

- Do not capture secrets, passwords, tokens, OTPs, or unnecessary personal data
- Mask credentials and keep logs scoped to operational evidence only

## 7. Operational Runbooks

### A. API unavailable

- Symptoms: API fails health checks or stops answering requests
- First checks: service process health, API health endpoint, dependency status, and recent deployments
- Evidence: request IDs, health response, logs, last known good deployment version
- Safe mitigation principles: pause or isolate risky traffic only if required and document the impact
- Escalation: service owner and incident commander if unavailable for longer than the response window
- Recovery verification: confirm health endpoint success and dependency checks are green
- Post-incident requirement: document change in symptoms, root cause, and evidence

### B. Database unavailable

- Symptoms: connection failures, read/write errors, or migration readiness issues
- First checks: PostgreSQL connectivity, pool pressure, migration status, and recent schema changes
- Evidence: DB logs, dependency health, migration state, release version
- Safe mitigation principles: no direct production mutation during triage unless an authorized runbook explicitly permits it
- Escalation: database owner and service owner if availability is critical
- Recovery verification: connectivity and migration checks return to healthy state
- Post-incident requirement: review schema or migration correlation and verify no unsafe mutation occurred

### C. Redis unavailable

- Symptoms: cache, queue, or rate-limit failures
- First checks: Redis connectivity, latency, and backlog or command failures
- Evidence: queue depth, latency metrics, and recent job failures
- Safe mitigation principles: protect request flow and avoid destructive queue resets without approval
- Escalation: service owner and incident commander for queue-backed failures
- Recovery verification: Redis health and queue backlog are back to normal
- Post-incident requirement: confirm queue recovery and any retry pressure is documented

### D. Elevated API errors

- Symptoms: elevated 4xx/5xx patterns
- First checks: route-specific error clustering, dependency errors, and trace IDs
- Evidence: logs, request IDs, dependency status, and deployment correlation
- Safe mitigation principles: limit or isolate the failing route without removing auditability
- Escalation: service owner if error rates materially impact core functionality
- Recovery verification: rate and status distribution returns to the baseline range
- Post-incident requirement: examine whether release or dependency changes caused the issue

### E. High API latency

- Symptoms: request latency exceeds acceptable performance thresholds while availability remains present
- First checks: dependency latency, queue pressure, process saturation, and route-level p95/p99 metrics
- Evidence: latency distribution, dependency health, and request trace data
- Safe mitigation principles: reduce non-critical load and protect critical user workflows
- Escalation: service owner when latency crosses major thresholds or impacts SLA
- Recovery verification: latency returns to expected operating range without new failure spikes
- Post-incident requirement: capture the contributing factor and follow-up action

### F. Authentication failure spike

- Symptoms: 401/403 spikes or suspicious login volume
- First checks: authentication failure rate, token validation errors, rate-limit patterns, and suspicious activity signals
- Evidence: logs, request IDs, auth service metrics, and incident timeline
- Safe mitigation principles: limit risky user-path exposure only if necessary; do not expose secrets or credentials
- Escalation: security owner and service owner for sustained or suspicious events
- Recovery verification: failure rate returns to baseline with no residual abuse pattern
- Post-incident requirement: document attack path or root cause and prevention follow-up

### G. Payment/webhook degradation

- Symptoms: failed payment attempts, webhook retries, or ledger mismatch
- First checks: gateway status, webhook success rate, queue backlog, and reconciliation exceptions
- Evidence: payment IDs, gateway logs, retry counts, and reconciliation status
- Safe mitigation principles: preserve audit logs and avoid destructive replay without approval
- Escalation: payments owner and incident commander for severe or customer-facing failures
- Recovery verification: reconciliation and callback success return to expected operation
- Post-incident requirement: review release correlation, retry patterns, and financial impact

### H. Queue/worker degradation

- Symptoms: backlog growth, job retries, or worker unavailability
- First checks: queue depth, worker heartbeat, retries, and stale jobs
- Evidence: queue backlog, worker health, job history, and deployment metadata
- Safe mitigation principles: reduce queue load and preserve jobs until recovery is validated
- Escalation: service owner and operations if backlog blocks core production workflows
- Recovery verification: queue depth and worker health return to normal operating levels
- Post-incident requirement: document the load pattern and whether a release introduced the queue stress

### I. Frontend unavailable

- Symptoms: page load failures or persistent browser-side API failures
- First checks: frontend asset availability, API health endpoint, and browser connectivity logs
- Evidence: browser error logs, asset status, health endpoint response, and user impact
- Safe mitigation principles: keep the service safe by protecting affected routes or limiting user access while preserving evidence
- Escalation: frontend owner and service owner if the production path is blocked
- Recovery verification: frontend assets and API connectivity pass checks again
- Post-incident requirement: confirm no release or routing issue remains unresolved

### J. Security incident

- Symptoms: suspicious access pattern, unauthorized activity, or abnormal authentication/security events
- First checks: failure spikes, blocked requests, and unusual access or data-access patterns
- Evidence: request IDs, logs, auth telemetry, and timeline of impacted resources
- Safe mitigation principles: isolate affected path, restrict access, and never expose secrets in the record
- Escalation: security lead and operations leadership
- Recovery verification: security controls are restored and the attack vector is contained
- Post-incident requirement: perform evidence review and remediation follow-up

## 8. Deployment and Release Correlation

Operational incidents must be correlated with:

- release version
- deployment timestamp
- environment
- commit SHA
- migration state

The Step 64 deployment contract remains the authoritative environment model for mapping incidents to development, staging, and production. The operational record should associate health issues with the active branch, build, and schema state so that root cause analysis remains auditable.

## 9. Production Safety

- No direct production database mutation during incident triage unless an authorized runbook explicitly permits it
- No credential sharing or secret disclosure through logs or issue tracking
- No secrets in logs, metrics, traces, or screenshots
- No destructive recovery without approval and evidence from the incident review
- Staging validation before production changes
- Backups and recovery evidence must be gathered before high-risk recovery actions

## 10. Operational Acceptance Contract

Acceptable operational readiness for later production steps includes:

- health endpoint availability
- monitoring coverage for critical service categories
- severity model with escalation responsibilities
- incident lifecycle tracking
- runbook coverage for required failure modes
- release correlation metadata
- recovery verification and auditability
- secret safety and personal-data protection

This contract is considered operationally ready only when the repository documents the required observability and incident workflow without claiming installed cloud or vendor tooling that is not actually configured.
