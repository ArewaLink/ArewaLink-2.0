import { AbuseEvent, RateLimitDecision, RateLimitPolicy, RateLimitSubject } from '../../../../../packages/shared-types/src/index.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { RateLimiter } from '../auth/rate-limiter.ts';
import { AbuseRepository, InMemoryAbuseRepository } from './abuse.repository.ts';
import { PostgresAbuseRepository } from './postgres-abuse.repository.ts';

export const ABUSE_POLICIES: Record<string, RateLimitPolicy> = {
  auth: { id: 'auth', maxRequests: 10, windowMs: 60_000, penaltyThreshold: 3, penaltyMs: 60_000, scope: ['ip'] },
  recoveryStart: { id: 'recovery_start', maxRequests: 3, windowMs: 15 * 60_000, penaltyThreshold: 2, penaltyMs: 5 * 60_000, scope: ['ip', 'account'] },
  recoveryComplete: { id: 'recovery_complete', maxRequests: 5, windowMs: 15 * 60_000, penaltyThreshold: 3, penaltyMs: 5 * 60_000, scope: ['ip', 'resource'] },
  messageSend: { id: 'message_send', maxRequests: 30, windowMs: 60_000, penaltyThreshold: 3, penaltyMs: 60_000, scope: ['account'] },
  realtimeHeartbeat: { id: 'realtime_heartbeat', maxRequests: 12, windowMs: 60_000, penaltyThreshold: 3, penaltyMs: 30_000, scope: ['session'] },
};

export class AbuseControlService {
  private readonly limiters = new Map<string, RateLimiter>();
  private readonly penalties = new Map<string, number>();
  private readonly limitedCounts = new Map<string, number>();
  constructor(private repository: AbuseRepository = process.env.ABUSE_REPOSITORY === 'postgres' ? new PostgresAbuseRepository() : new InMemoryAbuseRepository()) {}

  public check(policy: RateLimitPolicy, subject: RateLimitSubject, now = Date.now()): RateLimitDecision {
    const key = this.key(policy, subject);
    const penaltyUntil = this.penalties.get(key) || 0;
    if (penaltyUntil > now) return this.record(policy, subject, { allowed: false, decision: 'penalized', policyId: policy.id, remaining: 0, retryAfterMs: penaltyUntil - now, penaltyUntil: new Date(penaltyUntil).toISOString() });
    if (penaltyUntil) this.penalties.delete(key);
    const limiter = this.limiters.get(key) || new RateLimiter(policy.maxRequests, policy.windowMs);
    this.limiters.set(key, limiter);
    const result = limiter.consume(key, now);
    if (result.allowed) return this.record(policy, subject, { allowed: true, decision: 'allowed', policyId: policy.id, remaining: result.remaining, retryAfterMs: result.retryAfterMs });
    const limitedKey = `${policy.id}:${key}`;
    const count = (this.limitedCounts.get(limitedKey) || 0) + 1;
    this.limitedCounts.set(limitedKey, count);
    if (policy.penaltyThreshold && count >= policy.penaltyThreshold) {
      const until = now + (policy.penaltyMs || policy.windowMs);
      this.penalties.set(key, until);
      return this.record(policy, subject, { allowed: false, decision: 'penalized', policyId: policy.id, remaining: 0, retryAfterMs: until - now, penaltyUntil: new Date(until).toISOString() });
    }
    return this.record(policy, subject, { allowed: false, decision: 'rate_limited', policyId: policy.id, remaining: 0, retryAfterMs: result.retryAfterMs });
  }

  public async listEvents(accountId?: string) { return this.repository.listEvents(accountId); }
  public reset(policy: RateLimitPolicy, subject: RateLimitSubject) { const key = this.key(policy, subject); this.limiters.get(key)?.reset(key); this.penalties.delete(key); this.limitedCounts.delete(`${policy.id}:${key}`); }
  private key(policy: RateLimitPolicy, subject: RateLimitSubject): string { return `${policy.id}|${policy.scope.map(scope => `${scope}:${subject[scope === 'account' ? 'accountId' : scope === 'device' ? 'deviceId' : scope === 'session' ? 'sessionId' : scope === 'resource' ? 'resourceId' : 'ip'] || 'anonymous'}`).join('|')}`; }
  private record(policy: RateLimitPolicy, subject: RateLimitSubject, decision: RateLimitDecision): RateLimitDecision { const event: AbuseEvent = { id: CryptoService.randomUUID(), policyId: policy.id, decision: decision.decision, accountId: subject.accountId, deviceId: subject.deviceId, sessionId: subject.sessionId, ip: subject.ip, resourceId: subject.resourceId, occurredAt: new Date().toISOString(), expiresAt: decision.penaltyUntil }; void this.repository.recordEvent(event); return decision; }
}