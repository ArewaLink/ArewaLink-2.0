-- ============================================================================
-- Migration 015: Broadcast Channels & Subscriber Distribution (Step 16)
-- ============================================================================

CREATE TABLE IF NOT EXISTS broadcast_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(80) UNIQUE NOT NULL,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500),
    avatar_url TEXT,
    visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
    status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS channel_subscriptions (
    channel_id UUID NOT NULL REFERENCES broadcast_channels(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    state VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'unsubscribed')),
    subscribed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_read_publication_id UUID,
    PRIMARY KEY (channel_id, account_id)
);

CREATE TABLE IF NOT EXISTS channel_publications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES broadcast_channels(id) ON DELETE CASCADE,
    publisher_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    content TEXT NOT NULL,
    attachment_ids UUID[] NOT NULL DEFAULT '{}',
    status VARCHAR(16) NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'deleted')),
    client_publication_id VARCHAR(128),
    published_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (channel_id, client_publication_id)
);

CREATE INDEX IF NOT EXISTS idx_broadcast_channels_owner ON broadcast_channels(owner_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_channels_discovery ON broadcast_channels(status, visibility, LOWER(name));
CREATE INDEX IF NOT EXISTS idx_channel_subscriptions_channel ON channel_subscriptions(channel_id, state, subscribed_at DESC);
CREATE INDEX IF NOT EXISTS idx_channel_subscriptions_account ON channel_subscriptions(account_id, state, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_channel_publications_channel_order ON channel_publications(channel_id, published_at DESC, id DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS idx_channel_publications_publisher ON channel_publications(publisher_id, published_at DESC);