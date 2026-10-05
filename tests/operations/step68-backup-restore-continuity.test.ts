import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function testStep68BackupRestoreContinuity(): { name: string; passed: boolean; error?: string } {
  const name = 'Step 68: Backup Restore Drills, Business Continuity & Recovery Verification';

  try {
    const contract = JSON.parse(readFileSync(new URL('../../infrastructure/backup-restore-continuity-contract.json', import.meta.url), 'utf8')) as Record<string, any>;
    const docs = readFileSync(new URL('../../docs/BACKUP_RESTORE_BUSINESS_CONTINUITY.md', import.meta.url), 'utf8');

    for (const section of ['step', 'title', 'objective', 'dependencies', 'canonicalRuntime', 'backupScope', 'backupProtection', 'restoreWorkflow', 'restoreVerification', 'databaseRecovery', 'redisRecoveryBoundary', 'applicationRecovery', 'migrationCompatibility', 'businessContinuityScenarios', 'drillPhases', 'validationCheckpoints', 'evidenceRequirements', 'rpoRtoPolicy', 'incidentIntegration', 'escalation', 'rollbackFallback', 'signOff', 'prohibitedActions', 'currentVerificationState']) {
      if (!(section in contract)) throw new Error(`Missing Step 68 contract section: ${section}`);
    }

    if (contract.step !== 68 || contract.title !== 'Backup Restore Drills, Business Continuity & Recovery Verification') throw new Error('Step 68 identity mismatch');
    if (contract.canonicalRuntime?.frontendPort !== 3000 || contract.canonicalRuntime?.apiPort !== 4000 || contract.canonicalRuntime?.apiBase !== '/api/v1' || contract.canonicalRuntime?.healthEndpoint !== '/api/v1/health' || contract.canonicalRuntime?.database !== 'arewalink_v2_db' || contract.canonicalRuntime?.redis !== 'Redis 7') throw new Error('Canonical runtime contract changed');

    for (const dependency of ['Step 57:', 'Step 64:', 'Step 65:', 'Step 67:']) {
      if (!contract.dependencies.some((item: string) => item.startsWith(dependency))) throw new Error(`Missing dependency: ${dependency}`);
    }
    for (const environment of ['development/local', 'staging', 'production']) {
      if (!contract.environments.includes(environment)) throw new Error(`Missing environment: ${environment}`);
    }
    for (const requirement of ['access control', 'integrity metadata', 'retention controls', 'environment separation']) {
      if (!contract.backupProtection.requirements.includes(requirement)) throw new Error(`Missing backup protection requirement: ${requirement}`);
    }
    for (const phase of ['preparation', 'backupSelectionAndIntegrity', 'isolatedRestore', 'serviceRecovery', 'validation', 'decisionAndSignOff', 'closure']) {
      if (!contract.drillPhases?.[phase]) throw new Error(`Missing drill phase: ${phase}`);
    }
    for (const checkpoint of ['backup identity and integrity', 'environment isolation', 'database schema compatibility', 'migration compatibility', 'health endpoint', 'liveness', 'readiness', 'dependency health', 'API availability', 'database connectivity', 'Redis connectivity', 'data integrity', 'rollback and fallback']) {
      if (!contract.validationCheckpoints.includes(checkpoint)) throw new Error(`Missing validation checkpoint: ${checkpoint}`);
    }
    for (const scenario of ['PostgreSQL unavailability or corruption', 'Redis unavailability affecting critical workflows', 'application startup failure after a release', 'migration compatibility failure or schema drift', 'API health failure or dependency degradation', 'frontend unavailability with API still available', 'payment or reconciliation disruption', 'security or privacy incident requiring containment']) {
      if (!contract.businessContinuityScenarios.includes(scenario)) throw new Error(`Missing continuity scenario: ${scenario}`);
    }
    for (const evidence of ['environment', 'release artifact identity', 'backup identity', 'timestamp', 'result', 'validation output', 'decision', 'sign-off record']) {
      if (!contract.evidenceRequirements.includes(evidence)) throw new Error(`Missing evidence requirement: ${evidence}`);
    }
    if (contract.rpoRtoPolicy.rpoTarget !== 'less than or equal to 15 minutes' || contract.rpoRtoPolicy.rtoTarget !== 'less than or equal to 60 minutes' || contract.rpoRtoPolicy.rpoAchievementClaimed !== false || contract.rpoRtoPolicy.rtoAchievementClaimed !== true || contract.rpoRtoPolicy.achievementClaimed !== false) throw new Error('RPO/RTO policy does not match the approved targets or evidence state');
    const recoveryPointEvidence = contract.recoveryPointEvidence;
    if (!recoveryPointEvidence || recoveryPointEvidence.contractVersion !== 'rpo-02.v1') {
      throw new Error('Missing RPO-02 recovery-point evidence contract');
    }
    if (recoveryPointEvidence.authoritativeDatabase !== 'arewalink_v2_db') {
      throw new Error('RPO-02 authoritative database mismatch');
    }
    if (recoveryPointEvidence.approvedRpoSeconds !== 900) {
      throw new Error('RPO-02 approved RPO must be 900 seconds');
    }

    for (const recoveryPointType of ['FULL', 'INCREMENTAL', 'WAL_PITR']) {
      if (!recoveryPointEvidence.recoveryPointTypes.includes(recoveryPointType)) {
        throw new Error(`Missing RPO-02 recovery point type: ${recoveryPointType}`);
      }
    }

    for (const evidence of [
      'source database identity',
      'recovery point type',
      'recovery point timestamp',
      'evidence captured timestamp',
      'backup or WAL reference',
      'completion status',
      'integrity verification',
      'retention validity',
      'operational usability',
      'evidence source',
    ]) {
      if (!recoveryPointEvidence.requiredEvidence.includes(evidence)) {
        throw new Error(`Missing RPO-02 evidence requirement: ${evidence}`);
      }
    }

    if (
      recoveryPointEvidence.timestampRules.futureRecoveryPointProhibited !== true ||
      recoveryPointEvidence.timestampRules.missingTimestampBlocksCompliance !== true
    ) {
      throw new Error('RPO-02 timestamp safety rules are incomplete');
    }

    if (
      recoveryPointEvidence.integrityRules.requiredState !== 'VERIFIED' ||
      recoveryPointEvidence.integrityRules.checksumOrEquivalentRequired !== true ||
      recoveryPointEvidence.integrityRules.failedOrInvalidEvidenceBlocksCompliance !== true
    ) {
      throw new Error('RPO-02 integrity rules are incomplete');
    }

    if (
      recoveryPointEvidence.freshnessCalculation.formula !== 'evidenceCapturedAt - recoveryPointTimestamp' ||
      recoveryPointEvidence.freshnessCalculation.compliantWhenSeconds !== 'less than or equal to 900' ||
      recoveryPointEvidence.freshnessCalculation.breachWhenSeconds !== 'greater than 900' ||
      recoveryPointEvidence.freshnessCalculation.negativeAge !== 'INVALID' ||
      recoveryPointEvidence.freshnessCalculation.unknownAge !== 'NOT_DEMONSTRATED'
    ) {
      throw new Error('RPO-02 freshness calculation rules are incomplete');
    }

    if (
      recoveryPointEvidence.continuityRequirements.operationalMechanismRequired !== true ||
      recoveryPointEvidence.continuityRequirements.providerNeutral !== true ||
      !String(recoveryPointEvidence.continuityRequirements.baseBackup).includes('does not by itself prove a 15-minute RPO') ||
      !String(recoveryPointEvidence.continuityRequirements.walPitr).includes('Continuous WAL/PITR evidence is required')
    ) {
      throw new Error('RPO-02 continuity requirements are incomplete');
    }

    for (const decisionState of ['COMPLIANT', 'BREACH', 'NOT_DEMONSTRATED', 'INVALID']) {
      if (!recoveryPointEvidence.decisionStates?.[decisionState]) {
        throw new Error(`Missing RPO-02 decision state: ${decisionState}`);
      }
    }

    if (
      recoveryPointEvidence.currentEvidenceState.evidenceAvailable !== false ||
      recoveryPointEvidence.currentEvidenceState.rpoComplianceState !== 'NOT_DEMONSTRATED' ||
      recoveryPointEvidence.currentEvidenceState.rpoAchievementClaimed !== false
    ) {
      throw new Error('RPO-02 current evidence state falsely claims RPO compliance');
    }

    for (const handlingRule of [
      'record the measured recovery-point age',
      'record the affected recovery mechanism',
      'raise an operational recovery-objective alert or incident according to Step 65',
      'preserve timestamped evidence',
      'do not mark the RPO compliant until a valid recovery point is demonstrated',
    ]) {
      if (!recoveryPointEvidence.breachHandling.includes(handlingRule)) {
        throw new Error(`Missing RPO-02 breach handling rule: ${handlingRule}`);
      }
    }

    if (!String(recoveryPointEvidence.evidenceSeparation).includes('Policy defines the target')) {
      throw new Error('RPO-02 evidence separation rule is missing');
    }
    for (const lifecycleStep of ['detection', 'triage', 'escalation', 'containment', 'rollback', 'recovery', 'verification', 'closure', 'post-incident review']) {
      if (!contract.incidentIntegration.lifecycle.includes(lifecycleStep)) throw new Error(`Missing incident integration step: ${lifecycleStep}`);
    }
    for (const role of ['engineering verification', 'QA verification', 'security verification', 'operations/release verification']) {
      if (!contract.signOff.roles.includes(role)) throw new Error(`Missing sign-off role: ${role}`);
    }
    if (contract.currentVerificationState !== 'CONTRACT_DEFINED' || contract.restoreWorkflow.actualExecutionClaimed || contract.restoreVerification.resultClaimed || contract.databaseRecovery.productionRestoreExecuted || contract.redisRecoveryBoundary.recoveryResultClaimed || contract.applicationRecovery.executionClaimed) throw new Error('Contract falsely claims completed recovery');

    for (const phrase of ['Step 68', 'backup protection', 'backup integrity', 'restore preparation', 'database recovery', 'Redis recovery boundaries', 'application recovery', 'migration compatibility', 'business continuity', 'recovery validation', 'incident escalation', 'recovery evidence', 'operational sign-off', 'recovery policy', 'recovery procedure', 'recovery evidence', 'actual recovery execution', 'RPO', 'RTO', 'less than or equal to 15 minutes', 'less than or equal to 60 minutes', 'current RPO state: not demonstrated', 'current RTO state: demonstrated', 'RPO remains outstanding', 'WAL/PITR', 'RPO measurement: required', 'RTO measurement: required', 'RPO evidence: required', 'RTO evidence: required', 'do not by themselves constitute proof of production RPO compliance']) {
      if (!docs.toLowerCase().includes(phrase.toLowerCase())) throw new Error(`Missing documentation concept: ${phrase}`);
    }
    for (const phrase of ['3000', '4000', '/api/v1', '/api/v1/health', 'arewalink_v2_db', 'Redis 7', 'development/local', 'staging', 'production']) {
      if (!docs.includes(phrase)) throw new Error(`Missing canonical documentation value: ${phrase}`);
    }
    for (const unsupportedClaim of [
      /(?:^|[.!?]\s+)(?:a\s+)?(?:production\s+)?recovery drill occurred(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?recovery completed(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:the\s+)?backup restored(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)(?:production\s+)?recovered(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)RPO achieved(?:[.!?]|$)/i,
      /(?:^|[.!?]\s+)RTO achieved(?:[.!?]|$)/i,
    ]) {
      if (unsupportedClaim.test(docs)) throw new Error('Documentation contains an unsupported completed recovery claim');
    }
    if (contract.prohibitedActions.some((item: string) => !docs.toLowerCase().includes(item.toLowerCase().replace('claiming a recovery drill occurred', 'claim that a recovery drill has occurred')))) throw new Error('Prohibited recovery action is not documented');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = testStep68BackupRestoreContinuity();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
