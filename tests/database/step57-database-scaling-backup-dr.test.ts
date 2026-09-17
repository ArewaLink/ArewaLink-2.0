import { pathToFileURL } from 'node:url';
import {
  classifyDatabaseFailure,
  createBackupPolicy,
  createDatabaseTopology,
  createReadWriteTopology,
  deriveDisasterRecoveryState,
  evaluatePitrReadiness,
  normalizePoolConfig,
  redactSensitiveData,
  validateBackupMetadata,
  validateRecoveryObjectives,
  validateRestorePlan,
  verifyBackupIntegrity,
} from '../../apps/api/src/modules/database/database-reliability.ts';

export async function testStep57DatabaseScalingBackupDr(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 57: Database Scaling, Backups & Disaster Recovery';

  try {
    const normalized = normalizePoolConfig({ host: 'localhost', port: 5432, database: 'arewalink_v2_db', user: 'arewalink_app', password: 'secret', min: 2, max: 20 });
    if (normalized.min !== 2 || normalized.max !== 20 || normalized.database !== 'arewalink_v2_db') throw new Error('Pool configuration normalization failed');
    if (!validateRecoveryObjectives({ rpoSeconds: 300, rtoSeconds: 900 }).valid) throw new Error('RPO/RTO validation failed');
    if (validateRecoveryObjectives({ rpoSeconds: 0, rtoSeconds: 0 }).valid) throw new Error('RPO/RTO invalid values accepted');

    const topology = createReadWriteTopology({ host: 'localhost', port: 5432, database: 'arewalink_v2_db', user: 'arewalink_app', password: 'secret', min: 2, max: 20 });
    if (topology.primary.database !== 'arewalink_v2_db') throw new Error('Primary topology validation failed');
    if (topology.readReplica !== null && topology.readReplica.database !== 'arewalink_v2_db') throw new Error('Replica topology validation failed');

    const replicaRoute = createDatabaseTopology({ primary: { host: 'localhost', port: 5432, database: 'arewalink_v2_db', user: 'arewalink_app', password: 'secret' }, readReplica: { host: 'localhost', port: 5433, database: 'arewalink_v2_db_replica', user: 'arewalink_app', password: 'secret' } });
    if (replicaRoute.routeReadRequest('read') !== 'read-replica') throw new Error('Replica routing failed');
    if (replicaRoute.routeWriteRequest() !== 'primary') throw new Error('Write routing must stay on primary');
    if (replicaRoute.routeTransaction() !== 'primary') throw new Error('Transactions must remain primary-bound');

    const backupPolicy = createBackupPolicy({ id: 'full-001', database: 'arewalink_v2_db', type: 'FULL', retentionDays: 14, enabled: true });
    if (!backupPolicy.enabled || backupPolicy.type !== 'FULL') throw new Error('Backup policy format failed');

    const backup = { id: 'backup-001', database: 'arewalink_v2_db', type: 'FULL' as const, status: 'pending' as const, startedAt: '2026-01-01T00:00:00.000Z', completedAt: null, checksum: 'abc123', sizeBytes: 1024, retentionDays: 14, integrity: 'UNVERIFIED' as const, recoveryMetadata: { pitrReady: false, recoveryTarget: null }, failure: null };
    if (!validateBackupMetadata(backup).valid) throw new Error('Backup metadata validation failed');
    if (verifyBackupIntegrity({ ...backup, checksum: '   ', integrity: 'UNVERIFIED' }).state !== 'INVALID') throw new Error('Backup integrity validation failed');

    const pitr = evaluatePitrReadiness({ walArchiveEnabled: true, recoveryTargetTimestamp: '2026-01-02T00:00:00.000Z', latestBaseBackupAt: '2026-01-01T00:00:00.000Z', latestValidWalAt: '2026-01-02T00:00:00.000Z' });
    if (!pitr.ready || pitr.state !== 'READY') throw new Error('PITR readiness validation failed');

    const restorePlan = validateRestorePlan({
      sourceBackupId: 'backup-001',
      targetDatabase: 'arewalink_v2_db',
      integrityState: 'VERIFIED',
      mode: 'recover',
      recoveryTarget: '2026-01-02T00:00:00.000Z',
      prerequisites: ['backup-present', 'metadata-valid'],
    });
    if (!restorePlan.valid) throw new Error('Restore plan validation failed');

    const dr = deriveDisasterRecoveryState({
      primaryAvailable: true,
      latestBackupAt: '2026-01-01T00:00:00.000Z',
      latestBackupIntegrity: 'VERIFIED',
      pitrReady: true,
      recoveryConfigValid: true,
      backupRetentionDays: 14,
      rpoSeconds: 300,
      rtoSeconds: 900,
    });
    if (dr.state !== 'READY') throw new Error('Disaster recovery state derivation failed');

    if (classifyDatabaseFailure({ category: 'timeout' }).code !== 'CONNECTION_TIMEOUT') throw new Error('Failure classification failed');
    const redacted = redactSensitiveData(JSON.stringify({ password: 'secret', connectionString: 'postgres://user:pass@localhost/db', backupPath: '/tmp/db.bak' }));
    if (redacted.includes('secret') || redacted.includes('pass@') || redacted.includes('/tmp/db.bak')) throw new Error('Sensitive data redaction failed');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testStep57DatabaseScalingBackupDr();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error || 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
