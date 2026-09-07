-- ============================================================================
-- Migration 017: Community Roles, Governance & Moderation (Step 18)
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'community_role') THEN
        CREATE TYPE community_role AS ENUM ('owner', 'admin', 'moderator', 'member');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'community_moderation_state') THEN
        CREATE TYPE community_moderation_state AS ENUM ('active', 'muted', 'suspended', 'removed');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'community_moderation_action') THEN
        CREATE TYPE community_moderation_action AS ENUM ('mute', 'unmute', 'suspend', 'unsuspend', 'remove', 'reinstate');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'community_governance_scope') THEN
        CREATE TYPE community_governance_scope AS ENUM ('owner', 'owner_admin', 'owner_admin_moderator');
    END IF;
END $$;

ALTER TABLE community_members
    ADD COLUMN IF NOT EXISTS role community_role NOT NULL DEFAULT 'member',
    ADD COLUMN IF NOT EXISTS moderation_state community_moderation_state NOT NULL DEFAULT 'active';

UPDATE community_members
SET role = 'member'
WHERE role IS NULL;

UPDATE community_members
SET moderation_state = 'active'
WHERE moderation_state IS NULL;

CREATE TABLE IF NOT EXISTS community_governance (
    community_id UUID PRIMARY KEY REFERENCES communities(id) ON DELETE CASCADE,
    who_may_moderate community_governance_scope NOT NULL DEFAULT 'owner_admin_moderator',
    moderators_may_remove_members BOOLEAN NOT NULL DEFAULT false,
    admins_may_manage_moderators BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO community_governance (community_id, who_may_moderate, moderators_may_remove_members, admins_may_manage_moderators)
SELECT c.id, 'owner_admin_moderator', false, true
FROM communities c
LEFT JOIN community_governance cg ON cg.community_id = c.id
WHERE cg.community_id IS NULL
ON CONFLICT (community_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS community_moderation_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
    actor_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    target_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    action community_moderation_action NOT NULL,
    reason TEXT,
    previous_state community_moderation_state NOT NULL,
    resulting_state community_moderation_state NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_community_members_role ON community_members(community_id, role, state);
CREATE INDEX IF NOT EXISTS idx_community_members_moderation ON community_members(community_id, moderation_state, state);
CREATE INDEX IF NOT EXISTS idx_community_governance_community ON community_governance(community_id);
CREATE INDEX IF NOT EXISTS idx_community_moderation_audit_community ON community_moderation_audit(community_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_moderation_audit_target ON community_moderation_audit(target_account_id, created_at DESC);
