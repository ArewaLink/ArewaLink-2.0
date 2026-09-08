-- ============================================================================
-- Migration 030: Administrative permissions and immutable audit events
-- ============================================================================

CREATE TABLE IF NOT EXISTS admin_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    admin_role VARCHAR(32) NOT NULL,
    permission VARCHAR(64) NOT NULL,
    action VARCHAR(128) NOT NULL,
    target_type VARCHAR(64),
    target_id VARCHAR(255),
    outcome VARCHAR(16) NOT NULL CHECK (outcome IN ('allowed', 'denied', 'failed')),
    reason TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_events_time ON admin_audit_events(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_events_admin_time ON admin_audit_events(admin_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_events_target ON admin_audit_events(target_type, target_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION prevent_admin_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'admin audit events are append-only';
END;
$$;

DROP TRIGGER IF EXISTS admin_audit_events_immutable ON admin_audit_events;
CREATE TRIGGER admin_audit_events_immutable
    BEFORE UPDATE OR DELETE ON admin_audit_events
    FOR EACH ROW EXECUTE FUNCTION prevent_admin_audit_mutation();