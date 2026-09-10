import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import {
  CreatePremiumEntitlementRequest,
  CreatePremiumPlanRequest,
  CreatePremiumSubscriptionRequest,
  PremiumEntitlement,
  PremiumEntitlementCheck,
  PremiumPlan,
  PremiumSubscription,
  PremiumSubscriptionEvent,
  PremiumSubscriptionEventType,
  PremiumSubscriptionStatus,
} from '../../../../../packages/shared-types/src/premium.ts';

export interface PremiumRepository {
  createPlan(request: CreatePremiumPlanRequest): Promise<PremiumPlan>;
  listPlans(includeInactive?: boolean): Promise<PremiumPlan[]>;
  getPlan(planId: string): Promise<PremiumPlan | undefined>;
  createEntitlement(request: CreatePremiumEntitlementRequest): Promise<PremiumEntitlement>;
  attachEntitlement(planId: string, entitlementId: string, value: string): Promise<void>;
  createSubscription(request: CreatePremiumSubscriptionRequest, status: PremiumSubscriptionStatus, periodStart: Date, periodEnd: Date, trialStart?: Date, trialEnd?: Date): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }>;
  getSubscriptionForUser(userId: string): Promise<PremiumSubscription | undefined>;
  getSubscriptionForOwner(userId: string, subscriptionId: string): Promise<PremiumSubscription | undefined>;
  transitionSubscription(userId: string, subscriptionId: string, status: PremiumSubscriptionStatus, eventType: PremiumSubscriptionEventType, idempotencyKey: string, metadata?: Record<string, unknown>): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }>;
  getEntitlements(userId: string): Promise<PremiumEntitlementCheck[]>;
}

function toBigInt(value: string | number | bigint, field: string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return BigInt(value.trim());
  throw new Error(`${field}_INVALID`);
}

function fromDbBigInt(value: string | number | bigint): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(value);
  if (/^\d+$/.test(value)) return BigInt(value);
  throw new Error('INVALID_AMOUNT');
}

function currency(value?: string): string {
  const normalized = (value ?? 'NGN').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) throw new Error('INVALID_CURRENCY');
  return normalized;
}

