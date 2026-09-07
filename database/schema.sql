-- ==============================================================================
-- AREWALINK 2.0 — INITIAL DATABASE FOUNDATION SCHEMA (PostgreSQL 16+)
-- ==============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum Types
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('user', 'moderator', 'admin', 'super_admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE account_status AS ENUM ('active', 'suspended', 'pending_verification', 'deactivated');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE device_platform AS ENUM ('web', 'ios', 'android', 'desktop');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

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
    CREATE TYPE message_type AS ENUM ('text', 'image', 'video', 'audio', 'document', 'file', 'system');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE attachment_status AS ENUM (
        'initializing',
        'uploading',
        'uploaded',
        'processing',
        'ready',
        'failed',
        'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE media_category AS ENUM (
        'image',
        'video',
        'audio',
        'document',
        'file',
        'avatar'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE message_status AS ENUM ('sending', 'sent', 'delivered', 'read', 'failed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 1. Accounts Table (Strict credential isolation & authentication state)
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    handle VARCHAR(30) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    password_salt VARCHAR(64) NOT NULL,
    status account_status DEFAULT 'active' NOT NULL,
    role user_role DEFAULT 'user' NOT NULL,
    is_verified BOOLEAN DEFAULT false NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_phone ON accounts(phone_number);
CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
CREATE INDEX IF NOT EXISTS idx_accounts_handle ON accounts(handle);
CREATE INDEX IF NOT EXISTS idx_accounts_status ON accounts(status);

-- 2. Profiles Table (Public & customizable user identity)
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    full_name VARCHAR(100) NOT NULL,
    bio VARCHAR(300),
    status_message VARCHAR(160),
    avatar_url TEXT,
    privacy_settings JSONB DEFAULT '{
        "phoneNumberVisibility": "contacts",
        "lastSeenVisibility": "everyone",
        "onlineStatusVisibility": "everyone",
        "readReceiptsEnabled": true
    }'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_full_name ON profiles(full_name);

-- 3. Device Sessions Table (Multi-device tracking, token lifecycle & revocation)
CREATE TABLE IF NOT EXISTS device_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    device_id VARCHAR(100) NOT NULL,
    device_name VARCHAR(100) NOT NULL,
    platform device_platform DEFAULT 'web' NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    user_agent TEXT,
    refresh_token_hash VARCHAR(255) NOT NULL,
    is_revoked BOOLEAN DEFAULT false NOT NULL,
    last_active_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON device_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_device_id ON device_sessions(user_id, device_id);
CREATE INDEX IF NOT EXISTS idx_sessions_refresh_token ON device_sessions(refresh_token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON device_sessions(user_id, is_revoked, expires_at);

-- 4. Users Table (Legacy Compatibility Storage)
-- The canonical identity root is accounts. This table is retained for
-- compatibility only and is not referenced by current-domain foreign keys.
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    avatar_url TEXT,
    status_message VARCHAR(160),
    role user_role DEFAULT 'user' NOT NULL,
    is_verified BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_number);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 2. Conversations Table
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type conversation_type DEFAULT 'direct' NOT NULL,
    title VARCHAR(100),
    description VARCHAR(500),
    avatar_url TEXT,
    created_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    owner_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    direct_key VARCHAR(128),
    status VARCHAR(30) DEFAULT 'active' NOT NULL,
    settings JSONB DEFAULT '{"onlyAdminsCanPost": false, "onlyAdminsCanInvite": false, "onlyAdminsCanEditInfo": false}'::jsonb NOT NULL,
    last_message_id UUID,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_conversations_type ON conversations(type);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_owner ON conversations(owner_id);
CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);

-- 3. Conversation Members Table
CREATE TABLE IF NOT EXISTS conversation_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role conversation_member_role DEFAULT 'member' NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    left_at TIMESTAMPTZ,
    status VARCHAR(30) DEFAULT 'active' NOT NULL,
    invited_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    last_read_message_id UUID,
    is_muted BOOLEAN DEFAULT false NOT NULL,
    UNIQUE(conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_members_user ON conversation_members(user_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_conv ON conversation_members(conversation_id);
CREATE INDEX IF NOT EXISTS idx_conv_members_status ON conversation_members(conversation_id, status);
CREATE INDEX IF NOT EXISTS idx_conv_members_role ON conversation_members(conversation_id, role);

-- 4. Messages Table
CREATE TABLE IF NOT EXISTS messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    type message_type DEFAULT 'text' NOT NULL,
    status message_status DEFAULT 'sent' NOT NULL,
    client_message_id VARCHAR(100),
    reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    is_edited BOOLEAN DEFAULT false NOT NULL,
    edited_at TIMESTAMPTZ,
    is_deleted BOOLEAN DEFAULT false NOT NULL,
    deleted_at TIMESTAMPTZ,
    deleted_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    deleted_for UUID[] DEFAULT '{}' NOT NULL,
    is_forwarded BOOLEAN DEFAULT false NOT NULL,
    forwarded_from_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_deleted ON messages(is_deleted);
CREATE INDEX IF NOT EXISTS idx_messages_forwarded ON messages(is_forwarded);
CREATE INDEX IF NOT EXISTS idx_messages_reply_to ON messages(reply_to_id);

-- 5. Audit Logs Table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id VARCHAR(100),
    ip_address INET,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- 6. Relationships Table (Step 05 Contacts & Relationship State Machine)
CREATE TABLE IF NOT EXISTS relationships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    addressee_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    status VARCHAR(30) DEFAULT 'pending' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT check_no_self_relationship CHECK (requester_id <> addressee_id),
    CONSTRAINT unique_user_pair UNIQUE (requester_id, addressee_id)
);

CREATE INDEX IF NOT EXISTS idx_relationships_requester ON relationships(requester_id);
CREATE INDEX IF NOT EXISTS idx_relationships_addressee ON relationships(addressee_id);
CREATE INDEX IF NOT EXISTS idx_relationships_status ON relationships(status);
CREATE INDEX IF NOT EXISTS idx_relationships_pair ON relationships(requester_id, addressee_id);

-- 7. User Blocks Table (Step 05 Bidirectional Shielding)
CREATE TABLE IF NOT EXISTS user_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    blocker_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    blocked_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reason VARCHAR(200),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT check_no_self_block CHECK (blocker_id <> blocked_id),
    CONSTRAINT unique_block_pair UNIQUE (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON user_blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON user_blocks(blocked_id);
CREATE INDEX IF NOT EXISTS idx_blocks_pair ON user_blocks(blocker_id, blocked_id);

-- 8. User Reports Table (Step 05 Community Safety & Moderation Storage)
CREATE TABLE IF NOT EXISTS user_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reported_user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL,
    explanation VARCHAR(500),
    status VARCHAR(30) DEFAULT 'pending' NOT NULL,
    admin_notes TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT check_no_self_report CHECK (reporter_id <> reported_user_id)
);

CREATE INDEX IF NOT EXISTS idx_reports_reporter ON user_reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_reported_user ON user_reports(reported_user_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON user_reports(status);

-- 9. Account Deactivations Table (Step 04 Account Lifecycle)
CREATE TABLE IF NOT EXISTS account_deactivations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    status account_status DEFAULT 'deactivated' NOT NULL,
    reason TEXT,
    deactivated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    reactivated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_deactivations_user ON account_deactivations(user_id);
CREATE INDEX IF NOT EXISTS idx_deactivations_date ON account_deactivations(deactivated_at DESC);

-- 10. Account Deletion Requests Table (Step 04 30-day compliance & grace period storage)
CREATE TABLE IF NOT EXISTS account_deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    status account_status DEFAULT 'deactivated' NOT NULL,
    reason TEXT,
    requested_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    scheduled_deletion_date TIMESTAMPTZ NOT NULL,
    cancelled_at TIMESTAMPTZ,
    purged_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_deletion_requests_user ON account_deletion_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_deletion_requests_scheduled ON account_deletion_requests(scheduled_deletion_date);

-- 11. Account Settings Table (Step 04 Preferences & Personalization)
CREATE TABLE IF NOT EXISTS account_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    theme_preference VARCHAR(20) DEFAULT 'dark' NOT NULL,
    language_preference VARCHAR(20) DEFAULT 'en' NOT NULL,
    notifications_enabled BOOLEAN DEFAULT true NOT NULL,
    notification_sounds BOOLEAN DEFAULT true NOT NULL,
    message_previews BOOLEAN DEFAULT true NOT NULL,
    call_notifications BOOLEAN DEFAULT true NOT NULL,
    auto_download_media BOOLEAN DEFAULT true NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_account_settings_user ON account_settings(user_id);

-- 12. Attachments Table (Step 08 Media Messaging & Secure Upload Pipeline)
CREATE TABLE IF NOT EXISTS attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    original_filename VARCHAR(255) NOT NULL,
    sanitized_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    media_category media_category NOT NULL,
    file_extension VARCHAR(20) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    storage_key VARCHAR(512) NOT NULL,
    storage_driver VARCHAR(32) DEFAULT 'local' NOT NULL,
    upload_status attachment_status DEFAULT 'initializing' NOT NULL,
    processing_status VARCHAR(64) DEFAULT 'completed' NOT NULL,
    width INT,
    height INT,
    duration_seconds INT,
    thumbnail_url TEXT,
    thumbnail_storage_key VARCHAR(512),
    checksum_sha256 VARCHAR(64),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_id);
CREATE INDEX IF NOT EXISTS idx_attachments_conversation ON attachments(conversation_id);
CREATE INDEX IF NOT EXISTS idx_attachments_message ON attachments(message_id);
CREATE INDEX IF NOT EXISTS idx_attachments_status ON attachments(upload_status);
CREATE INDEX IF NOT EXISTS idx_attachments_storage_key ON attachments(storage_key);
CREATE INDEX IF NOT EXISTS idx_attachments_created_at ON attachments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attachments_conv_category 
    ON attachments(conversation_id, media_category, created_at DESC) 
    WHERE deleted_at IS NULL;

-- 13. Message Reactions Table (Step 10 Advanced Message Interactions)
CREATE TABLE IF NOT EXISTS message_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    emoji VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE(message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_reactions_message ON message_reactions(message_id);
CREATE INDEX IF NOT EXISTS idx_reactions_user ON message_reactions(user_id);
CREATE INDEX IF NOT EXISTS idx_reactions_conversation ON message_reactions(conversation_id);

-- 14. Persistent Notifications Table (Step 11 Notifications & Alert Center)
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    actor_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    type VARCHAR(64) NOT NULL,
    category VARCHAR(32) NOT NULL,
    priority VARCHAR(16) DEFAULT 'normal' NOT NULL,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    target_entity_type VARCHAR(64),
    target_entity_id VARCHAR(128),
    is_read BOOLEAN DEFAULT false NOT NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created ON notifications(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread ON notifications(recipient_id) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_notifications_category ON notifications(recipient_id, category);
CREATE INDEX IF NOT EXISTS idx_notifications_priority ON notifications(priority);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);

-- 15. Notification Preferences Table (Step 11 Notifications & Quiet Hours)
CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    messages BOOLEAN DEFAULT true NOT NULL,
    groups BOOLEAN DEFAULT true NOT NULL,
    calls BOOLEAN DEFAULT true NOT NULL,
    mentions BOOLEAN DEFAULT true NOT NULL,
    connections BOOLEAN DEFAULT true NOT NULL,
    reactions BOOLEAN DEFAULT true NOT NULL,
    security BOOLEAN DEFAULT true NOT NULL,
    sound BOOLEAN DEFAULT true NOT NULL,
    vibration BOOLEAN DEFAULT true NOT NULL,
    message_previews BOOLEAN DEFAULT true NOT NULL,
    quiet_hours_enabled BOOLEAN DEFAULT false NOT NULL,
    quiet_hours_start VARCHAR(8) DEFAULT '22:00' NOT NULL,
    quiet_hours_end VARCHAR(8) DEFAULT '07:00' NOT NULL,
    quiet_hours_timezone VARCHAR(64) DEFAULT 'UTC' NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_user ON notification_preferences(user_id);

-- 16. Device Push Tokens Table (Step 11 Device Token Delivery Foundation)
CREATE TABLE IF NOT EXISTS device_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    platform device_platform NOT NULL,
    token VARCHAR(512) NOT NULL,
    device_id VARCHAR(128),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    last_used_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE(user_id, token)
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON device_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_device_tokens_active ON device_tokens(is_active);

-- 17. Call Sessions Table (Step 12 Voice & Video Calling Foundation)
CREATE TABLE IF NOT EXISTS call_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
    caller_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    call_type VARCHAR(16) NOT NULL DEFAULT 'audio',
    status VARCHAR(32) NOT NULL DEFAULT 'initiating',
    started_at TIMESTAMPTZ,
    answered_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER DEFAULT 0 NOT NULL,
    ended_reason VARCHAR(32),
    failure_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_call_sessions_caller ON call_sessions(caller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_recipient ON call_sessions(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_call_sessions_conversation ON call_sessions(conversation_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON call_sessions(status);
CREATE INDEX IF NOT EXISTS idx_call_sessions_created ON call_sessions(created_at DESC);

-- 18. Call Participants Table (Step 12 Media State & Join Tracking)
CREATE TABLE IF NOT EXISTS call_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id UUID NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL DEFAULT 'callee',
    is_muted BOOLEAN DEFAULT false NOT NULL,
    is_video_off BOOLEAN DEFAULT false NOT NULL,
    joined_at TIMESTAMPTZ,
    left_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE(call_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_call_participants_call ON call_participants(call_id);
CREATE INDEX IF NOT EXISTS idx_call_participants_user ON call_participants(user_id);




