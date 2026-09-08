-- ============================================================================
-- Migration 028: Abuse prevention events and atomic rate-limit buckets
-- ============================================================================

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    bucket_key VARCHAR(512) PRIMARY KEY,
    policy_id VARCHAR(100) NOT NULL,
    window_started_at TIMESTAMPTZ NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS abuse_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_id VARCHAR(100) NOT NULL,
    decision VARCHAR(20) NOT NULL CHECK (decision IN ('allowed', 'rate_limited', 'penalized')),
    account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    device_id VARCHAR(100),
    session_id UUID REFERENCES device_sessions(id) ON DELETE SET NULL,
    ip_address INET,
    resource_id VARCHAR(255),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_abuse_events_account_time ON abuse_events(account_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_abuse_events_policy_time ON abuse_events(policy_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_expiry ON rate_limit_buckets(window_started_at, updated_at);

CREATE OR REPLACE FUNCTION consume_rate_limit_bucket(
    requested_bucket_key VARCHAR(512),
    requested_policy_id VARCHAR(100),
    requested_window_started_at TIMESTAMPTZ,
    max_requests INTEGER,
    window_seconds INTEGER,
    now_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
)
RETURNS TABLE (allowed BOOLEAN, request_count INTEGER, retry_after_seconds INTEGER)
LANGUAGE SQL
AS $$
    INSERT INTO rate_limit_buckets(bucket_key, policy_id, window_started_at, request_count, updated_at)
    VALUES (requested_bucket_key, requested_policy_id, requested_window_started_at, 1, now_at)
    ON CONFLICT (bucket_key) DO UPDATE
      SET request_count = CASE WHEN rate_limit_buckets.window_started_at < requested_window_started_at THEN 1 ELSE rate_limit_buckets.request_count + 1 END,
          window_started_at = CASE WHEN rate_limit_buckets.window_started_at < requested_window_started_at THEN requested_window_started_at ELSE rate_limit_buckets.window_started_at END,
          updated_at = now_at
    RETURNING request_count <= max_requests, request_count, GREATEST(0, EXTRACT(EPOCH FROM (window_started_at + (window_seconds * INTERVAL '1 second') - now_at))::INTEGER);
$$;