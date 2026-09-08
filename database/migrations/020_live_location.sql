-- ============================================================================
-- Migration 020: Conversation-scoped live location sessions
-- ============================================================================

CREATE TABLE IF NOT EXISTS live_location_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    state VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'ended', 'expired')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    latitude NUMERIC(9,6),
    longitude NUMERIC(9,6),
    accuracy NUMERIC(12,2),
    location_recorded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT live_location_latitude_range CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CONSTRAINT live_location_longitude_range CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
    CONSTRAINT live_location_accuracy_range CHECK (accuracy IS NULL OR accuracy BETWEEN 0 AND 100000),
    CONSTRAINT live_location_expiry_after_start CHECK (expires_at > started_at)
);

CREATE INDEX IF NOT EXISTS idx_live_location_active_conversation
    ON live_location_sessions(conversation_id, state, expires_at);
CREATE INDEX IF NOT EXISTS idx_live_location_owner_state
    ON live_location_sessions(owner_id, state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_location_expiry
    ON live_location_sessions(state, expires_at);
