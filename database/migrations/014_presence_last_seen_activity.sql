-- ============================================================================
-- Migration 014: Presence, Last Seen & Realtime Activity Hardening (Step 15)
-- ============================================================================

ALTER TABLE accounts
    ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_accounts_last_seen_at
    ON accounts(last_seen_at DESC)
    WHERE last_seen_at IS NOT NULL;
