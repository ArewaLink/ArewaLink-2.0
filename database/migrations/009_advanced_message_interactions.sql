-- ==============================================================================
-- Migration 009: Advanced Message Interactions & Message Management
-- ArewaLink 2.0 (Step 10)
-- ==============================================================================

-- 1. Extend messages table with interaction & lifecycle tracking fields
DO $$ BEGIN
    ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS deleted_for UUID[] DEFAULT '{}' NOT NULL,
    ADD COLUMN IF NOT EXISTS is_forwarded BOOLEAN DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS forwarded_from_message_id UUID REFERENCES messages(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;

-- 2. Message Reactions Table with Uniqueness Constraint (One reaction per user per message)
CREATE TABLE IF NOT EXISTS message_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    emoji VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE(message_id, user_id)
);

-- 3. High-performance indexes for fast message lookup, reaction aggregation & deletion filtering
CREATE INDEX IF NOT EXISTS idx_reactions_message ON message_reactions(message_id);
CREATE INDEX IF NOT EXISTS idx_reactions_user ON message_reactions(user_id);
CREATE INDEX IF NOT EXISTS idx_reactions_conversation ON message_reactions(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_deleted ON messages(is_deleted);
CREATE INDEX IF NOT EXISTS idx_messages_forwarded ON messages(is_forwarded);
CREATE INDEX IF NOT EXISTS idx_messages_reply_to ON messages(reply_to_id);
