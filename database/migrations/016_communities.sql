-- ============================================================================
-- Migration 016: Communities & Federated Groups (Step 17)
-- ============================================================================

CREATE TABLE IF NOT EXISTS communities (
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

CREATE TABLE IF NOT EXISTS community_members (
    community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    state VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'left', 'removed')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (community_id, account_id)
);

CREATE TABLE IF NOT EXISTS community_groups (
    community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    state VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'removed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (community_id, conversation_id)
);

CREATE INDEX IF NOT EXISTS idx_communities_owner ON communities(owner_id);
CREATE INDEX IF NOT EXISTS idx_communities_discovery ON communities(status, visibility, LOWER(name));
CREATE INDEX IF NOT EXISTS idx_community_members_community ON community_members(community_id, state, joined_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_members_account ON community_members(account_id, state, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_groups_community ON community_groups(community_id, state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_groups_conversation ON community_groups(conversation_id, state);