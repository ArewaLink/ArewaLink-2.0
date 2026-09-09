-- ============================================================================== 
-- Migration 034: Marketplace & Commerce Foundation
-- ArewaLink 2.0 Step 40
-- ============================================================================== 

DO $$ BEGIN
    CREATE TYPE marketplace_listing_kind AS ENUM ('catalog_item', 'service_profile');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE marketplace_listing_status AS ENUM ('draft', 'published', 'archived');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE marketplace_cart_item_status AS ENUM ('active', 'removed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE marketplace_order_status AS ENUM ('pending', 'confirmed', 'paid', 'fulfilled', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS marketplace_listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_page_id UUID NOT NULL REFERENCES business_pages(id) ON DELETE CASCADE,
    seller_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    kind marketplace_listing_kind NOT NULL,
    source_id UUID NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT,
    location TEXT,
    service_area TEXT,
    price_currency TEXT,
    price_amount NUMERIC(12,2),
    unit_label TEXT,
    status marketplace_listing_status DEFAULT 'draft' NOT NULL,
    visibility profile_visibility DEFAULT 'public' NOT NULL,
    verification_state profile_verification_state DEFAULT 'unverified' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS marketplace_carts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    currency TEXT DEFAULT 'NGN' NOT NULL,
    subtotal NUMERIC(12,2) DEFAULT 0 NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS marketplace_cart_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id UUID NOT NULL REFERENCES marketplace_carts(id) ON DELETE CASCADE,
    listing_id UUID NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12,2) NOT NULL,
    currency TEXT NOT NULL,
    status marketplace_cart_item_status DEFAULT 'active' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS marketplace_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    seller_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    business_page_id UUID NOT NULL REFERENCES business_pages(id) ON DELETE RESTRICT,
    cart_id UUID NOT NULL REFERENCES marketplace_carts(id) ON DELETE CASCADE,
    status marketplace_order_status DEFAULT 'pending' NOT NULL,
    total_amount NUMERIC(12,2) NOT NULL,
    currency TEXT NOT NULL,
    item_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (cart_id, seller_account_id)
);

CREATE TABLE IF NOT EXISTS marketplace_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES marketplace_orders(id) ON DELETE CASCADE,
    listing_id UUID NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12,2) NOT NULL,
    currency TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_marketplace_listings_vendor ON marketplace_listings(seller_account_id, status, visibility, kind);
CREATE INDEX IF NOT EXISTS idx_marketplace_listings_category ON marketplace_listings(category, location, status);
CREATE INDEX IF NOT EXISTS idx_marketplace_cart_items_cart ON marketplace_cart_items(cart_id, status);
CREATE INDEX IF NOT EXISTS idx_marketplace_orders_user ON marketplace_orders(user_id, status);
CREATE INDEX IF NOT EXISTS idx_marketplace_orders_seller ON marketplace_orders(seller_account_id, status);
CREATE INDEX IF NOT EXISTS idx_marketplace_orders_business_page ON marketplace_orders(business_page_id, status);
