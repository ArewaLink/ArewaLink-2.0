export type PremiumPlanStatus = 'draft' | 'active' | 'archived';
export type PremiumBillingInterval = 'day' | 'week' | 'month' | 'year';
export type PremiumEntitlementType = 'boolean' | 'limit' | 'tier';
export type PremiumSubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'cancelled' | 'expired';
export type PremiumSubscriptionEventType = 'created' | 'activated' | 'past_due' | 'cancelled' | 'expired' | 'renewed';

export interface PremiumPlan {
  id: string;
  code: string;
  name: string;
  description?: string;
  status: PremiumPlanStatus;
  billingInterval: PremiumBillingInterval;
  intervalCount: number;
  currency: string;
  amountMinor: bigint;
  trialDurationDays: number;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface PremiumEntitlement {
  id: string;
  code: string;
  name: string;
  description?: string;
  type: PremiumEntitlementType;
  value: string;
}

export interface PremiumSubscription {
  id: string;
  userId: string;
  planId: string;
  status: PremiumSubscriptionStatus;
  startedAt: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialStart?: string;
  trialEnd?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  endedAt?: string;
  externalProvider?: string;
  externalReference?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface PremiumSubscriptionEvent {
  id: string;
  subscriptionId: string;
  eventType: PremiumSubscriptionEventType;
  previousStatus?: PremiumSubscriptionStatus;
  newStatus: PremiumSubscriptionStatus;
  idempotencyKey: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface CreatePremiumPlanRequest {
  code: string;
  name: string;
  description?: string;
  billingInterval: PremiumBillingInterval;
  intervalCount?: number;
  currency?: string;
  amountMinor: bigint | number | string;
  trialDurationDays?: number;
  metadata?: Record<string, unknown>;
}

export interface CreatePremiumEntitlementRequest {
  code: string;
  name: string;
  description?: string;
  type: PremiumEntitlementType;
}

export interface CreatePremiumSubscriptionRequest {
  userId: string;
  planId: string;
  idempotencyKey: string;
  externalProvider?: string;
  externalReference?: string;
  metadata?: Record<string, unknown>;
}

export interface PremiumEntitlementCheck {
  code: string;
  type: PremiumEntitlementType;
  value: string;
}
