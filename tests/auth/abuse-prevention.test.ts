import { AbuseControlService } from '../../apps/api/src/modules/abuse/abuse.service.ts';
import { InMemoryAbuseRepository } from '../../apps/api/src/modules/abuse/abuse.repository.ts';
import { RateLimitPolicy } from '../../packages/shared-types/src/index.ts';

export async function testAbusePrevention(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const repository = new InMemoryAbuseRepository();
    const abuse = new AbuseControlService(repository);
    const policy: RateLimitPolicy = { id: 'test_burst', maxRequests: 2, windowMs: 1000, penaltyThreshold: 1, penaltyMs: 5000, scope: ['account'] };
    const subject = { accountId: 'abuse-test-account' };
    const first = abuse.check(policy, subject, 1000);
    const second = abuse.check(policy, subject, 1001);
    const limited = abuse.check(policy, subject, 1002);
    if (!first.allowed || first.remaining !== 1 || !second.allowed || second.remaining !== 0) throw new Error('Requests below the limit were not allowed with correct remaining count');
    if (limited.allowed || limited.decision !== 'penalized' || limited.retryAfterMs !== 5000) throw new Error('Limit and penalty decision was incorrect');
    const stillPenalized = abuse.check(policy, subject, 2000);
    if (stillPenalized.allowed) throw new Error('Temporary penalty did not enforce');
    const afterPenalty = abuse.check(policy, subject, 6003);
    if (!afterPenalty.allowed) throw new Error('Temporary penalty did not expire');
    const isolated = abuse.check(policy, { accountId: 'other-account' }, 1002);
    if (!isolated.allowed) throw new Error('Account policy isolation failed');
    const separatePolicy = abuse.check({ ...policy, id: 'separate_policy' }, subject, 1002);
    if (!separatePolicy.allowed) throw new Error('Named policy isolation failed');
    const events = await repository.listEvents('abuse-test-account');
    if (!events.some(event => event.decision === 'allowed') || !events.some(event => event.decision === 'penalized')) throw new Error('Abuse events were not recorded');
    return { name: 'Step 33 Abuse Prevention and Rate Limiting', passed: true };
  } catch (err: any) {
    return { name: 'Step 33 Abuse Prevention and Rate Limiting', passed: false, error: err.message };
  }
}