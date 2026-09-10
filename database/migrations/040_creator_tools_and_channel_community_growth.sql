-- ============================================================================
-- Migration 040: Creator Tools & Channel / Community Growth
-- ArewaLink 2.0 Canonical Step 44
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE creator_profile_status AS ENUM ('active', 'paused', 'suspended', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_verification_state AS ENUM ('unverified', 'pending', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_status AS ENUM ('draft', 'active', 'paused', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_visibility AS ENUM ('public', 'private');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_membership_status AS ENUM ('active', 'pending', 'muted', 'banned', 'left');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_role AS ENUM ('owner', 'admin', 'moderator', 'member');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_post_type AS ENUM ('text', 'image', 'video', 'link');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_post_status AS ENUM ('draft', 'published', 'hidden', 'deleted');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
    CREATE TYPE creator_channel_event_type AS ENUM ('creator_created', 'creator_status_changed', 'channel_created', 'channel_activated', 'channel_paused', 'channel_archived', 'member_joined', 'member_left', 'member_banned', 'member_role_changed', 'post_created', 'post_published', 'post_hidden');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS creator_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 120),
    handle TEXT NOT NULL UNIQUE CHECK (handle = lower(handle) AND handle ~ '^[a-z0-9_]{3,40}$'),
    bio TEXT,
    avatar_url TEXT,
    cover_url TEXT,
    category TEXT,
    status creator_profile_status NOT NULL DEFAULT 'active',
    verification_state creator_verification_state NOT NULL DEFAULT 'unverified',
    discovery_enabled BOOLEAN NOT NULL DEFAULT true,
    discovery_metadata JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (jsonb_typeof(discovery_metadata) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    creator_profile_id UUID REFERENCES creator_profiles(id) ON DELETE SET NULL,
    name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    handle TEXT UNIQUE CHECK (handle IS NULL OR (handle = lower(handle) AND handle ~ '^[a-z0-9_]{3,40}$')),
    description TEXT,
    avatar_url TEXT,
    cover_url TEXT,
    category TEXT,
    status creator_channel_status NOT NULL DEFAULT 'draft',
    visibility creator_channel_visibility NOT NULL DEFAULT 'public',
    discovery_enabled BOOLEAN NOT NULL DEFAULT true,
    member_count INTEGER NOT NULL DEFAULT 0 CHECK (member_count >= 0),
    growth_configuration JSONB NOT NULL DEFAULT '{"allowNewMembers":true,"requireApproval":false,"allowMemberPosts":true,"allowMemberInvites":false}'::JSONB,
    moderation_configuration JSONB NOT NULL DEFAULT '{"requirePostApproval":false,"allowComments":true,"allowMediaPosts":true}'::JSONB,
    discovery_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS channel_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role creator_channel_role NOT NULL DEFAULT 'member',
    status creator_channel_membership_status NOT NULL DEFAULT 'active',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (channel_id, user_id)
);

CREATE TABLE IF NOT EXISTS channel_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    author_user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    content_type creator_channel_post_type NOT NULL,
    text_content TEXT,
    media_url TEXT,
    status creator_channel_post_status NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (content_type <> 'text' OR length(btrim(COALESCE(text_content, ''))) > 0)
);

CREATE TABLE IF NOT EXISTS creator_channel_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID REFERENCES channels(id) ON DELETE CASCADE,
    creator_profile_id UUID REFERENCES creator_profiles(id) ON DELETE CASCADE,
    event_type creator_channel_event_type NOT NULL,
    actor_user_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    target_user_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    previous_state TEXT,
    new_state TEXT,
    idempotency_key TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (channel_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_creator_profiles_discovery ON creator_profiles(status, discovery_enabled, category);
CREATE INDEX IF NOT EXISTS idx_channels_owner_status ON channels(owner_user_id, status);
CREATE INDEX IF NOT EXISTS idx_channels_discovery ON channels(status, visibility, discovery_enabled, category);
CREATE INDEX IF NOT EXISTS idx_channel_memberships_channel_status ON channel_memberships(channel_id, status, role);
CREATE INDEX IF NOT EXISTS idx_channel_memberships_user_status ON channel_memberships(user_id, status);
CREATE INDEX IF NOT EXISTS idx_channel_posts_channel_created ON channel_posts(channel_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_creator_channel_events_channel_time ON creator_channel_events(channel_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION prevent_invalid_creator_profile_transition() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'active' AND NEW.status NOT IN ('active', 'paused', 'suspended', 'archived') OR
       OLD.status = 'paused' AND NEW.status NOT IN ('paused', 'active', 'suspended', 'archived') OR
       OLD.status = 'suspended' AND NEW.status NOT IN ('suspended', 'active', 'archived') OR
       OLD.status = 'archived' AND NEW.status <> 'archived' THEN
        RAISE EXCEPTION 'INVALID_CREATOR_PROFILE_TRANSITION';
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS creator_profile_status_transition ON creator_profiles;
CREATE TRIGGER creator_profile_status_transition BEFORE UPDATE OF status ON creator_profiles FOR EACH ROW EXECUTE FUNCTION prevent_invalid_creator_profile_transition();

CREATE OR REPLACE FUNCTION prevent_invalid_creator_channel_transition() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'active', 'archived') OR
       OLD.status = 'active' AND NEW.status NOT IN ('active', 'paused', 'archived') OR
       OLD.status = 'paused' AND NEW.status NOT IN ('paused', 'active', 'archived') OR
       OLD.status = 'archived' AND NEW.status <> 'archived' THEN
        RAISE EXCEPTION 'INVALID_CREATOR_CHANNEL_TRANSITION';
    END IF;
    RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS creator_channel_status_transition ON channels;
CREATE TRIGGER creator_channel_status_transition BEFORE UPDATE OF status ON channels FOR EACH ROW EXECUTE FUNCTION prevent_invalid_creator_channel_transition();
