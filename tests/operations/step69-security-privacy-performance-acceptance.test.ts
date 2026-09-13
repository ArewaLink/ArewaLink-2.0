import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep69SecurityPrivacyPerformanceAcceptance(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 69: Security, Privacy, Performance & Production Acceptance Review';

  try {
    const contract = JSON.parse(readFileSync(new URL('../../infrastructure/security-privacy-performance-acceptance-contract.json', import.meta.url), 'utf8')) as Record<string, any>;
    const docs = readFileSync(new URL('../../docs/SECURITY_PRIVACY_PERFORMANCE_ACCEPTANCE.md', import.meta.url), 'utf8');

    for (const section of ['step', 'title', 'objective', 'dependencies', 'canonicalRuntime', 'reviewScope', 'securityAcceptance', 'privacyAcceptance', 'performanceAcceptance', 'availabilityAcceptance', 'observabilityEvidence', 'productionReadiness', 'findings', 'severityModel', 'releaseBlockers', 'remediation', 'evidenceModel', 'signOff', 'prohibitedActions', 'currentState']) {
      if (!(section in contract)) throw new Error(`Missing Step 69 contract section: ${section}`);
    }
    if (contract.step !== 69 || contract.title !== 'Security, Privacy, Performance & Production Acceptance Review') throw new Error('Step 69 identity mismatch');
    if (contract.canonicalRuntime?.frontendPort !== 3000 || contract.canonicalRuntime?.apiPort !== 4000 || contract.canonicalRuntime?.apiBase !== '/api/v1' || contract.canonicalRuntime?.healthEndpoint !== '/api/v1/health' || contract.canonicalRuntime?.database !== 'arewalink_v2_db' || contract.canonicalRuntime?.redis !== 'Redis 7') throw new Error('Canonical runtime contract changed');

    for (const dependency of ['Step 54:', 'Step 55:', 'Step 60:', 'Step 61:', 'Step 67:', 'Step 68:']) {
      if (!contract.dependencies.some((item: string) => item.startsWith(dependency))) throw new Error(`Missing dependency: ${dependency}`);
    }
    for (const state of ['REQUIREMENT_DEFINED', 'EVIDENCE_REQUIRED', 'EVIDENCE_SUPPLIED', 'ACCEPTANCE_PASSED', 'ACCEPTANCE_BLOCKED']) {
      if (!contract.reviewScope.evidenceStates.includes(state) || !contract.evidenceModel.statuses.includes(state)) throw new Error(`Missing evidence state: ${state}`);
    }
    for (const control of ['authentication', 'password policy', 'token security', 'cryptography', 'RBAC', 'authorization', 'IDOR protection', 'rate limiting', 'abuse prevention', 'auditability', 'secrets management', 'security headers']) {
      if (!contract.securityAcceptance.controls.includes(control)) throw new Error(`Missing security control: ${control}`);
    }
    for (const control of ['profile privacy', 'contact privacy', 'discovery privacy', 'presence privacy', 'data classification', 'retention', 'deletion', 'export sanitization', 'privacy-by-default']) {
      if (!contract.privacyAcceptance.controls.includes(control)) throw new Error(`Missing privacy control: ${control}`);
    }
    for (const control of ['caching', 'offline behavior', 'retry behavior', 'pagination', 'query safety', 'database constraints', 'Redis behavior', 'queue behavior', 'realtime behavior', 'API behavior']) {
      if (!contract.performanceAcceptance.controls.includes(control)) throw new Error(`Missing performance control: ${control}`);
    }
    for (const control of ['liveness', 'readiness', 'dependency health', 'API availability', 'database connectivity', 'Redis connectivity', 'degraded state', 'unavailable state']) {
      if (!contract.availabilityAcceptance.controls.includes(control)) throw new Error(`Missing availability control: ${control}`);
    }

    const rateFinding = contract.findings?.rateLimitDiscrepancy;
    if (!rateFinding || rateFinding.documentedValue !== '5 authentication attempts per minute' || rateFinding.implementationValue !== 'authEndpointLimiter is configured for 10 attempts per minute' || rateFinding.acceptanceImpact !== 'BLOCKED_PENDING_RECONCILIATION' || !rateFinding.ownerRequirement || !rateFinding.evidenceRequired?.length) throw new Error('Rate-limit discrepancy finding is incomplete');
    const healthFinding = contract.findings?.healthEvidencePathDiscrepancy;
    if (!healthFinding || !healthFinding.declarativeSource || !healthFinding.dependencyCheckSource || !healthFinding.authoritativeEvidencePath || healthFinding.acceptanceImpact !== 'EVIDENCE_REQUIRED' || !healthFinding.evidenceRequired?.length) throw new Error('Health evidence-path finding is incomplete');

    for (const severity of ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']) {
      if (!contract.severityModel?.[severity]) throw new Error(`Missing severity: ${severity}`);
    }
    if (!contract.severityModel.CRITICAL.blocksAcceptance || !contract.severityModel.HIGH.blocksAcceptance) throw new Error('Blocking severity model is incomplete');
    for (const blocker of ['authentication failure', 'authorization bypass', 'IDOR', 'exposed secrets', 'privacy leakage', 'unsafe data export', 'retention/deletion failure', 'critical API availability failure', 'critical realtime availability failure', 'database dependency failure', 'Redis dependency failure', 'unsafe query/pagination behavior', 'critical performance regression', 'missing required observability evidence', 'failed recovery/rollback evidence']) {
      if (!contract.releaseBlockers.includes(blocker)) throw new Error(`Missing release blocker: ${blocker}`);
    }
    for (const role of ['engineering', 'QA', 'security', 'privacy/data governance', 'operations/release']) {
      if (!contract.signOff.requiredRoles.includes(role)) throw new Error(`Missing sign-off role: ${role}`);
    }
    if (!contract.signOff.unsignedRequiredRolesPreventAcceptancePassed || contract.currentState !== 'ACCEPTANCE_BLOCKED_PENDING_EVIDENCE' || contract.productionReadiness.productionAcceptancePassed) throw new Error('Truthful acceptance state is incomplete');

    for (const phrase of ['Step 69', 'objective', 'dependencies', 'security acceptance', 'authentication acceptance', 'authorization/RBAC acceptance', 'session/device/token security', 'abuse prevention and rate limiting', 'privacy acceptance', 'privacy-by-default', 'data lifecycle', 'retention/deletion/export controls', 'auditability', 'performance acceptance', 'API performance', 'realtime performance', 'database performance', 'Redis performance', 'pagination/query safety', 'availability and health', 'degraded-state handling', 'observability evidence', 'production environment readiness', 'release blockers', 'severity classification', 'remediation requirements', 'evidence model', 'sign-off requirements', 'production acceptance has not been established', 'target to be defined', 'target to be approved', 'measurement required', 'evidence required']) {
      if (!docs.toLowerCase().includes(phrase.toLowerCase())) throw new Error(`Missing documentation concept: ${phrase}`);
    }
    if (!docs.includes('5 authentication attempts per minute') || !docs.includes('10 attempts per minute') || !docs.includes('rate-limit discrepancy')) throw new Error('Rate-limit discrepancy is not documented');
    if (!docs.includes('health.controller.ts') || !docs.includes('api.controller.ts') || !docs.includes('authoritative production health evidence path')) throw new Error('Health evidence-path discrepancy is not documented');
    for (const prohibited of ['fabricated security evidence', 'fabricated privacy evidence', 'fabricated performance results', 'fabricated production telemetry', 'fabricated penetration-test results', 'fabricated load-test results', 'fabricated compliance certification', 'fabricated production acceptance', 'production database modification', 'production credential modification', 'unauthorized deployment', 'store publication', 'treating local tests as production evidence']) {
      if (!contract.prohibitedActions.includes(prohibited) || !docs.toLowerCase().includes(prohibited.toLowerCase())) throw new Error(`Missing prohibited action: ${prohibited}`);
    }
    for (const affirmativeClaim of [
      /(?:^|[.!?]\s+)(?:the\s+)?production acceptance passed(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?penetration test completed(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?load test completed(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?privacy audit completed(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?security audit completed(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?production performance targets achieved(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?production uptime achieved(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?compliance certification achieved(?:[.!?]|$)/i,
    ]) {
      if (affirmativeClaim.test(docs)) throw new Error('Unsupported affirmative claim detected');
    }

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep69SecurityPrivacyPerformanceAcceptance();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
