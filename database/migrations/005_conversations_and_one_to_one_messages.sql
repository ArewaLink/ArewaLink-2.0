-- ==============================================================================
-- Migration 005: Conversation Architecture & One-to-One Chat Foundation
-- ArewaLink 2.0 (Step 06)
-- ==============================================================================

-- 1. Ensure conversation & message enums exist
DO $$ BEGIN
    CREATE TYPE conversation_type AS ENUM ('direct', 'group', 'channel');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE conversation_member_role AS ENUM ('owner', 'admin', 'member');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE message_type AS ENUM ('text', 'image', 'file', 'audio', 'system');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE message_status AS ENUM ('sending', 'sent', 'delivered', 'read', 'failed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Conversations Table with Direct Key Uniqueness
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type conversation_type DEFAULT 'direct' NOT NULL,
    title VARCHAR(100),
    avatar_url TEXT,
    created_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    direct_key VARCHAR(128),
    last_message_id UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Unique constraint on direct_key to guarantee zero duplicate 1-to-1 conversations between any two users
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_direct_key_unique 
    ON conversations (direct_key) 
    WHERE direct_key IS NOT NULL AND type = 'direct';

CREATE INDEX IF NOT EXISTS idx_conversations_type ON conversations(type);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_created_by ON conversations(created_by);

-- 3. Conversation Members Table (Extensible participant architecture)
CREATE TABLE IF NOT EXISTS conversation_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role conversation_member_role DEFAULT 'member' NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_read_message_id UUID,
    is_muted BOOLEAN DEFAULT false NOT NULL,
    UNIQUE(conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_members_user ON conversation_members(user_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_conv ON conversation_members(conversation_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_user_conv ON conversation_members(user_id, conversation_id);

-- 4. Messages Table with Idempotency & Chronological Indexing
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    type message_type DEFAULT 'text' NOT NULL,
    status message_status DEFAULT 'sent' NOT NULL,
    client_message_id VARCHAR(100),
    reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    is_edited BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Reverse chronological index for fast recent message retrieval & cursor pagination
CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_client_idempotency 
    ON messages(conversation_id, client_message_id) 
    WHERE client_message_id IS NOT NULL;

-- 5. Foreign key for last_message_id on conversations
DO $$ BEGIN
    ALTER TABLE conversations
    ADD CONSTRAINT fk_conversations_last_message
    FOREIGN KEY (last_message_id) REFERENCES messages(id) ON DELETE SET NULL;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
