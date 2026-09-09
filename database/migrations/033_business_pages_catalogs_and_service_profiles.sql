-- ============================================================================== 
-- Migration 033: Business Pages, Catalogs & Service Profiles
-- ArewaLink 2.0 Step 39
-- ============================================================================== 

DO $$ BEGIN
    CREATE TYPE profile_visibility AS ENUM ('public', 'contacts', 'private');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE profile_verification_state AS ENUM ('unverified', 'pending', 'verified', 'rejected');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE catalog_item_status AS ENUM ('draft', 'published', 'archived');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE service_profile_status AS ENUM ('draft', 'published', 'archived');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS business_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    business_id UUID REFERENCES business_profiles(id) ON DELETE SET NULL,
    slug TEXT NOT NULL,
    display_name TEXT NOT NULL,
    tagline TEXT,
    description TEXT,
    category TEXT,
    location TEXT,
    website TEXT,
    public_contact TEXT,
    visibility profile_visibility DEFAULT 'public' NOT NULL,
    verification_state profile_verification_state DEFAULT 'unverified' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    published_at TIMESTAMPTZ,
    UNIQUE (owner_id),
    UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS business_catalog_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES business_pages(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT,
    price_currency TEXT,
    price_amount NUMERIC(12,2),
    unit_label TEXT,
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    status catalog_item_status DEFAULT 'draft' NOT NULL,
    visibility profile_visibility DEFAULT 'public' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    published_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS business_service_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES business_pages(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    category TEXT,
    base_price NUMERIC(12,2),
    price_currency TEXT,
    duration_minutes INTEGER,
    service_area TEXT,
    status service_profile_status DEFAULT 'draft' NOT NULL,
    visibility profile_visibility DEFAULT 'public' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    published_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_business_pages_owner ON business_pages(owner_id);
CREATE INDEX IF NOT EXISTS idx_business_pages_visibility ON business_pages(visibility, verification_state);
CREATE INDEX IF NOT EXISTS idx_business_catalog_items_page ON business_catalog_items(page_id, status, visibility);
CREATE INDEX IF NOT EXISTS idx_business_service_profiles_page ON business_service_profiles(page_id, status, visibility);
