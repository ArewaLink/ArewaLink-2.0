export type AbuseScope = 'ip' | 'account' | 'device' | 'session' | 'resource';
export type AbuseDecision = 'allowed' | 'rate_limited' | 'penalized';

export interface RateLimitPolicy {
  id: string;
  maxRequests: number;
  windowMs: number;
  penaltyThreshold?: number;
  penaltyMs?: number;
  readonly scope: readonly AbuseScope[];
}

export interface RateLimitSubject {
  accountId?: string;
  deviceId?: string;
  sessionId?: string;
  ip?: string;
  resourceId?: string;
}

export interface RateLimitDecision {
  allowed: boolean;
  decision: AbuseDecision;
  policyId: string;
  remaining: number;
  retryAfterMs: number;
  penaltyUntil?: string;
}

export interface AbuseEvent {
  id: string;
  policyId: string;
  decision: AbuseDecision;
  accountId?: string;
  deviceId?: string;
  sessionId?: string;
  ip?: string;
  resourceId?: string;
  occurredAt: string;
  expiresAt?: string;
}