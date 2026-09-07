-- ==============================================================================
-- Migration 013: Global Search & Discovery indexes (Step 14)
-- ============================================================================

-- The service applies authorization and bounded matching. These indexes support
-- the same public identity and recent-content access paths in PostgreSQL.
CREATE INDEX IF NOT EXISTS idx_accounts_handle_lower ON accounts (LOWER(handle));
CREATE INDEX IF NOT EXISTS idx_profiles_full_name_lower ON profiles (LOWER(full_name));
CREATE INDEX IF NOT EXISTS idx_conversations_title_lower ON conversations (LOWER(title));
CREATE INDEX IF NOT EXISTS idx_messages_content_search ON messages USING GIN (to_tsvector('simple', content));