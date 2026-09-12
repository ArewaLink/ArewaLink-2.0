-- ============================================================================== 
-- Migration 043: Search Ranking & Recommendation Intelligence
-- ArewaLink 2.0 (Step 47)
-- ============================================================================== 

-- Step 47 intentionally keeps persistence additive and lightweight.
-- The repository already persists searchable entities in existing tables, so this
-- migration adds only durable search/recommendation telemetry and metadata tables.

CREATE TABLE IF NOT EXISTS search_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    event_name VARCHAR(64) NOT NULL,
    entity_type VARCHAR(32),
    entity_id UUID,
    query_text TEXT,
    scope VARCHAR(32),
    result_count INTEGER DEFAULT 0,
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    occurred_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_search_events_user_occurred_at
    ON search_events(user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_search_events_event_name
    ON search_events(event_name);

CREATE TABLE IF NOT EXISTS recommendation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    recommendation_type VARCHAR(32) NOT NULL,
    entity_type VARCHAR(32),
    entity_id UUID,
    score NUMERIC(5,2),
    explanation JSONB DEFAULT '[]'::jsonb NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    occurred_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recommendation_events_user_occurred_at
    ON recommendation_events(user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_recommendation_events_type
    ON recommendation_events(recommendation_type);
