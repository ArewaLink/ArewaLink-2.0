import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep67PostLaunchStabilization(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 67: Post-Launch Stabilization, QA Sign-Off & Production Gate';

  try {
    const contract = JSON.parse(readFileSync(new URL('../../infrastructure/post-launch-stabilization-contract.json', import.meta.url), 'utf8')) as Record<string, any>;
    const docs = readFileSync(new URL('../../docs/POST_LAUNCH_STABILIZATION.md', import.meta.url), 'utf8');

    for (const section of ['step', 'title', 'scope', 'runtime', 'environments', 'stabilizationPhases', 'healthConcepts', 'qaDomains', 'severityLevels', 'releaseBlockers', 'incidentResponse', 'rollback', 'signOff', 'productionGate', 'evidence', 'prohibitedActions', 'currentState']) {
      if (!(section in contract)) throw new Error(`Missing Step 67 contract section: ${section}`);
    }

    if (contract.step !== 67 || contract.title !== 'Post-Launch Stabilization, QA Sign-Off & Production Gate') throw new Error('Step 67 identity mismatch');
    if (contract.runtime?.frontendPort !== 3000 || contract.runtime?.apiPort !== 4000 || contract.runtime?.apiPrefix !== '/api/v1' || contract.runtime?.healthEndpoint !== '/api/v1/health' || contract.runtime?.database !== 'arewalink_v2_db') throw new Error('Canonical runtime contract changed');
    for (const environment of ['development/local', 'staging', 'production']) {
      if (!contract.environments.includes(environment)) throw new Error(`Missing environment: ${environment}`);
    }

    for (const phase of ['immediatePostReleaseVerification', 'earlyStabilization', 'monitoredStabilization', 'finalQASignOff']) {
      if (!contract.stabilizationPhases?.[phase]) throw new Error(`Missing stabilization phase: ${phase}`);
    }
    for (const concept of ['liveness', 'readiness', 'dependencyHealth', 'apiAvailability', 'databaseConnectivity', 'redisConnectivity', 'degradedState', 'unavailableState']) {
      if (!contract.healthConcepts?.[concept]) throw new Error(`Missing health concept: ${concept}`);
    }
    for (const domain of ['security', 'privacy', 'payments', 'backup/recovery readiness', 'accessibility', 'performance', 'observability']) {
      if (!contract.qaDomains.includes(domain)) throw new Error(`Missing QA domain: ${domain}`);
    }
    for (const severity of ['Critical', 'High', 'Medium', 'Low']) {
      if (!contract.severityLevels?.[severity]) throw new Error(`Missing severity level: ${severity}`);
    }
    if (!contract.severityLevels.Critical.blocksProductionApproval || !contract.severityLevels.High.blocksProductionApproval) throw new Error('Blocking severity policy is incomplete');
    for (const blocker of ['critical security vulnerability', 'authentication failure', 'authorization bypass', 'data corruption', 'database failure', 'Redis failure affecting critical workflows', 'payment integrity failure', 'privacy breach', 'unrecoverable application startup failure', 'critical regression', 'failed rollback capability', 'failed health checks', 'unresolved critical production incident']) {
      if (!contract.releaseBlockers.includes(blocker)) throw new Error(`Missing release blocker: ${blocker}`);
    }
    for (const step of ['detection', 'triage', 'escalation', 'containment', 'rollback', 'recovery', 'verification', 'closure', 'post-incident review']) {
      if (!contract.incidentResponse.lifecycle.includes(step)) throw new Error(`Missing incident response step: ${step}`);
    }
    for (const role of ['engineering verification', 'QA verification', 'security verification', 'operations/release verification']) {
      if (!contract.signOff.requiredRoles.includes(role)) throw new Error(`Missing sign-off role: ${role}`);
    }
    if (!contract.rollback.knownRollbackTarget || !contract.rollback.rollbackAuthorization || !contract.rollback.migrationCompatibility || !contract.rollback.artifactVersionTraceability) throw new Error('Rollback readiness is incomplete');
    if (!contract.productionGate.requiredEvidenceGreen || contract.productionGate.activationClaimed || contract.currentState === 'ACTIVATED') throw new Error('Production activation must not be claimed');

    for (const phrase of ['post-launch stabilization', 'QA sign-off', 'production gate', 'release-blocking', 'severity model', 'incident response', 'rollback', 'evidence', 'READY FOR PRODUCTION', 'PRODUCTION ACTIVATED', 'development/local', 'staging', 'production', 'liveness', 'readiness', 'dependency health', 'API availability', 'database connectivity', 'Redis connectivity', 'degraded state', 'unavailable state', 'security', 'privacy', 'payments', 'backup/recovery', 'accessibility', 'performance', 'observability']) {
      if (!docs.toLowerCase().includes(phrase.toLowerCase())) throw new Error(`Missing required documentation concept: ${phrase}`);
    }
    if (!docs.includes('actual production deployment') || !docs.includes('does not claim that production is live') || !docs.includes('must not be interpreted as production activation')) throw new Error('Production activation distinction is incomplete');
    if (!docs.includes('Critical') || !docs.includes('High') || !docs.includes('Medium') || !docs.includes('Low')) throw new Error('Severity model missing from documentation');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep67PostLaunchStabilization();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
