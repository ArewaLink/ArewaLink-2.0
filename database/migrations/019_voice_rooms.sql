-- ============================================================================
-- Migration 019: Voice rooms and group calling expansion
-- ============================================================================

CREATE TABLE IF NOT EXISTS voice_rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    title VARCHAR(120),
    room_type VARCHAR(16) NOT NULL CHECK (room_type IN ('voice', 'video')),
    status VARCHAR(16) NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'active', 'ended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    CONSTRAINT voice_rooms_title_length CHECK (title IS NULL OR char_length(title) BETWEEN 1 AND 120)
);

CREATE TABLE IF NOT EXISTS voice_room_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES voice_rooms(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    role VARCHAR(16) NOT NULL DEFAULT 'participant' CHECK (role IN ('host', 'moderator', 'participant')),
    state VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'left', 'removed')),
    device_ids TEXT[] NOT NULL DEFAULT '{}',
    session_ids TEXT[] NOT NULL DEFAULT '{}',
    is_muted BOOLEAN NOT NULL DEFAULT false,
    is_video_off BOOLEAN NOT NULL DEFAULT true,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMPTZ,
    UNIQUE(room_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_voice_rooms_conversation_status
    ON voice_rooms(conversation_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_rooms_owner_status
    ON voice_rooms(owner_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_room_participants_room_state
    ON voice_room_participants(room_id, state);
CREATE INDEX IF NOT EXISTS idx_voice_room_participants_account
    ON voice_room_participants(account_id, state);
