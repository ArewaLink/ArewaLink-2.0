-- ============================================================================
-- Migration 024: Conversation disappearing-message policies and message expiry
-- ============================================================================

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS disappearing_duration_seconds INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS disappearing_configured_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS disappearing_configured_at TIMESTAMPTZ;

ALTER TABLE conversations
    DROP CONSTRAINT IF EXISTS conversations_disappearing_duration_check;

ALTER TABLE conversations
    ADD CONSTRAINT conversations_disappearing_duration_check
    CHECK (disappearing_duration_seconds IN (0, 86400, 604800, 2592000));

ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_messages_expires_at
    ON messages(expires_at)
    WHERE expires_at IS NOT NULL AND is_deleted = false;