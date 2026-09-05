-- ==============================================================================
-- AREWALINK 2.0 — MIGRATION 004: PROFILE, ACCOUNT SETTINGS & PRIVACY FOUNDATION
-- ==============================================================================

-- 1. Account Deactivations Audit & State Table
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

-- 2. Account Deletion Requests (30-day compliance & grace period storage)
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

-- 3. Account Settings Table (User personalization & notification preferences)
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
