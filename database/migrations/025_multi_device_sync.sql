-- ============================================================================
-- Migration 025: Bounded multi-device synchronization journal
-- ============================================================================

CREATE TABLE IF NOT EXISTS message_sync_events (
    sequence BIGINT PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    event_type VARCHAR(64) NOT NULL,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    entity_id UUID NOT NULL,
    actor_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    target_account_id UUID REFERENCES accounts(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_message_sync_events_conversation_sequence
    ON message_sync_events(conversation_id, sequence);

CREATE INDEX IF NOT EXISTS idx_message_sync_events_target_sequence
    ON message_sync_events(target_account_id, sequence);