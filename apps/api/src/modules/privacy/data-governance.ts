export type DataClassification = 'PUBLIC' | 'INTERNAL' | 'PERSONAL' | 'SENSITIVE';
export type RetentionKind = 'APPLICATION' | 'OPERATIONAL' | 'SECURITY' | 'FINANCIAL' | 'LEGAL_POLICY';
export type LifecycleState = 'ACTIVE' | 'RETAINED' | 'PENDING_DELETION' | 'ANONYMIZED' | 'DELETED';

export interface DataGovernanceDescriptor {
  category: string;
  classification: DataClassification;
  purpose: string;
  retention: { kind: RetentionKind; policyKey: string; configuredDays?: number };
  exportEligible: boolean;
  deletion: 'DELETE' | 'ANONYMIZE' | 'RETAIN';
}

export const DATA_GOVERNANCE_CATALOG: readonly DataGovernanceDescriptor[] = [
  { category: 'public_profile', classification: 'PUBLIC', purpose: 'Public profile discovery', retention: { kind: 'APPLICATION', policyKey: 'account_lifecycle' }, exportEligible: true, deletion: 'ANONYMIZE' },
  { category: 'account_profile', classification: 'PERSONAL', purpose: 'Account operation and user settings', retention: { kind: 'APPLICATION', policyKey: 'account_lifecycle' }, exportEligible: true, deletion: 'DELETE' },
  { category: 'authentication_session', classification: 'SENSITIVE', purpose: 'Authentication and session security', retention: { kind: 'SECURITY', policyKey: 'session_security' }, exportEligible: false, deletion: 'DELETE' },
  { category: 'otp_challenge', classification: 'SENSITIVE', purpose: 'Bounded account verification', retention: { kind: 'SECURITY', policyKey: 'otp_expiry' }, exportEligible: false, deletion: 'DELETE' },
  { category: 'private_communications', classification: 'SENSITIVE', purpose: 'Private messaging', retention: { kind: 'APPLICATION', policyKey: 'conversation_policy' }, exportEligible: true, deletion: 'DELETE' },
  { category: 'media_attachment', classification: 'PERSONAL', purpose: 'User media storage and delivery', retention: { kind: 'APPLICATION', policyKey: 'media_lifecycle' }, exportEligible: true, deletion: 'DELETE' },
  { category: 'analytics_telemetry', classification: 'INTERNAL', purpose: 'Product and reliability measurement', retention: { kind: 'OPERATIONAL', policyKey: 'analytics_operations' }, exportEligible: false, deletion: 'ANONYMIZE' },
  { category: 'security_event', classification: 'SENSITIVE', purpose: 'Security monitoring and incident response', retention: { kind: 'SECURITY', policyKey: 'security_events' }, exportEligible: false, deletion: 'RETAIN' },
  { category: 'fraud_event', classification: 'SENSITIVE', purpose: 'Fraud prevention and review', retention: { kind: 'SECURITY', policyKey: 'fraud_prevention' }, exportEligible: false, deletion: 'RETAIN' },
  { category: 'financial_record', classification: 'SENSITIVE', purpose: 'Payment, reconciliation, and audit integrity', retention: { kind: 'FINANCIAL', policyKey: 'financial_records' }, exportEligible: false, deletion: 'RETAIN' },
  { category: 'cache_or_queue', classification: 'INTERNAL', purpose: 'Bounded operational processing', retention: { kind: 'OPERATIONAL', policyKey: 'cache_queue_ttl' }, exportEligible: false, deletion: 'DELETE' },
];

const SECRET_KEY = /^(?:password|passwordHash|passwordSalt|token|accessToken|refreshToken|authorization|cookie|otp|code|codeHash|salt|secret|apiKey|privateKey|signature)$/i;
const SENSITIVE_TEXT = /(?:bearer\s+[a-z0-9._-]+|redis(?:ql)?:\/\/|postgres(?:ql)?:\/\/|password\s*[:=]|otp\s*[:=]|token\s*[:=])/i;

export function classifyData(category: string): DataClassification {
  return DATA_GOVERNANCE_CATALOG.find((item) => item.category === category)?.classification || 'INTERNAL';
}

export function getRetentionPolicy(category: string): DataGovernanceDescriptor['retention'] {
  return DATA_GOVERNANCE_CATALOG.find((item) => item.category === category)?.retention || { kind: 'OPERATIONAL', policyKey: 'unclassified_review' };
}

export function lifecycleFor(category: string, requestedDeletion = false): LifecycleState {
  const descriptor = DATA_GOVERNANCE_CATALOG.find((item) => item.category === category);
  if (!requestedDeletion) return descriptor?.deletion === 'RETAIN' ? 'RETAINED' : 'ACTIVE';
  if (!descriptor || descriptor.deletion === 'RETAIN') return 'RETAINED';
  return descriptor.deletion === 'ANONYMIZE' ? 'ANONYMIZED' : 'PENDING_DELETION';
}

export function sanitizeForExport<T>(value: T): T {
  const scrub = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.map(scrub);
    if (entry && typeof entry === 'object') {
      return Object.fromEntries(Object.entries(entry as Record<string, unknown>).flatMap(([key, child]) => {
        if (SECRET_KEY.test(key)) return [];
        if (/^(?:security|fraud|risk|internal|audit|financial|payment|deviceKey|session|challenge)/i.test(key)) return [];
        return [[key, scrub(child)]];
      }));
    }
    if (typeof entry === 'string' && SENSITIVE_TEXT.test(entry)) return '[REDACTED]';
    return entry;
  };
  return scrub(value) as T;
}

export function isRetentionDue(createdAt: string, retentionDays: number, now = new Date()): boolean {
  if (!Number.isFinite(retentionDays) || retentionDays < 0) throw new Error('INVALID_RETENTION_DAYS');
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) throw new Error('INVALID_CREATED_AT');
  return now.getTime() >= created + retentionDays * 24 * 60 * 60 * 1000;
}