function parsePlan(row: any): PremiumPlan {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description ?? undefined,
    status: row.status,
    billingInterval: row.billing_interval,
    intervalCount: row.interval_count,
    currency: row.currency,
    amountMinor: fromDbBigInt(row.amount_minor),
    trialDurationDays: row.trial_duration_days,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseEntitlement(row: any): PremiumEntitlement {
  return { id: row.id, code: row.code, name: row.name, description: row.description ?? undefined, type: row.type, value: row.value ?? '' };
}

function parseSubscription(row: any): PremiumSubscription {
  return {
    id: row.id,
    userId: row.user_id,
    planId: row.plan_id,
    status: row.status,
    startedAt: row.started_at,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    trialStart: row.trial_start ?? undefined,
    trialEnd: row.trial_end ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    cancellationReason: row.cancellation_reason ?? undefined,
    endedAt: row.ended_at ?? undefined,
    externalProvider: row.external_provider ?? undefined,
    externalReference: row.external_reference ?? undefined,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseEvent(row: any): PremiumSubscriptionEvent {
  return {
    id: row.id,
    subscriptionId: row.subscription_id,
    eventType: row.event_type,
    previousStatus: row.previous_status ?? undefined,
    newStatus: row.new_status,
    idempotencyKey: row.idempotency_key,
    metadata: row.metadata ?? {},
    occurredAt: row.occurred_at,
  };
}

export class PostgresPremiumRepository implements PremiumRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async createPlan(request: CreatePremiumPlanRequest): Promise<PremiumPlan> {
    const result = await this.pool.query(
      `INSERT INTO premium_plans (code, name, description, status, billing_interval, interval_count, currency, amount_minor, trial_duration_days, metadata)
       VALUES ($1, $2, $3, 'active', $4, $5, $6, $7, $8, $9) RETURNING *`,
      [request.code.trim(), request.name.trim(), request.description ?? null, request.billingInterval, request.intervalCount ?? 1, currency(request.currency), toBigInt(request.amountMinor, 'amountMinor').toString(), request.trialDurationDays ?? 0, JSON.stringify(request.metadata ?? {})],
    );
    return parsePlan(result.rows[0]);
  }

  async listPlans(includeInactive = false): Promise<PremiumPlan[]> {
    const result = await this.pool.query(
      `SELECT * FROM premium_plans WHERE $1::boolean OR status = 'active' ORDER BY created_at ASC, id ASC`,
      [includeInactive],
    );
    return result.rows.map(parsePlan);
  }

  async getPlan(planId: string): Promise<PremiumPlan | undefined> {
    const result = await this.pool.query('SELECT * FROM premium_plans WHERE id = $1::uuid', [planId]);
    return result.rows[0] ? parsePlan(result.rows[0]) : undefined;
  }

  async createEntitlement(request: CreatePremiumEntitlementRequest): Promise<PremiumEntitlement> {
    const result = await this.pool.query(
      `INSERT INTO premium_entitlements (code, name, description, type) VALUES ($1, $2, $3, $4) RETURNING *, ''::text AS value`,
      [request.code.trim(), request.name.trim(), request.description ?? null, request.type],
    );
    return parseEntitlement(result.rows[0]);
  }

  async attachEntitlement(planId: string, entitlementId: string, value: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO premium_plan_entitlements (plan_id, entitlement_id, value) VALUES ($1::uuid, $2::uuid, $3)
       ON CONFLICT (plan_id, entitlement_id) DO UPDATE SET value = EXCLUDED.value`,
      [planId, entitlementId, value],
    );
  }

  async createSubscription(request: CreatePremiumSubscriptionRequest, status: PremiumSubscriptionStatus, periodStart: Date, periodEnd: Date, trialStart?: Date, trialEnd?: Date): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existingEvent = await client.query('SELECT * FROM premium_subscription_events WHERE idempotency_key = $1::text FOR UPDATE', [request.idempotencyKey]);
      if (existingEvent.rows[0]) {
        const existingSubscription = await client.query('SELECT * FROM premium_subscriptions WHERE id = $1::uuid', [existingEvent.rows[0].subscription_id]);
        await client.query('COMMIT');
        return { subscription: parseSubscription(existingSubscription.rows[0]), event: parseEvent(existingEvent.rows[0]) };
      }
      const result = await client.query(
        `INSERT INTO premium_subscriptions (user_id, plan_id, status, started_at, current_period_start, current_period_end, trial_start, trial_end, external_provider, external_reference, metadata)
         VALUES ($1::uuid, $2::uuid, $3::premium_subscription_status, CURRENT_TIMESTAMP, $4::timestamptz, $5::timestamptz, $6::timestamptz, $7::timestamptz, $8::text, $9::text, $10::jsonb) RETURNING *`,
        [request.userId, request.planId, status, periodStart, periodEnd, trialStart ?? null, trialEnd ?? null, request.externalProvider ?? null, request.externalReference ?? null, JSON.stringify(request.metadata ?? {})],
      );
      const eventResult = await client.query(
        `INSERT INTO premium_subscription_events (subscription_id, event_type, new_status, idempotency_key, metadata)
         VALUES ($1::uuid, 'created', $2::premium_subscription_status, $3::text, $4::jsonb) RETURNING *`,
        [result.rows[0].id, status, request.idempotencyKey, JSON.stringify(request.metadata ?? {})],
      );
      await client.query('COMMIT');
      return { subscription: parseSubscription(result.rows[0]), event: parseEvent(eventResult.rows[0]) };
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as any)?.code === '23505') throw new Error('ACTIVE_SUBSCRIPTION_EXISTS');
      throw error;
    } finally {
      client.release();
    }
  }

  async getSubscriptionForUser(userId: string): Promise<PremiumSubscription | undefined> {
    const result = await this.pool.query('SELECT * FROM premium_subscriptions WHERE user_id = $1::uuid ORDER BY created_at DESC, id DESC LIMIT 1', [userId]);
    return result.rows[0] ? parseSubscription(result.rows[0]) : undefined;
  }

  async getSubscriptionForOwner(userId: string, subscriptionId: string): Promise<PremiumSubscription | undefined> {
    const result = await this.pool.query('SELECT * FROM premium_subscriptions WHERE id = $1::uuid AND user_id = $2::uuid', [subscriptionId, userId]);
    return result.rows[0] ? parseSubscription(result.rows[0]) : undefined;
  }

  async transitionSubscription(userId: string, subscriptionId: string, status: PremiumSubscriptionStatus, eventType: PremiumSubscriptionEventType, idempotencyKey: string, metadata: Record<string, unknown> = {}): Promise<{ subscription: PremiumSubscription; event: PremiumSubscriptionEvent }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existingEvent = await client.query('SELECT * FROM premium_subscription_events WHERE subscription_id = $1::uuid AND idempotency_key = $2::text FOR UPDATE', [subscriptionId, idempotencyKey]);
      if (existingEvent.rows[0]) {
        const existingSubscription = await client.query('SELECT * FROM premium_subscriptions WHERE id = $1::uuid', [subscriptionId]);
        await client.query('COMMIT');
        return { subscription: parseSubscription(existingSubscription.rows[0]), event: parseEvent(existingEvent.rows[0]) };
      }
      const current = await client.query('SELECT * FROM premium_subscriptions WHERE id = $1::uuid AND user_id = $2::uuid FOR UPDATE', [subscriptionId, userId]);
      if (!current.rows[0]) throw new Error('SUBSCRIPTION_NOT_FOUND');
      const updated = await client.query(
        `UPDATE premium_subscriptions SET status = $1::premium_subscription_status,
         cancelled_at = CASE WHEN $1::premium_subscription_status = 'cancelled' THEN COALESCE(cancelled_at, CURRENT_TIMESTAMP) ELSE cancelled_at END,
         ended_at = CASE WHEN $1::premium_subscription_status = 'expired' THEN COALESCE(ended_at, CURRENT_TIMESTAMP) ELSE ended_at END,
         updated_at = CURRENT_TIMESTAMP WHERE id = $2::uuid AND user_id = $3::uuid RETURNING *`,
        [status, subscriptionId, userId],
      );
      const event = await client.query(
        `INSERT INTO premium_subscription_events (subscription_id, event_type, previous_status, new_status, idempotency_key, metadata)
         VALUES ($1::uuid, $2::premium_subscription_event_type, $3::premium_subscription_status, $4::premium_subscription_status, $5::text, $6::jsonb) RETURNING *`,
        [subscriptionId, eventType, current.rows[0].status, status, idempotencyKey, JSON.stringify(metadata)],
      );
      await client.query('COMMIT');
      return { subscription: parseSubscription(updated.rows[0]), event: parseEvent(event.rows[0]) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getEntitlements(userId: string): Promise<PremiumEntitlementCheck[]> {
    const result = await this.pool.query(
      `SELECT e.code, e.type, pe.value
       FROM premium_subscriptions s
       JOIN premium_plans p ON p.id = s.plan_id AND p.status = 'active'
       JOIN premium_plan_entitlements pe ON pe.plan_id = p.id
       JOIN premium_entitlements e ON e.id = pe.entitlement_id
       WHERE s.user_id = $1::uuid
         AND s.status IN ('trialing', 'active', 'past_due', 'cancelled')
         AND s.current_period_start <= CURRENT_TIMESTAMP
         AND s.current_period_end > CURRENT_TIMESTAMP
       ORDER BY e.code ASC`,
      [userId],
    );
    return result.rows.map((row) => ({ code: row.code, type: row.type, value: row.value }));
  }
}
