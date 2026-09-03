-- ==============================================================================
-- Migration 006: Realtime Presence, Message Lifecycle & Delivery Receipts
-- ArewaLink 2.0 (Step 07)
-- ==============================================================================

-- 1. Extend messages table with authoritative lifecycle timestamps
ALTER TABLE messages 
    ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

-- 2. Extend conversation_members table with read position timestamp
ALTER TABLE conversation_members
    ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ;

-- 3. Composite and covering indexes for rapid synchronization and receipt updates
CREATE INDEX IF NOT EXISTS idx_messages_conv_updated_at 
    ON messages (conversation_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_conv_status 
    ON messages (conversation_id, status);

CREATE INDEX IF NOT EXISTS idx_messages_delivered_at 
    ON messages (conversation_id, delivered_at) 
    WHERE delivered_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_messages_read_at 
    ON messages (conversation_id, read_at) 
    WHERE read_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_conv_members_last_read 
    ON conversation_members (conversation_id, user_id, last_read_message_id);

-- 4. Foreign key constraint verification for last_read_message_id
DO $$ BEGIN
    ALTER TABLE conversation_members
    ADD CONSTRAINT fk_conv_members_last_read_message
    FOREIGN KEY (last_read_message_id) REFERENCES messages(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
