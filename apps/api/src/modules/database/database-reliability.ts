import { observabilityLogger } from '../../observability.ts';

export type DatabasePoolMode = 'read' | 'consistency-sensitive' | 'write' | 'transaction';
export type BackupType = 'FULL' | 'INCREMENTAL' | 'WAL';
export type BackupIntegrityState = 'VERIFIED' | 'UNVERIFIED' | 'INVALID';
export type DisasterRecoveryState = 'READY' | 'DEGRADED' | 'NOT_READY' | 'VERIFYING' | 'FAILED';
export type DatabaseFailureCategory = 'unavailable' | 'timeout' | 'pool_exhausted' | 'query_timeout' | 'backup_failed' | 'backup_invalid' | 'restore_plan_invalid' | 'pitr_not_ready' | 'recovery_target_invalid';

export interface DatabasePoolConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  min: number;
  max: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  statementTimeoutMs: number;
  applicationName: string;
  ssl?: false | { rejectUnauthorized: boolean };
}

export interface BackupPolicy {
  id: string;
  database: string;
  type: BackupType;
  retentionDays: number;
  enabled: boolean;
  createdAt: string;
  accessMode: 'primary-only' | 'primary-and-wal';
}

export interface BackupMetadata {
  id: string;
  database: string;
  type: BackupType;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startedAt: string;
  completedAt: string | null;
  checksum: string | null;
  sizeBytes: number | null;
  retentionDays: number;
  integrity: BackupIntegrityState;
  recoveryMetadata: {
    pitrReady: boolean;
    recoveryTarget: string | null;
  };
  failure: string | null;
}

export interface RecoveryObjectiveConfig {
  rpoSeconds: number;
  rtoSeconds: number;
}

export interface RestorePlan {
  sourceBackupId: string;
  targetDatabase: string;
  integrityState: BackupIntegrityState;
  mode: 'recover' | 'restore';
  recoveryTarget: string | null;
  prerequisites: string[];
  valid: boolean;
  errors: string[];
}

export function normalizePoolConfig(input: Partial<DatabasePoolConfig> & { host?: string; port?: number; database?: string; user?: string; password?: string; min?: number; max?: number; }): DatabasePoolConfig {
  const host = (input.host || 'localhost').trim() || 'localhost';
  const port = Number.isFinite(input.port) ? Number(input.port) : 5432;
  const database = (input.database || 'arewalink_v2_db').trim() || 'arewalink_v2_db';
  const user = (input.user || 'arewalink_app').trim() || 'arewalink_app';
  const password = input.password || '';
  const min = clampInt(input.min ?? 2, 0, 100);
  const max = clampInt(input.max ?? 20, 1, 100);
  const normalizedMin = Math.min(min, max);

  if (!database || !user) {
    throw new Error('Database pool configuration requires a database and user');
  }

  return {
    host,
    port: clampInt(port, 1, 65535),
    database,
    user,
    password,
    min: normalizedMin,
    max,
    idleTimeoutMs: clampInt((input as any).idleTimeoutMs ?? 30000, 1000, 300000),
    connectionTimeoutMs: clampInt((input as any).connectionTimeoutMs ?? 5000, 1000, 60000),
    statementTimeoutMs: clampInt((input as any).statementTimeoutMs ?? 30000, 1000, 180000),
    applicationName: (input as any).applicationName || 'arewalink-api',
    ssl: typeof (input as any).ssl === 'object' ? (input as any).ssl : false,
  };
}

export function createReadWriteTopology(config: Partial<DatabasePoolConfig> & { host?: string; port?: number; database?: string; user?: string; password?: string; }, readReplica?: Partial<DatabasePoolConfig> | null) {
  const primary = normalizePoolConfig(config);
  const replica = readReplica ? normalizePoolConfig(readReplica) : null;

  return {
    primary,
    readReplica: replica,
    routeReadRequest(mode: DatabasePoolMode = 'read') {
      if (mode === 'consistency-sensitive' || !replica) return 'primary';
      return 'read-replica';
    },
    routeWriteRequest() {
      return 'primary';
    },
    routeTransaction() {
      return 'primary';
    },
  };
}

