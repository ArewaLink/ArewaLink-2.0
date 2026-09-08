-- ============================================================================
-- Migration 026: Public device cryptographic key bundle lifecycle
-- Private key material is generated and retained by clients only.
-- ============================================================================

CREATE TABLE IF NOT EXISTS device_key_bundles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    device_id VARCHAR(100) NOT NULL,
    session_id UUID NOT NULL REFERENCES device_sessions(id) ON DELETE CASCADE,
    identity_key JSONB NOT NULL,
    signed_pre_key JSONB NOT NULL,
    version INTEGER NOT NULL CHECK (version > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMPTZ,
    CONSTRAINT device_key_bundles_identity_public_only CHECK (NOT (identity_key ?| ARRAY['privateKey', 'private_key', 'secretKey', 'secret_key'])),
    CONSTRAINT device_key_bundles_signed_public_only CHECK (NOT (signed_pre_key ?| ARRAY['privateKey', 'private_key', 'secretKey', 'secret_key'])),
    UNIQUE(user_id, device_id, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_device_key_bundles_active_device ON device_key_bundles(user_id, device_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_device_key_bundles_user ON device_key_bundles(user_id);

CREATE TABLE IF NOT EXISTS device_one_time_pre_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bundle_id UUID NOT NULL REFERENCES device_key_bundles(id) ON DELETE CASCADE,
    pre_key_id VARCHAR(150) NOT NULL,
    algorithm VARCHAR(20) NOT NULL CHECK (algorithm IN ('x25519', 'ed25519')),
    public_key TEXT NOT NULL,
    fingerprint VARCHAR(255) NOT NULL,
    state VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'consumed', 'revoked')),
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(bundle_id, pre_key_id),
    CONSTRAINT device_one_time_pre_keys_consumed_at_check CHECK ((state = 'consumed' AND consumed_at IS NOT NULL) OR (state <> 'consumed' AND consumed_at IS NULL)),
    CONSTRAINT device_one_time_pre_keys_public_only CHECK (public_key <> '' AND fingerprint <> '')
);

CREATE INDEX IF NOT EXISTS idx_device_one_time_pre_keys_active
    ON device_one_time_pre_keys(bundle_id, pre_key_id) WHERE state = 'active';

CREATE OR REPLACE FUNCTION consume_device_one_time_pre_key(
    requested_user_id UUID,
    requested_device_id VARCHAR(100),
    requested_session_id UUID,
    requested_pre_key_id VARCHAR(150)
)
RETURNS TABLE (pre_key_id VARCHAR(150), algorithm VARCHAR(20), public_key TEXT, fingerprint VARCHAR(255), consumed_at TIMESTAMPTZ)
LANGUAGE SQL
AS $$
    UPDATE device_one_time_pre_keys AS key
    SET state = 'consumed', consumed_at = CURRENT_TIMESTAMP
    FROM device_key_bundles AS bundle
    WHERE key.bundle_id = bundle.id
      AND bundle.user_id = requested_user_id
      AND bundle.device_id = requested_device_id
      AND bundle.session_id = requested_session_id
      AND bundle.status = 'active'
      AND key.pre_key_id = requested_pre_key_id
      AND key.state = 'active'
    RETURNING key.pre_key_id, key.algorithm, key.public_key, key.fingerprint, key.consumed_at;
$$;