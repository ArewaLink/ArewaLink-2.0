-- ============================================================================
-- Migration 027: Device trust, session security, security events & recovery
-- Secrets are represented only by hashes; no tokens or private keys are stored.
-- ============================================================================

CREATE TABLE IF NOT EXISTS device_security_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    device_id VARCHAR(100) NOT NULL,
    device_name VARCHAR(100) NOT NULL,
    platform VARCHAR(30) NOT NULL,
    trust_state VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (trust_state IN ('pending', 'trusted', 'revoked')),
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMPTZ,
    last_security_event VARCHAR(64),
    UNIQUE(user_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_device_security_records_user ON device_security_records(user_id);
CREATE INDEX IF NOT EXISTS idx_device_security_records_state ON device_security_records(user_id, trust_state);

CREATE TABLE IF NOT EXISTS security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    device_id VARCHAR(100),
    session_id UUID REFERENCES device_sessions(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT security_events_metadata_public_only CHECK (NOT (metadata ?| ARRAY['password', 'passwordHash', 'refreshToken', 'accessToken', 'token', 'secret', 'privateKey']))
);

CREATE INDEX IF NOT EXISTS idx_security_events_user_time ON security_events(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_device_time ON security_events(user_id, device_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS recovery_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    state VARCHAR(32) NOT NULL CHECK (state IN ('requested', 'verification_pending', 'completed', 'expired', 'revoked')),
    token_hash VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    CONSTRAINT recovery_requests_completion_consistency CHECK ((state = 'completed' AND completed_at IS NOT NULL) OR (state <> 'completed' AND completed_at IS NULL)),
    CONSTRAINT recovery_requests_revocation_consistency CHECK ((state = 'revoked' AND revoked_at IS NOT NULL) OR (state <> 'revoked' AND revoked_at IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_recovery_requests_expiry ON recovery_requests(state, expires_at);
CREATE INDEX IF NOT EXISTS idx_recovery_requests_user ON recovery_requests(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_recovery_requests_active_user
    ON recovery_requests(user_id) WHERE state IN ('requested', 'verification_pending');