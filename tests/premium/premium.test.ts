import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { PremiumService } from '../../apps/api/src/modules/premium/premium.service.ts';
import { PostgresPremiumRepository } from '../../apps/api/src/modules/premium/premium.repository.ts';

export async function testPremiumFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const pool = getDatabasePool();
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const store = { findAccountById: (id: string) => id === userId || id === otherUserId ? { id } : undefined } as any;
  const repository = new PostgresPremiumRepository(pool);
  const service = new PremiumService(store, repository);
  let planId = '';
  let entitlementId = '';
  const subscriptionIds: string[] = [];

  try {
    for (const [id, suffix] of [[userId, 'primary'], [otherUserId, 'other']] as const) {
      await pool.query(
        `INSERT INTO accounts (id, phone_number, email, handle, password_hash, password_salt, status, role, is_verified, created_at, updated_at)
         VALUES ($1::uuid, $2::text, $3::text, $4::text, 'hash', 'salt', 'active', 'user', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        [id, `+234${id.replace(/-/g, '').slice(0, 9)}`, `premium.${suffix}.${id.slice(0, 8)}@arewalink.ng`, `premium_${suffix}_${id.slice(0, 8)}`],
      );
    }

    const plan = await service.createPlan({
      code: `premium_test_${userId.slice(0, 8)}`,
      name: 'Premium Test Plan',
      description: 'Step 42 focused test plan',
      billingInterval: 'month',
      intervalCount: 1,
      amountMinor: '2500',
      currency: 'NGN',
      trialDurationDays: 7,
    });
    planId = plan.id;
    if (plan.amountMinor !== 2500n || plan.status !== 'active') throw new Error('Premium plan model failed');

    const entitlement = await service.createEntitlement({ code: `PREMIUM_TEST_${userId.slice(0, 8)}`, name: 'Premium test capability', type: 'boolean' });
    entitlementId = entitlement.id;
    await service.attachEntitlement(plan.id, entitlement.id, 'true');

    const created = await service.createSubscription({ userId, planId: plan.id, idempotencyKey: `subscription-create-${userId}`, externalProvider: 'future-provider', externalReference: 'future-ref-1' });
    subscriptionIds.push(created.subscription.id);
    if (created.subscription.status !== 'trialing' || created.subscription.userId !== userId) throw new Error('Subscription creation or ownership failed');
    if (!(await service.hasEntitlement(userId, entitlement.code))) throw new Error('Entitlement resolution failed');

    try {
      await service.getCurrentSubscription(otherUserId);
      const unauthorized = await repository.getSubscriptionForOwner(otherUserId, created.subscription.id);
      if (unauthorized) throw new Error('Cross-user subscription access should fail');
    } catch (error) {
      if (error instanceof Error && error.message === 'Cross-user subscription access should fail') throw error;
    }
    if (await service.hasEntitlement(otherUserId, entitlement.code)) throw new Error('Cross-user entitlement access failed');

    const activated = await service.transitionSubscription(userId, created.subscription.id, 'active', 'activate-1', 'activated');
    if (activated.subscription.status !== 'active') throw new Error('Valid lifecycle transition failed');
    const repeatedActivation = await service.transitionSubscription(userId, created.subscription.id, 'active', 'activate-1', 'activated');
    if (repeatedActivation.event.id !== activated.event.id) throw new Error('Lifecycle idempotency failed');

    try {
      await service.createSubscription({ userId, planId: plan.id, idempotencyKey: 'duplicate-active-test' });
      throw new Error('Duplicate active subscription should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'ACTIVE_SUBSCRIPTION_EXISTS') throw error;
    }

    try {
      await service.transitionSubscription(userId, created.subscription.id, 'trialing', 'illegal-1', 'activated');
      throw new Error('Illegal lifecycle transition should fail');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'INVALID_SUBSCRIPTION_TRANSITION') throw error;
    }

    const cancelled = await service.cancelSubscription(userId, created.subscription.id, 'cancel-1', 'user requested');
    if (cancelled.subscription.status !== 'cancelled' || !cancelled.subscription.cancelledAt) throw new Error('Cancellation behavior failed');
    if (!(await service.hasEntitlement(userId, entitlement.code))) throw new Error('Current-period cancellation entitlement failed');

    const expired = await service.transitionSubscription(userId, created.subscription.id, 'expired', 'expire-1', 'expired');
    if (expired.subscription.status !== 'expired' || !expired.subscription.endedAt) throw new Error('Expiration behavior failed');
    if (await service.hasEntitlement(userId, entitlement.code)) throw new Error('Expired subscription entitlement remained active');

    try {
      await service.createSubscription({ userId, planId: plan.id, idempotencyKey: 'subscription-create-2' });
    } catch (error) {
      throw new Error(`Historical subscription was not reusable: ${error instanceof Error ? error.message : String(error)}`);
    }

    const subscriptions = await pool.query('SELECT COUNT(*)::int AS count FROM premium_subscriptions WHERE user_id = $1::uuid', [userId]);
    if (subscriptions.rows[0].count !== 2) throw new Error('Historical subscription was not preserved');
    const second = await repository.getSubscriptionForUser(userId);
    if (!second) throw new Error('Current subscription lookup failed');
    subscriptionIds.push(second.id);

    const archivedPlan = await pool.query(`UPDATE premium_plans SET status = 'archived' WHERE id = $1::uuid RETURNING id`, [plan.id]);
    if (!archivedPlan.rows[0]) throw new Error('Plan archival failed');
    try {
      await service.createSubscription({ userId: otherUserId, planId: plan.id, idempotencyKey: 'archived-plan-test' });
      throw new Error('Archived plan should not be subscribable');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'PLAN_NOT_SUBSCRIBABLE') throw error;
    }

    return { name: 'Step 42 Monetization, Premium & Subscription Foundation', passed: true };
  } catch (error) {
    return { name: 'Step 42 Monetization, Premium & Subscription Foundation', passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try {
      if (subscriptionIds.length) await pool.query('DELETE FROM premium_subscription_events WHERE subscription_id = ANY($1::uuid[])', [subscriptionIds]);
      if (subscriptionIds.length) await pool.query('DELETE FROM premium_subscriptions WHERE id = ANY($1::uuid[])', [subscriptionIds]);
      if (planId) await pool.query('DELETE FROM premium_plan_entitlements WHERE plan_id = $1::uuid', [planId]);
      if (entitlementId) await pool.query('DELETE FROM premium_entitlements WHERE id = $1::uuid', [entitlementId]);
      if (planId) await pool.query('DELETE FROM premium_plans WHERE id = $1::uuid', [planId]);
      await pool.query('DELETE FROM accounts WHERE id IN ($1::uuid, $2::uuid)', [userId, otherUserId]);
    } finally {
      await closeDatabasePool();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testPremiumFoundation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error ?? 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
