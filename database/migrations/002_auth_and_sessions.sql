-- ==============================================================================
-- Migration 002: Authentication, Accounts, Device Sessions & Profiles
-- ArewaLink 2.0 Step 03
-- ==============================================================================

-- 1. Account Status Enum
DO $$ BEGIN
    CREATE TYPE account_status AS ENUM ('active', 'suspended', 'pending_verification', 'deactivated');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Device Platform Enum
DO $$ BEGIN
    CREATE TYPE device_platform AS ENUM ('web', 'ios', 'android', 'desktop');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Accounts Table (Strict credential isolation & authentication state)
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE,
    handle VARCHAR(30) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    password_salt VARCHAR(64) NOT NULL,
    status account_status DEFAULT 'active' NOT NULL,
    role user_role DEFAULT 'user' NOT NULL,
    is_verified BOOLEAN DEFAULT false NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_phone ON accounts(phone_number);
CREATE INDEX IF NOT EXISTS idx_accounts_email ON accounts(email);
CREATE INDEX IF NOT EXISTS idx_accounts_handle ON accounts(handle);
CREATE INDEX IF NOT EXISTS idx_accounts_status ON accounts(status);

-- 4. Profiles Table (Public & customizable user identity)
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    full_name VARCHAR(100) NOT NULL,
    bio VARCHAR(300),
    status_message VARCHAR(160),
    avatar_url TEXT,
    privacy_settings JSONB DEFAULT '{
        "phoneNumberVisibility": "contacts",
        "lastSeenVisibility": "everyone",
        "onlineStatusVisibility": "everyone",
        "readReceiptsEnabled": true
    }'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_full_name ON profiles(full_name);

-- 5. Device Sessions Table (Multi-device tracking, token lifecycle & revocation)
CREATE TABLE IF NOT EXISTS device_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    device_id VARCHAR(100) NOT NULL,
    device_name VARCHAR(100) NOT NULL,
    platform device_platform DEFAULT 'web' NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    user_agent TEXT,
    refresh_token_hash VARCHAR(255) NOT NULL,
    is_revoked BOOLEAN DEFAULT false NOT NULL,
    last_active_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON device_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_device_id ON device_sessions(user_id, device_id);
CREATE INDEX IF NOT EXISTS idx_sessions_refresh_token ON device_sessions(refresh_token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON device_sessions(user_id, is_revoked, expires_at);
