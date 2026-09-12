-- ==============================================================================
-- Migration 044: Media Processing, Compression & CDN Delivery
-- ArewaLink 2.0 (Step 48)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS media_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attachment_id UUID REFERENCES attachments(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    media_type VARCHAR(32) NOT NULL CHECK (media_type IN ('image','video','audio','document','file')),
    mime_type VARCHAR(128) NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    sanitized_filename VARCHAR(255) NOT NULL,
    storage_key VARCHAR(512) NOT NULL,
    original_storage_key VARCHAR(512),
    thumbnail_storage_key VARCHAR(512),
    delivery_url TEXT,
    cdn_url TEXT,
    file_size_bytes BIGINT NOT NULL,
    optimized_file_size_bytes BIGINT,
    width INT,
    height INT,
    duration_seconds INT,
    checksum_sha256 VARCHAR(64),
    processing_status VARCHAR(32) NOT NULL DEFAULT 'pending' CHECK (processing_status IN ('pending','processing','completed','failed')),
    compression_ratio NUMERIC(5,4),
    processing_notes JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_media_assets_owner ON media_assets(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_attachment ON media_assets(attachment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_conversation ON media_assets(conversation_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_media_assets_processing ON media_assets(processing_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_type ON media_assets(media_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_storage_key ON media_assets(storage_key);
