-- ==============================================================================
-- Migration 042: Notification Intelligence & Preference Optimization
-- ArewaLink 2.0 (Step 46)
-- ==============================================================================

-- 1. Extend notification_preferences with Step 46 fields
ALTER TABLE IF EXISTS notification_preferences
    ADD COLUMN IF NOT EXISTS frequency VARCHAR(32) DEFAULT 'immediate' NOT NULL,
    ADD COLUMN IF NOT EXISTS delivery_channels JSONB DEFAULT '{"in_app": true, "push": true, "email": false, "sms": false}'::jsonb NOT NULL;

ALTER TABLE IF EXISTS notification_preferences
    ADD CONSTRAINT chk_notification_preferences_frequency
    CHECK (frequency IN ('immediate', 'reduced', 'digest'));

-- 2. Create a durable notification event log for idempotent intelligence and future auditability
CREATE TABLE IF NOT EXISTS notification_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    notification_id UUID REFERENCES notifications(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL,
    category VARCHAR(32) NOT NULL,
    priority VARCHAR(16) DEFAULT 'normal' NOT NULL,
    idempotency_key TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    occurred_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_events_user_idempotency_key
    ON notification_events(user_id, idempotency_key);

CREATE INDEX IF NOT EXISTS idx_notification_events_user_occurred_at
    ON notification_events(user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_notification_events_category
    ON notification_events(category);

CREATE INDEX IF NOT EXISTS idx_notification_events_priority
    ON notification_events(priority);
