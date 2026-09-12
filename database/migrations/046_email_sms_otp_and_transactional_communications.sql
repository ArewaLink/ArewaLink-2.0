-- ============================================================================== 
-- Migration 046: Email, SMS, OTP & Transactional Communications
-- ArewaLink 2.0 (Step 50)
-- ============================================================================== 

CREATE TABLE IF NOT EXISTS transactional_communications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    channel VARCHAR(16) NOT NULL CHECK (channel IN ('email','sms')),
    communication_type VARCHAR(48) NOT NULL CHECK (communication_type IN ('account_verification','login_verification','password_reset','security_notification','transactional_account_message')),
    destination VARCHAR(255) NOT NULL,
    subject VARCHAR(255),
    body TEXT NOT NULL,
    template_id VARCHAR(128) NOT NULL,
    template_variables JSONB NOT NULL DEFAULT '{}'::jsonb,
    delivery_status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending','processing','sent','delivered','failed','skipped','unavailable','expired')),
    provider VARCHAR(64),
    provider_reference VARCHAR(255),
    idempotency_key VARCHAR(255) NOT NULL,
    failure_code VARCHAR(64),
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_transactional_communications_user ON transactional_communications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactional_communications_status ON transactional_communications(delivery_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactional_communications_destination ON transactional_communications(channel, destination, created_at DESC);

CREATE TABLE IF NOT EXISTS otp_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    purpose VARCHAR(32) NOT NULL CHECK (purpose IN ('account_verification','login_verification','password_reset','security_confirmation')),
    channel VARCHAR(16) NOT NULL CHECK (channel IN ('email','sms')),
    destination VARCHAR(255) NOT NULL,
    code_hash VARCHAR(128) NOT NULL,
    salt VARCHAR(128) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    max_attempts INT NOT NULL DEFAULT 5 CHECK (max_attempts > 0 AND max_attempts <= 10),
    attempts INT NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= max_attempts),
    consumed_at TIMESTAMPTZ,
    invalidated_at TIMESTAMPTZ,
    communication_id UUID NOT NULL REFERENCES transactional_communications(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_user_purpose ON otp_challenges(user_id, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_challenges_expiry ON otp_challenges(expires_at) WHERE consumed_at IS NULL AND invalidated_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_otp_challenges_communication ON otp_challenges(communication_id);
