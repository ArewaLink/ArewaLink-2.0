-- ==============================================================================
-- Migration 010: Notifications, Alert Center & Device Token Delivery Foundation
-- ArewaLink 2.0 (Step 11)
-- ==============================================================================

-- 1. Persistent Notifications Table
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

-- 2. Notification Preferences & Quiet Hours Configuration Table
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

-- 3. Mobile & Web Push Device Tokens Lifecycle Table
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

-- 4. High-Performance Query & Filter Indexes
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created ON notifications(recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread ON notifications(recipient_id) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_notifications_category ON notifications(recipient_id, category);
CREATE INDEX IF NOT EXISTS idx_notifications_priority ON notifications(priority);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON device_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_device_tokens_active ON device_tokens(is_active);
CREATE INDEX IF NOT EXISTS idx_notification_preferences_user ON notification_preferences(user_id);
