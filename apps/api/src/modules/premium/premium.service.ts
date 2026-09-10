import { AuthStore } from '../auth/auth.store.ts';
import {
  CreatePremiumEntitlementRequest,
  CreatePremiumPlanRequest,
  CreatePremiumSubscriptionRequest,
  PremiumEntitlement,
  PremiumEntitlementCheck,
  PremiumPlan,
  PremiumSubscription,
  PremiumSubscriptionEvent,
  PremiumSubscriptionStatus,
} from '../../../../../packages/shared-types/src/premium.ts';
import { PostgresPremiumRepository, PremiumRepository } from './premium.repository.ts';

const transitions: Record<PremiumSubscriptionStatus, PremiumSubscriptionStatus[]> = {
  trialing: ['trialing', 'active', 'cancelled', 'expired'],
  active: ['active', 'past_due', 'cancelled', 'expired'],
  past_due: ['past_due', 'active', 'cancelled', 'expired'],
  cancelled: ['cancelled', 'expired'],
  expired: ['expired'],
};

export class PremiumService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private repository: PremiumRepository = new PostgresPremiumRepository(),
  ) {}

  async createPlan(request: CreatePremiumPlanRequest): Promise<PremiumPlan> {
    if (!request.code.trim() || !request.name.trim()) throw new Error('INVALID_PLAN');
    const amount = typeof request.amountMinor === 'bigint' ? request.amountMinor : BigInt(request.amountMinor);
    if (amount < 0n) throw new Error('INVALID_AMOUNT');
    return this.repository.createPlan({ ...request, amountMinor: amount });
  }

  async listPlans(): Promise<PremiumPlan[]> {
    return this.repository.listPlans(false);
  }

  async createEntitlement(request: CreatePremiumEntitlementRequest): Promise<PremiumEntitlement> {
    if (!request.code.trim() || !request.name.trim()) throw new Error('INVALID_ENTITLEMENT');
    return this.repository.createEntitlement(request);
  }

  async attachEntitlement(planId: string, entitlementId: string, value: string): Promise<void> {
    if (!value.trim()) throw new Error('INVALID_ENTITLEMENT_VALUE');
    return this.repository.attachEntitlement(planId, entitlementId, value);
  }

  async createSubscription(request: CreatePremiumSubscriptionRequest): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }> {
    this.assertAccountAccess(request.userId);
    const plan = await this.repository.getPlan(request.planId);
    if (!plan || plan.status !== 'active') throw new Error('PLAN_NOT_SUBSCRIBABLE');
    const current = await this.repository.getSubscriptionForUser(request.userId);
    if (current && ['trialing', 'active', 'past_due'].includes(current.status)) throw new Error('ACTIVE_SUBSCRIPTION_EXISTS');
    const periodStart = new Date();
    const periodEnd = addInterval(periodStart, plan.billingInterval, plan.intervalCount);
    const trialStart = plan.trialDurationDays > 0 ? periodStart : undefined;
    const trialEnd = plan.trialDurationDays > 0 ? new Date(periodStart.getTime() + plan.trialDurationDays * 86_400_000) : undefined;
    const status: PremiumSubscriptionStatus = trialEnd ? 'trialing' : 'active';
    return this.repository.createSubscription(request, status, periodStart, periodEnd, trialStart, trialEnd);
  }

  async getCurrentSubscription(userId: string): Promise<PremiumSubscription | undefined> {
    this.assertAccountAccess(userId);
    return this.repository.getSubscriptionForUser(userId);
  }

  async getEntitlements(userId: string): Promise<PremiumEntitlementCheck[]> {
    this.assertAccountAccess(userId);
    return this.repository.getEntitlements(userId);
  }

  async hasEntitlement(userId: string, entitlementCode: string): Promise<boolean> {
    const entitlements = await this.getEntitlements(userId);
    return entitlements.some((entitlement) => entitlement.code === entitlementCode);
  }

  async transitionSubscription(userId: string, subscriptionId: string, status: PremiumSubscriptionStatus, idempotencyKey: string, eventType: 'activated' | 'past_due' | 'cancelled' | 'expired' | 'renewed', metadata?: Record<string, unknown>): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }> {
    this.assertAccountAccess(userId);
    const current = await this.repository.getSubscriptionForOwner(userId, subscriptionId);
    if (!current) throw new Error('SUBSCRIPTION_NOT_FOUND');
    if (!transitions[current.status].includes(status)) throw new Error('INVALID_SUBSCRIPTION_TRANSITION');
    if (!idempotencyKey.trim()) throw new Error('INVALID_IDEMPOTENCY_KEY');
    return this.repository.transitionSubscription(userId, subscriptionId, status, eventType, idempotencyKey, metadata);
  }

  async cancelSubscription(userId: string, subscriptionId: string, idempotencyKey: string, reason?: string): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }> {
    return this.transitionSubscription(userId, subscriptionId, 'cancelled', idempotencyKey, 'cancelled', reason ? { reason } : {});
  }

  private assertAccountAccess(userId: string): void {
    if (!this.store.findAccountById(userId)) throw new Error('PREMIUM_ACCESS_DENIED');
  }
}

function addInterval(start: Date, interval: CreatePremiumPlanRequest['billingInterval'], count: number): Date {
  const end = new Date(start);
  if (interval === 'day') end.setUTCDate(end.getUTCDate() + count);
  if (interval === 'week') end.setUTCDate(end.getUTCDate() + count * 7);
  if (interval === 'month') end.setUTCMonth(end.getUTCMonth() + count);
  if (interval === 'year') end.setUTCFullYear(end.getUTCFullYear() + count);
  return end;
}
