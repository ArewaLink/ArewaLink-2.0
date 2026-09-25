-- ============================================================================
-- Migration 049: PostgreSQL Durable Realtime Journal Foundation
-- C2.7 Slice 2B-1
-- ============================================================================

CREATE TABLE IF NOT EXISTS realtime_event_stream_counters (
    stream_id TEXT PRIMARY KEY,
    current_sequence BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS realtime_event_journal (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    stream_id TEXT NOT NULL,
    stream_sequence BIGINT NOT NULL CHECK (stream_sequence > 0),
    event_type VARCHAR(128) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actor_user_id UUID NULL,
    target_account_id UUID NULL,
    scope_type VARCHAR(32) NOT NULL CHECK (scope_type IN ('user','account','conversation','call','voice_room','participant','system')),
    scope_id TEXT,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    retention_expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (stream_id, stream_sequence)
);

CREATE INDEX IF NOT EXISTS idx_realtime_event_journal_stream_sequence
    ON realtime_event_journal(stream_id, stream_sequence);

CREATE INDEX IF NOT EXISTS idx_realtime_event_journal_replay
    ON realtime_event_journal(stream_id, stream_sequence ASC);

CREATE INDEX IF NOT EXISTS idx_realtime_event_journal_scope
    ON realtime_event_journal(scope_type, scope_id, stream_sequence);

CREATE INDEX IF NOT EXISTS idx_realtime_event_journal_expiration
    ON realtime_event_journal(retention_expires_at);
