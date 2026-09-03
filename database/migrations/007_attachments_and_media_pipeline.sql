-- ==============================================================================
-- Migration 007: Media Messaging, Attachments & Secure Upload Pipeline
-- ArewaLink 2.0 (Step 08)
-- ==============================================================================

-- 1. Extend message_type enum with video and document
DO $$ BEGIN
    ALTER TYPE message_type ADD VALUE IF NOT EXISTS 'video';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TYPE message_type ADD VALUE IF NOT EXISTS 'document';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Define attachment_status enum
DO $$ BEGIN
    CREATE TYPE attachment_status AS ENUM (
        'initializing',
        'uploading',
        'uploaded',
        'processing',
        'ready',
        'failed',
        'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Define media_category enum
DO $$ BEGIN
    CREATE TYPE media_category AS ENUM (
        'image',
        'video',
        'audio',
        'document',
        'file',
        'avatar'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 4. Create Attachments Table with strict constraints & metadata
CREATE TABLE IF NOT EXISTS attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
    owner_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE,
    original_filename VARCHAR(255) NOT NULL,
    sanitized_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    media_category media_category NOT NULL,
    file_extension VARCHAR(20) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    storage_key VARCHAR(512) NOT NULL,
    storage_driver VARCHAR(32) DEFAULT 'local' NOT NULL,
    upload_status attachment_status DEFAULT 'initializing' NOT NULL,
    processing_status VARCHAR(64) DEFAULT 'completed' NOT NULL,
    width INT,
    height INT,
    duration_seconds INT,
    thumbnail_url TEXT,
    thumbnail_storage_key VARCHAR(512),
    checksum_sha256 VARCHAR(64),
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMPTZ
);

-- 5. Add Performance & Query Indexes
CREATE INDEX IF NOT EXISTS idx_attachments_owner ON attachments(owner_id);
CREATE INDEX IF NOT EXISTS idx_attachments_conversation ON attachments(conversation_id);
CREATE INDEX IF NOT EXISTS idx_attachments_message ON attachments(message_id);
CREATE INDEX IF NOT EXISTS idx_attachments_status ON attachments(upload_status);
CREATE INDEX IF NOT EXISTS idx_attachments_storage_key ON attachments(storage_key);
CREATE INDEX IF NOT EXISTS idx_attachments_created_at ON attachments(created_at DESC);

-- 6. Add composite index for conversation media gallery retrieval
CREATE INDEX IF NOT EXISTS idx_attachments_conv_category 
    ON attachments(conversation_id, media_category, created_at DESC) 
    WHERE deleted_at IS NULL;
