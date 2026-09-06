-- ==============================================================================
-- Migration 012: Ephemeral Status / Stories Foundation (Step 13)
-- ============================================================================

CREATE TABLE IF NOT EXISTS statuses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    content_type VARCHAR(16) NOT NULL CHECK (content_type IN ('text', 'image', 'video')),
    text_content TEXT,
    attachment_id UUID REFERENCES attachments(id) ON DELETE SET NULL,
    lifecycle VARCHAR(16) NOT NULL DEFAULT 'draft' CHECK (lifecycle IN ('draft', 'published', 'active', 'expired', 'deleted')),
    visibility VARCHAR(32) NOT NULL DEFAULT 'my_connections',
    allowed_user_ids UUID[] NOT NULL DEFAULT '{}',
    excluded_user_ids UUID[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS status_views (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status_id UUID NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
    viewer_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    viewed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(status_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS status_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status_id UUID NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reaction VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(status_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_statuses_owner_created ON statuses(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_statuses_active_expiry ON statuses(lifecycle, expires_at);
CREATE INDEX IF NOT EXISTS idx_statuses_expires_at ON statuses(expires_at);
CREATE INDEX IF NOT EXISTS idx_status_views_status_viewed ON status_views(status_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_status_views_viewer ON status_views(viewer_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_status_reactions_status ON status_reactions(status_id, created_at DESC);