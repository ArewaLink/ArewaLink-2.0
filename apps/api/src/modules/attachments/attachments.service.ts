import { Attachment, CompleteUploadDTO, InitUploadDTO, InitUploadResponse } from '../../../../../packages/shared-types/src/index.ts';
import { InMemoryAttachmentsRepository, AttachmentsRepository } from './attachments.repository.ts';

export class AttachmentsService {
  constructor(private repository: AttachmentsRepository = new InMemoryAttachmentsRepository()) {}

  init(ownerId: string, dto: InitUploadDTO): { success: boolean; data?: InitUploadResponse; attachment?: Attachment; error?: string; statusCode?: number } {
    const result = this.repository.init(ownerId, dto);
    if (!result.success || !result.attachment) return result;
    return { ...result, data: { attachmentId: result.attachment.id, uploadUrl: `/api/v1/media/upload/${result.attachment.id}/data`, storageKey: result.attachment.storageKey, expiresAt: new Date(Date.now() + 3600000).toISOString(), maxSizeBytes: result.attachment.fileSizeBytes, mediaCategory: result.attachment.mediaCategory } };
  }

  upload(attachmentId: string, ownerId: string, data: Buffer | Uint8Array, mimeType?: string) { return this.repository.upload(attachmentId, ownerId, data, mimeType); }
  complete(attachmentId: string, ownerId: string, dto: CompleteUploadDTO) { return this.repository.complete(attachmentId, ownerId, dto); }
  get(attachmentId: string, viewerId: string) { return this.repository.get(attachmentId, viewerId); }
  delete(attachmentId: string, ownerId: string) { return this.repository.delete(attachmentId, ownerId); }
}
