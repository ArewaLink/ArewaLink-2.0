-- ============================================================================
-- Migration 041: Analytics Events & Product Telemetry
-- ArewaLink 2.0 Canonical Step 45
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE analytics_event_category AS ENUM ('auth', 'profile', 'social', 'chat', 'channel', 'creator', 'marketplace', 'commerce', 'wallet', 'premium', 'advertising', 'system');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_name TEXT NOT NULL CHECK (event_name ~ '^[a-z][a-z0-9_.:-]{1,127}$'),
    category analytics_event_category NOT NULL,
    event_version INTEGER NOT NULL DEFAULT 1 CHECK (event_version > 0),
    actor_user_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    anonymous_id TEXT CHECK (anonymous_id IS NULL OR length(btrim(anonymous_id)) BETWEEN 1 AND 128),
    session_id TEXT CHECK (session_id IS NULL OR length(btrim(session_id)) BETWEEN 1 AND 256),
    device_id TEXT CHECK (device_id IS NULL OR length(btrim(device_id)) BETWEEN 1 AND 256),
    platform TEXT CHECK (platform IS NULL OR length(btrim(platform)) BETWEEN 1 AND 32),
    app_version TEXT CHECK (app_version IS NULL OR length(btrim(app_version)) BETWEEN 1 AND 64),
    correlation_id TEXT CHECK (correlation_id IS NULL OR length(btrim(correlation_id)) BETWEEN 1 AND 128),
    entity_type TEXT,
    entity_id UUID,
    properties JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (jsonb_typeof(properties) = 'object'),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    source TEXT NOT NULL DEFAULT 'application',
    status TEXT NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'rejected')),
    idempotency_key TEXT UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_actor_time ON analytics_events(actor_user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name_time ON analytics_events(event_name, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_category_time ON analytics_events(category, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_entity_time ON analytics_events(entity_type, entity_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_session_time ON analytics_events(session_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_occurred_at ON analytics_events(occurred_at DESC);