export function createDatabaseTopology(opts: { primary: Partial<DatabasePoolConfig>; readReplica?: Partial<DatabasePoolConfig> | null }) {
  return createReadWriteTopology(opts.primary, opts.readReplica ?? null);
}

export function createBackupPolicy(input: { id: string; database: string; type?: BackupType; retentionDays?: number; enabled?: boolean; createdAt?: string; }): BackupPolicy {
  const type = input.type || 'FULL';
  const retentionDays = clampInt(input.retentionDays ?? 14, 1, 3650);
  const timestamp = input.createdAt || new Date().toISOString();

  return {
    id: input.id.trim(),
    database: (input.database || 'arewalink_v2_db').trim(),
    type,
    retentionDays,
    enabled: input.enabled ?? true,
    createdAt: timestamp,
    accessMode: type === 'WAL' ? 'primary-and-wal' : 'primary-only',
  };
}

export function validateBackupMetadata(backup: Partial<BackupMetadata>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!backup.id || !String(backup.id).trim()) errors.push('backup.id is required');
  if (!backup.database || !String(backup.database).trim()) errors.push('backup.database is required');
  if (!backup.type || !['FULL', 'INCREMENTAL', 'WAL'].includes(backup.type)) errors.push('backup.type must be FULL, INCREMENTAL, or WAL');
  if (typeof backup.retentionDays === 'number' && (backup.retentionDays < 1 || backup.retentionDays > 3650)) errors.push('retentionDays is out of range');
  if (backup.sizeBytes !== null && backup.sizeBytes !== undefined && backup.sizeBytes <= 0) errors.push('sizeBytes must be positive when provided');
  if (backup.integrity && !['VERIFIED', 'UNVERIFIED', 'INVALID'].includes(backup.integrity)) errors.push('integrity must be VERIFIED, UNVERIFIED, or INVALID');
  return { valid: errors.length === 0, errors };
}

export function verifyBackupIntegrity(backup: Partial<BackupMetadata>): { state: BackupIntegrityState; valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const metadata = validateBackupMetadata(backup);
  if (!metadata.valid) issues.push(...metadata.errors);

  if (backup.checksum !== null && backup.checksum !== undefined && String(backup.checksum).trim().length < 4) {
    issues.push('checksum is too short to be trustworthy');
  }

  if (backup.sizeBytes !== null && backup.sizeBytes !== undefined && Number(backup.sizeBytes) <= 0) {
    issues.push('sizeBytes must be positive');
  }

  if (backup.status === 'failed') {
    issues.push('backup execution failed');
  }

  const state: BackupIntegrityState = issues.length === 0 ? 'VERIFIED' : backup.checksum && String(backup.checksum).trim().length > 0 && backup.status === 'completed' ? 'UNVERIFIED' : 'INVALID';
  return { state, valid: state === 'VERIFIED', issues };
}

export function validateRecoveryObjectives(input: Partial<RecoveryObjectiveConfig>): { valid: boolean; errors: string[]; rpoSeconds: number; rtoSeconds: number } {
  const rpoSeconds = clampInt(input.rpoSeconds ?? 300, 1, 86400 * 30);
  const rtoSeconds = clampInt(input.rtoSeconds ?? 900, 1, 86400 * 30);
  const errors: string[] = [];
  if (!Number.isFinite(input.rpoSeconds) || input.rpoSeconds! <= 0) errors.push('rpoSeconds must be positive');
  if (!Number.isFinite(input.rtoSeconds) || input.rtoSeconds! <= 0) errors.push('rtoSeconds must be positive');
  return { valid: errors.length === 0, errors, rpoSeconds, rtoSeconds };
}

export function evaluatePitrReadiness(input: { walArchiveEnabled: boolean; recoveryTargetTimestamp?: string | null; latestBaseBackupAt?: string | null; latestValidWalAt?: string | null; }): { ready: boolean; state: DisasterRecoveryState; reason?: string } {
  const hasBaseBackup = !!input.latestBaseBackupAt;
  const hasWal = !!input.latestValidWalAt;
  const walReady = input.walArchiveEnabled && hasBaseBackup && hasWal;

  if (!walReady) {
    return { ready: false, state: 'NOT_READY', reason: 'PITR requires a valid base backup and WAL continuity' };
  }

  if (input.recoveryTargetTimestamp && new Date(input.recoveryTargetTimestamp).toString() === 'Invalid Date') {
    return { ready: false, state: 'FAILED', reason: 'Recovery target timestamp is invalid' };
  }

  return { ready: true, state: 'READY' };
}

