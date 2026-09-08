-- ==============================================================================
-- Migration 032: Professional Networking & Business Discovery Connections
-- ArewaLink 2.0 Step 37
-- ==============================================================================

-- 1. Networking Connection States Enum
DO $$ BEGIN
    CREATE TYPE networking_connection_state AS ENUM (
        'none',
        'requested',
        'pending',
        'connected',
        'rejected',
        'cancelled',
        'removed'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Networking Identity Type Enum
DO $$ BEGIN
    CREATE TYPE networking_identity_type AS ENUM (
        'professional',
        'vendor',
        'business',
        'all'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Professional Connections Table (Networking relationships separate from personal contacts)
CREATE TABLE IF NOT EXISTS professional_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    identity_type networking_identity_type DEFAULT 'all' NOT NULL,
    state networking_connection_state DEFAULT 'requested' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    responded_at TIMESTAMPTZ,
    CONSTRAINT check_no_self_networking CHECK (requester_id <> recipient_id),
    CONSTRAINT unique_networking_pair UNIQUE (requester_id, recipient_id, identity_type)
);

CREATE INDEX IF NOT EXISTS idx_professional_connections_requester ON professional_connections(requester_id);
CREATE INDEX IF NOT EXISTS idx_professional_connections_recipient ON professional_connections(recipient_id);
CREATE INDEX IF NOT EXISTS idx_professional_connections_state ON professional_connections(state);
CREATE INDEX IF NOT EXISTS idx_professional_connections_pair ON professional_connections(requester_id, recipient_id);
CREATE INDEX IF NOT EXISTS idx_professional_connections_created ON professional_connections(created_at DESC);
