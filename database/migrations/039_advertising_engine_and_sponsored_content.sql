-- ============================================================================
-- Migration 039: Advertising Engine & Sponsored Content
-- ArewaLink 2.0 Canonical Step 43
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE advertising_campaign_status AS ENUM ('draft', 'scheduled', 'active', 'paused', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE advertising_creative_status AS ENUM ('draft', 'active', 'paused', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE advertising_objective AS ENUM ('awareness', 'engagement', 'traffic', 'app_install', 'conversion');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE advertising_creative_type AS ENUM ('text', 'image', 'video', 'link');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE advertising_campaign_event_type AS ENUM ('created', 'scheduled', 'activated', 'paused', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS advertising_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
    objective advertising_objective NOT NULL,
    status advertising_campaign_status NOT NULL DEFAULT 'draft',
    budget_minor BIGINT NOT NULL CHECK (budget_minor > 0),
    currency TEXT NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
    daily_budget_minor BIGINT CHECK (daily_budget_minor IS NULL OR daily_budget_minor > 0),
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ CHECK (ends_at IS NULL OR ends_at > starts_at),
    timezone TEXT NOT NULL DEFAULT 'UTC',
    targeting JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (jsonb_typeof(targeting) = 'object'),
    placements JSONB NOT NULL DEFAULT '[]'::JSONB CHECK (jsonb_typeof(placements) = 'array'),
    frequency_cap JSONB CHECK (frequency_cap IS NULL OR jsonb_typeof(frequency_cap) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS advertising_creatives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES advertising_campaigns(id) ON DELETE CASCADE,
    creative_type advertising_creative_type NOT NULL,
    status advertising_creative_status NOT NULL DEFAULT 'draft',
    is_sponsored BOOLEAN NOT NULL DEFAULT true,
    headline TEXT NOT NULL CHECK (length(btrim(headline)) BETWEEN 1 AND 160),
    body TEXT,
    destination_url TEXT,
    media_url TEXT,
    call_to_action TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (jsonb_typeof(metadata) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS advertising_campaign_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES advertising_campaigns(id) ON DELETE CASCADE,
    event_type advertising_campaign_event_type NOT NULL,
    from_status advertising_campaign_status,
    to_status advertising_campaign_status NOT NULL,
    idempotency_key TEXT NOT NULL,
    actor_user_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (jsonb_typeof(metadata) = 'object'),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (campaign_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_advertising_campaigns_owner ON advertising_campaigns(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_advertising_campaigns_status_schedule ON advertising_campaigns(status, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_advertising_creatives_campaign ON advertising_creatives(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_advertising_campaign_events_campaign ON advertising_campaign_events(campaign_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION prevent_invalid_advertising_campaign_transition()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'scheduled', 'cancelled') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION';
    ELSIF OLD.status = 'scheduled' AND NEW.status NOT IN ('scheduled', 'active', 'paused', 'cancelled') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION';
    ELSIF OLD.status = 'active' AND NEW.status NOT IN ('active', 'paused', 'completed', 'cancelled') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION';
    ELSIF OLD.status = 'paused' AND NEW.status NOT IN ('paused', 'active', 'cancelled', 'completed') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION';
    ELSIF OLD.status IN ('completed', 'cancelled') AND NEW.status <> OLD.status THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CAMPAIGN_TRANSITION';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS advertising_campaign_status_transition ON advertising_campaigns;
CREATE TRIGGER advertising_campaign_status_transition
BEFORE UPDATE OF status ON advertising_campaigns
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_advertising_campaign_transition();

CREATE OR REPLACE FUNCTION prevent_invalid_advertising_creative_transition()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'active', 'archived') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CREATIVE_TRANSITION';
    ELSIF OLD.status = 'active' AND NEW.status NOT IN ('active', 'paused', 'archived') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CREATIVE_TRANSITION';
    ELSIF OLD.status = 'paused' AND NEW.status NOT IN ('paused', 'active', 'archived') THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CREATIVE_TRANSITION';
    ELSIF OLD.status = 'archived' AND NEW.status <> OLD.status THEN
        RAISE EXCEPTION 'INVALID_ADVERTISING_CREATIVE_TRANSITION';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS advertising_creative_status_transition ON advertising_creatives;
CREATE TRIGGER advertising_creative_status_transition
BEFORE UPDATE OF status ON advertising_creatives
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_advertising_creative_transition();
