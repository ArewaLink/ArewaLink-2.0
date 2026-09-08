import { getDatabasePool } from '../database/database.provider.ts';
import { Attachment, CompleteUploadDTO, InitUploadDTO } from '../../../../../packages/shared-types/src/index.ts';

export class PostgresAttachmentsRepository {
  async create(ownerId: string, dto: InitUploadDTO, metadata: Pick<Attachment, 'sanitizedFileName' | 'fileExtension' | 'storageKey'>): Promise<Attachment> {
    const result = await getDatabasePool().query(`
      INSERT INTO attachments(owner_id, conversation_id, original_filename, sanitized_filename, mime_type, media_category, file_extension, file_size_bytes, storage_key, upload_status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'initializing')
      RETURNING *
    `, [ownerId, dto.conversationId || null, dto.originalFileName, metadata.sanitizedFileName, dto.mimeType, dto.mediaCategory, metadata.fileExtension, dto.fileSizeBytes, metadata.storageKey]);
    return result.rows[0] as Attachment;
  }

  async get(attachmentId: string, viewerId: string): Promise<Attachment | null> {
    const result = await getDatabasePool().query(`
      SELECT a.* FROM attachments a
      WHERE a.id = $1 AND a.deleted_at IS NULL
        AND (a.owner_id = $2 OR EXISTS (
          SELECT 1 FROM conversation_members m
          WHERE m.conversation_id = a.conversation_id AND m.user_id = $2
        ))
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE a.conversation_id IS NOT NULL
            AND ((b.blocker_id = a.owner_id AND b.blocked_id = $2) OR (b.blocker_id = $2 AND b.blocked_id = a.owner_id))
        )
    `, [attachmentId, viewerId]);
    return result.rows[0] || null;
  }

  async complete(attachmentId: string, ownerId: string, dto: CompleteUploadDTO): Promise<Attachment | null> {
    const result = await getDatabasePool().query(`
      UPDATE attachments SET upload_status = 'ready', width = COALESCE($3, width), height = COALESCE($4, height), duration_seconds = COALESCE($5, duration_seconds), checksum_sha256 = COALESCE($6, checksum_sha256), updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
      RETURNING *
    `, [attachmentId, ownerId, dto.width || null, dto.height || null, dto.durationSeconds || null, dto.checksumSha256 || null]);
    return result.rows[0] || null;
  }

  async delete(attachmentId: string, ownerId: string): Promise<boolean> {
    const result = await getDatabasePool().query(`UPDATE attachments SET deleted_at = CURRENT_TIMESTAMP, upload_status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL`, [attachmentId, ownerId]);
    return result.rowCount === 1;
  }
}
