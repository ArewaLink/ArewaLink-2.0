-- ==============================================================================
-- Migration 008: Group Conversations, Member Management & Admin Roles
-- ArewaLink 2.0 (Step 09)
-- ==============================================================================

-- 1. Extend conversations table with group-specific fields & settings
DO $$ BEGIN
    ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS description VARCHAR(500),
    ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'active' NOT NULL,
    ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{"onlyAdminsCanPost": false, "onlyAdminsCanInvite": false, "onlyAdminsCanEditInfo": false}'::jsonb NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;

-- 2. Extend conversation_members with invitation & membership status
DO $$ BEGIN
    ALTER TABLE conversation_members
    ADD COLUMN IF NOT EXISTS invited_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'active' NOT NULL;
EXCEPTION
    WHEN duplicate_column THEN null;
END $$;

-- 3. Indexes for group lookups, active membership queries, and role enforcement
CREATE INDEX IF NOT EXISTS idx_conversations_owner ON conversations(owner_id);
CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
CREATE INDEX IF NOT EXISTS idx_conv_members_status ON conversation_members(conversation_id, status);
CREATE INDEX IF NOT EXISTS idx_conv_members_role ON conversation_members(conversation_id, role);
CREATE INDEX IF NOT EXISTS idx_conv_members_user_active 
    ON conversation_members(user_id, status) 
    WHERE status = 'active';