export function validateRestorePlan(plan: { sourceBackupId?: string; targetDatabase?: string; integrityState?: BackupIntegrityState; mode?: 'recover' | 'restore'; recoveryTarget?: string | null; prerequisites?: string[] }): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!plan.sourceBackupId || !String(plan.sourceBackupId).trim()) errors.push('sourceBackupId is required');
  if (!plan.targetDatabase || !String(plan.targetDatabase).trim()) errors.push('targetDatabase is required');
  if (plan.integrityState === 'INVALID' || plan.integrityState === undefined) errors.push('restore requires a non-invalid backup integrity state');
  if (plan.mode && !['recover', 'restore'].includes(plan.mode)) errors.push('restore mode is invalid');
  if (plan.recoveryTarget && Number.isNaN(Date.parse(plan.recoveryTarget))) errors.push('recoveryTarget must be a valid ISO timestamp');
  if (plan.prerequisites && plan.prerequisites.length === 0) errors.push('restore prerequisites are required');

  return { valid: errors.length === 0, errors };
}

export function deriveDisasterRecoveryState(input: { primaryAvailable: boolean; latestBackupAt?: string | null; latestBackupIntegrity?: BackupIntegrityState; pitrReady: boolean; recoveryConfigValid: boolean; backupRetentionDays?: number; rpoSeconds?: number; rtoSeconds?: number; }): { state: DisasterRecoveryState; ready: boolean; evidence: string[] } {
  const evidence: string[] = [];

  if (!input.primaryAvailable) {
    if (!input.latestBackupAt || input.latestBackupIntegrity !== 'VERIFIED') {
      return { state: 'FAILED', ready: false, evidence: ['Primary unavailable and no verified backup was found.'] };
    }
    evidence.push('Primary is unavailable but a verified backup exists.');
  } else {
    evidence.push('Primary database remains available.');
  }

  if (input.latestBackupAt) evidence.push('Backup recency is known.');
  if (input.latestBackupIntegrity && input.latestBackupIntegrity !== 'VERIFIED') evidence.push(`Latest backup integrity is ${input.latestBackupIntegrity}.`);
  if (input.pitrReady) evidence.push('PITR readiness is confirmed.');
  if (!input.recoveryConfigValid) evidence.push('Recovery configuration is invalid.');
  if (typeof input.backupRetentionDays === 'number' && input.backupRetentionDays < 1) evidence.push('Backup retention is not configured.');

  const hasRecoveryConfig = input.recoveryConfigValid && typeof input.rpoSeconds === 'number' && typeof input.rtoSeconds === 'number';
  if (!hasRecoveryConfig) return { state: 'NOT_READY', ready: false, evidence };
  if (!input.primaryAvailable && !input.pitrReady) return { state: 'DEGRADED', ready: false, evidence };
  if (input.latestBackupIntegrity !== 'VERIFIED' || !input.pitrReady || !input.recoveryConfigValid) return { state: 'DEGRADED', ready: false, evidence };
  return { state: 'READY', ready: true, evidence };
}

