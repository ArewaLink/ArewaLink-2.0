-- ============================================================================== 
-- Migration 045: Push Notifications, FCM/APNs & Deep-Link Routing
-- ArewaLink 2.0 (Step 49)
-- ============================================================================== 

ALTER TABLE IF EXISTS notifications
    ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(32) DEFAULT 'pending'
    CHECK (delivery_status IN ('pending','processing','delivered','failed','skipped','unavailable')),
    ADD COLUMN IF NOT EXISTS route TEXT,
    ADD COLUMN IF NOT EXISTS route_params JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS provider VARCHAR(32),
    ADD COLUMN IF NOT EXISTS provider_message_id VARCHAR(128);

CREATE TABLE IF NOT EXISTS push_delivery_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    notification_id UUID,
    device_token_id UUID,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    provider VARCHAR(32) NOT NULL CHECK (provider IN ('fcm','apns','web-push')),
    platform VARCHAR(32) NOT NULL CHECK (platform IN ('web','ios','android','desktop')),
    route TEXT,
    route_params JSONB DEFAULT '{}'::jsonb,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    delivery_state VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (delivery_state IN ('pending','processing','delivered','failed','skipped','unavailable')),
    status_code INT,
    reason TEXT,
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_push_delivery_audit_user ON push_delivery_audit(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_delivery_audit_notification ON push_delivery_audit(notification_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_delivery_audit_provider ON push_delivery_audit(provider, delivery_state, created_at DESC);

CREATE TABLE IF NOT EXISTS deep_link_routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    notification_id UUID,
    route TEXT NOT NULL,
    route_params JSONB DEFAULT '{}'::jsonb,
    entity_type VARCHAR(32),
    entity_id VARCHAR(128),
    fallback_route TEXT NOT NULL DEFAULT '/',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (user_id, notification_id)
);

CREATE INDEX IF NOT EXISTS idx_deep_link_routes_user ON deep_link_routes(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deep_link_routes_route ON deep_link_routes(route, created_at DESC);
