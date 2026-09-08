-- ============================================================================
-- Migration 021: Documents, files and attachment management
-- ============================================================================

-- Migration 007 owns the attachment schema. Step 22 adds a focused ready-media
-- lookup path without duplicating the attachment table or storing file history.
CREATE INDEX IF NOT EXISTS idx_attachments_ready_conversation
    ON attachments(conversation_id, created_at DESC)
    WHERE deleted_at IS NULL AND upload_status = 'ready';
