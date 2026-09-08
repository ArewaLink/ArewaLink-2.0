-- ============================================================================
-- Migration 031: Professional, vendor, and business profile identity extensions
-- ============================================================================

CREATE TABLE IF NOT EXISTS professional_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    headline VARCHAR(160),
    occupation VARCHAR(120),
    company VARCHAR(160),
    skills TEXT[] NOT NULL DEFAULT '{}',
    professional_bio VARCHAR(1000),
    industry VARCHAR(120),
    experience_summary VARCHAR(1000),
    education_summary VARCHAR(1000),
    visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'contacts', 'private')),
    verification_state VARCHAR(16) NOT NULL DEFAULT 'unverified' CHECK (verification_state IN ('unverified', 'pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendor_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    display_name VARCHAR(160) NOT NULL,
    description VARCHAR(1000),
    category VARCHAR(120),
    service_area VARCHAR(160),
    public_contact VARCHAR(160),
    visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'contacts', 'private')),
    verification_state VARCHAR(16) NOT NULL DEFAULT 'unverified' CHECK (verification_state IN ('unverified', 'pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS business_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID UNIQUE NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    business_name VARCHAR(160) NOT NULL,
    legal_name VARCHAR(200),
    description VARCHAR(1000),
    industry VARCHAR(120),
    location VARCHAR(160),
    website VARCHAR(255),
    public_contact VARCHAR(160),
    organization_type VARCHAR(100),
    visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'contacts', 'private')),
    verification_state VARCHAR(16) NOT NULL DEFAULT 'unverified' CHECK (verification_state IN ('unverified', 'pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_professional_profiles_visibility ON professional_profiles(visibility, verification_state);
CREATE INDEX IF NOT EXISTS idx_vendor_profiles_visibility ON vendor_profiles(visibility, verification_state);
CREATE INDEX IF NOT EXISTS idx_business_profiles_visibility ON business_profiles(visibility, verification_state);