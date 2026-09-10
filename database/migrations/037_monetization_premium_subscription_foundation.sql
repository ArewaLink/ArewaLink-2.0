-- ============================================================================
-- Migration 037: Monetization, Premium & Subscription Foundation
-- ArewaLink 2.0 Canonical Step 42
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE premium_plan_status AS ENUM ('draft', 'active', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE premium_billing_interval AS ENUM ('day', 'week', 'month', 'year');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE premium_entitlement_type AS ENUM ('boolean', 'limit', 'tier');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE premium_subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE premium_subscription_event_type AS ENUM ('created', 'activated', 'past_due', 'cancelled', 'expired', 'renewed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS premium_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    status premium_plan_status NOT NULL DEFAULT 'draft',
    billing_interval premium_billing_interval NOT NULL,
    interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count > 0),
    currency TEXT NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
    amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (amount_minor >= 0),
    trial_duration_days INTEGER NOT NULL DEFAULT 0 CHECK (trial_duration_days >= 0),
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS premium_entitlements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT,
    type premium_entitlement_type NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS premium_plan_entitlements (
    plan_id UUID NOT NULL REFERENCES premium_plans(id) ON DELETE CASCADE,
    entitlement_id UUID NOT NULL REFERENCES premium_entitlements(id) ON DELETE CASCADE,
    value TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (plan_id, entitlement_id)
);

CREATE TABLE IF NOT EXISTS premium_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES premium_plans(id) ON DELETE RESTRICT,
    status premium_subscription_status NOT NULL DEFAULT 'trialing',
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    current_period_start TIMESTAMPTZ NOT NULL,
    current_period_end TIMESTAMPTZ NOT NULL CHECK (current_period_end > current_period_start),
    trial_start TIMESTAMPTZ,
    trial_end TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    ended_at TIMESTAMPTZ,
    external_provider TEXT,
    external_reference TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((trial_start IS NULL AND trial_end IS NULL) OR (trial_end IS NOT NULL AND trial_start IS NOT NULL AND trial_end > trial_start)),
    CHECK ((status = 'cancelled' AND cancelled_at IS NOT NULL) OR status <> 'cancelled')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_premium_effective_subscription_per_user
    ON premium_subscriptions(user_id)
    WHERE status IN ('trialing', 'active', 'past_due');

CREATE TABLE IF NOT EXISTS premium_subscription_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id UUID NOT NULL REFERENCES premium_subscriptions(id) ON DELETE CASCADE,
    event_type premium_subscription_event_type NOT NULL,
    previous_status premium_subscription_status,
    new_status premium_subscription_status NOT NULL,
    idempotency_key TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (subscription_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_premium_plans_status ON premium_plans(status);
CREATE INDEX IF NOT EXISTS idx_premium_plan_entitlements_entitlement ON premium_plan_entitlements(entitlement_id);
CREATE INDEX IF NOT EXISTS idx_premium_subscriptions_user_created ON premium_subscriptions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_premium_subscriptions_status_period ON premium_subscriptions(status, current_period_end);
CREATE INDEX IF NOT EXISTS idx_premium_subscription_events_subscription ON premium_subscription_events(subscription_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION prevent_invalid_premium_subscription_transition()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'trialing' AND NEW.status NOT IN ('trialing', 'active', 'cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status = 'active' AND NEW.status NOT IN ('active', 'past_due', 'cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status = 'past_due' AND NEW.status NOT IN ('past_due', 'active', 'cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status IN ('cancelled', 'expired') AND NEW.status <> OLD.status THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS premium_subscription_status_transition ON premium_subscriptions;
CREATE TRIGGER premium_subscription_status_transition
BEFORE UPDATE OF status ON premium_subscriptions
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_premium_subscription_transition();