export function classifyDatabaseFailure(input: { category?: string; code?: string; reason?: string; statusCode?: number }): { category: DatabaseFailureCategory; code: string; severity: 'warning' | 'error'; message: string } {
  const category = (input.category || 'unavailable').toLowerCase();
  const codeMap: Record<string, { code: string; message: string; severity: 'warning' | 'error' }> = {
    unavailable: { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable.', severity: 'error' },
    timeout: { code: 'CONNECTION_TIMEOUT', message: 'Database connection timed out.', severity: 'error' },
    pool_exhausted: { code: 'POOL_EXHAUSTED', message: 'Database pool has reached capacity.', severity: 'warning' },
    query_timeout: { code: 'QUERY_TIMEOUT', message: 'Database query exceeded its timeout.', severity: 'error' },
    backup_failed: { code: 'BACKUP_FAILED', message: 'Backup execution failed.', severity: 'error' },
    backup_invalid: { code: 'BACKUP_INVALID', message: 'Backup integrity check failed.', severity: 'error' },
    restore_plan_invalid: { code: 'RESTORE_PLAN_INVALID', message: 'Restore plan validation failed.', severity: 'error' },
    pitr_not_ready: { code: 'PITR_NOT_READY', message: 'PITR readiness is incomplete.', severity: 'warning' },
    recovery_target_invalid: { code: 'RECOVERY_TARGET_INVALID', message: 'Recovery target timestamp is invalid.', severity: 'error' },
  };

  const match = codeMap[category] || codeMap.unavailable;
  return {
    category: category as DatabaseFailureCategory,
    code: input.code || match.code,
    severity: match.severity,
    message: (input.reason || match.message).replace(/\s+/g, ' ').slice(0, 200),
  };
}

export function redactSensitiveData(value: string): string {
  const sensitiveKeys = new Set([
    'password', 'passwd', 'pwd', 'secret', 'token', 'authorization', 'apikey', 'api_key',
    'connectionstring', 'connectionstring', 'connection_string', 'db_password', 'otp',
    'wallet_secret', 'walletsecret', 'paymentcredential', 'paymentcredentials', 'backupPath',
    'backup_path', 'backupfile', 'backup_file', 'databaseurl', 'database_url'
  ]);

  const isSensitiveString = (input: string): boolean => {
    const lower = input.toLowerCase();
    return lower.includes('postgres://') || lower.includes('postgresql://') || lower.includes('password=') || lower.includes('secret') || lower.includes('pass@') || lower.includes('/tmp/') || lower.includes('token=') || lower.includes('authorization=') || lower.includes('api_key=') || lower.includes('otp=');
  };

  const sanitizeValue = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.map(sanitizeValue);
    if (entry && typeof entry === 'object') {
      return Object.fromEntries(Object.entries(entry as Record<string, unknown>).map(([key, child]) => {
        const lowerKey = key.toLowerCase();
        if (sensitiveKeys.has(lowerKey)) return [key, '[REDACTED]'];
        if (typeof child === 'string' && isSensitiveString(child)) return [key, '[REDACTED]'];
        return [key, sanitizeValue(child)];
      }));
    }
    if (typeof entry === 'string' && isSensitiveString(entry)) return '[REDACTED]';
    return entry;
  };

  try {
    const parsed = JSON.parse(value);
    return JSON.stringify(sanitizeValue(parsed));
  } catch {
    let output = value;
    output = output
      .replace(/("(?:password|passwd|pwd|secret|token|authorization|api[_-]?key|connectionString|connectionstring|db_password|otp|wallet_secret|walletSecret|paymentcredential|paymentCredentials|backupPath|backup_path|backupFile|backup_file|databaseUrl|database_url)"\s*:\s*")([^"]*)(")/gi, '$1[REDACTED]$3')
      .replace(/('(?:password|passwd|pwd|secret|token|authorization|api[_-]?key|connectionString|connectionstring|db_password|otp|wallet_secret|walletSecret|paymentcredential|paymentCredentials|backupPath|backup_path|backupFile|backup_file|databaseUrl|database_url)'\s*:\s*')([^']*)(')/gi, '$1[REDACTED]$3')
      .replace(/(postgres(?:ql)?:\/\/)[^\s"']+/gi, '[REDACTED_CONNECTION_STRING]')
      .replace(/(pass@[^\s"']+)/gi, '[REDACTED_CREDENTIAL]')
      .replace(/(\/tmp\/[^\s"']+)/gi, '[REDACTED_PATH]');
    return output;
  }
}

export function recordDatabaseReliabilityEvent(operation: string, outcome: 'success' | 'failure', details: Record<string, unknown> = {}): void {
  observabilityLogger.log({
    severity: outcome === 'success' ? 'INFO' : 'WARN',
    operation: `database.${operation}`,
    outcome,
    ...(details.statusCode ? { statusCode: Number(details.statusCode) } : {}),
    ...(details.errorCategory ? { errorCategory: details.errorCategory as any } : {}),
    ...(details.requestId ? { requestId: String(details.requestId) } : {}),
  });
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(Math.round(value), min), max);
}
