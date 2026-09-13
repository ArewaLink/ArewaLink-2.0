import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep65MonitoringAlertsIncidentResponse(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 65: Monitoring, Alerts, Incident Response & Operational Runbooks';

  try {
    const contract = JSON.parse(readFileSync(new URL('../../infrastructure/observability-contract.json', import.meta.url), 'utf8')) as Record<string, any>;
    const docs = readFileSync(new URL('../../docs/OBSERVABILITY_OPERATIONS.md', import.meta.url), 'utf8');

    const requiredTopLevel = ['contractVersion', 'application', 'runtime', 'environments', 'serviceHealth', 'monitoring', 'severityModel', 'alerting', 'incidentLifecycle', 'evidenceRequirements', 'runbooks', 'releaseCorrelation', 'productionSafety', 'operationalReadiness', 'providerNeutralImplementation'];
    for (const key of requiredTopLevel) {
      if (!(key in contract)) throw new Error(`Missing observability contract section: ${key}`);
    }

    if (contract.runtime?.frontendPort !== 3000 || contract.runtime?.apiPort !== 4000 || contract.runtime?.apiPrefix !== '/api/v1') throw new Error('Runtime boundary contract changed');
    if (contract.runtime?.healthPath !== '/api/v1/health') throw new Error('Health endpoint contract is missing');
    if (!Array.isArray(contract.environments) || !contract.environments.includes('development') || !contract.environments.includes('staging') || !contract.environments.includes('production')) throw new Error('Environment contract is incomplete');

    for (const phase of ['liveness', 'readiness', 'dependencyHealth']) {
      if (!contract.serviceHealth?.[phase]) throw new Error(`Missing health model: ${phase}`);
    }

    for (const category of ['api', 'database', 'redis', 'frontend', 'workers', 'security', 'payments']) {
      if (!contract.monitoring?.[category]) throw new Error(`Missing monitoring category: ${category}`);
    }

    for (const severity of ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4']) {
      if (!contract.severityModel?.[severity]) throw new Error(`Missing alert severity: ${severity}`);
    }

    for (const rule of ['grouping', 'deduplication', 'cooldown', 'repeatedFailureSuppression', 'recoveryNotifications', 'escalation', 'maintenanceWindows', 'falsePositiveHandling']) {
      if (!contract.alerting?.[rule]) throw new Error(`Missing alerting rule: ${rule}`);
    }

    const requiredLifecycle = ['DETECTED', 'TRIAGED', 'ACKNOWLEDGED', 'INVESTIGATING', 'MITIGATING', 'RECOVERING', 'RESOLVED', 'POST-INCIDENT REVIEW'];
    for (const state of requiredLifecycle) {
      if (!contract.incidentLifecycle.includes(state)) throw new Error(`Missing incident lifecycle state: ${state}`);
    }

    for (const item of ['timestamp', 'affectedService', 'severity', 'requestId', 'traceId', 'logs', 'healthStatus', 'deploymentVersion', 'environment', 'dependencyStatus', 'mitigationActions', 'recoveryEvidence', 'rootCause', 'followUpActions']) {
      if (!contract.evidenceRequirements.includes(item)) throw new Error(`Missing evidence requirement: ${item}`);
    }

    const requiredRunbooks = ['api_unavailable', 'database_unavailable', 'redis_unavailable', 'elevated_api_errors', 'high_api_latency', 'authentication_failure_spike', 'payment_webhook_degradation', 'queue_worker_degradation', 'frontend_unavailable', 'security_incident'];
    for (const runbook of requiredRunbooks) {
      if (!contract.runbooks?.[runbook]) throw new Error(`Missing required runbook: ${runbook}`);
    }

    if (!contract.productionSafety?.noDirectProductionMutation || !contract.productionSafety?.noCredentialSharing || !contract.productionSafety?.noSecretsInLogs) throw new Error('Production safety rules missing');
    if (!contract.releaseCorrelation || !contract.releaseCorrelation.environment || !contract.releaseCorrelation.releaseVersion) throw new Error('Release correlation contract missing');
    if (!contract.operationalReadiness?.healthEndpointAvailability || !contract.operationalReadiness?.monitoringCoverage || !contract.operationalReadiness?.secretSafety) throw new Error('Operational readiness contract incomplete');

    if (!docs.includes('liveness') || !docs.includes('readiness') || !docs.includes('dependency health')) throw new Error('Observability operations doc missing health concepts');
    if (!docs.includes('SEV-1') || !docs.includes('SEV-2') || !docs.includes('SEV-3') || !docs.includes('SEV-4')) throw new Error('Severity model missing from docs');
    if (!docs.includes('DETECTED') || !docs.includes('POST-INCIDENT REVIEW')) throw new Error('Incident lifecycle missing from docs');
    if (!docs.includes('API unavailable') || !docs.includes('Database unavailable') || !docs.includes('Security incident')) throw new Error('Required runbook content missing from docs');
    if (!docs.includes('provider-neutral') || !docs.includes('not claim')) throw new Error('Provider-neutral requirement missing from docs');
    if (!docs.includes('production safety') && !docs.includes('No direct production database mutation')) throw new Error('Production safety requirement missing from docs');
    if (/Prometheus|Grafana|Datadog|Sentry|CloudWatch/i.test(docs) && !docs.includes('provider-neutral')) throw new Error('False monitoring platform claim detected');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep65MonitoringAlertsIncidentResponse();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
