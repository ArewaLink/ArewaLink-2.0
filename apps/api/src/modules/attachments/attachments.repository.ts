import { Attachment, CompleteUploadDTO, InitUploadDTO } from '../../../../../packages/shared-types/src/index.ts';
import { AuthStore } from '../auth/auth.store.ts';

export interface AttachmentsRepository {
  init(ownerId: string, dto: InitUploadDTO): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number };
  upload(attachmentId: string, ownerId: string, data: Buffer | Uint8Array, mimeType?: string): Promise<{ success: boolean; attachment?: Attachment; error?: string; statusCode?: number }>;
  complete(attachmentId: string, ownerId: string, dto: CompleteUploadDTO): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number };
  get(attachmentId: string, viewerId: string): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number };
  delete(attachmentId: string, ownerId: string): Promise<{ success: boolean; error?: string; statusCode?: number }>;
}

export class InMemoryAttachmentsRepository implements AttachmentsRepository {
  constructor(private store = AuthStore.getInstance()) {}
  init(ownerId: string, dto: InitUploadDTO) { return this.store.initAttachment(ownerId, dto); }
  upload(attachmentId: string, ownerId: string, data: Buffer | Uint8Array, mimeType?: string) { return this.store.uploadAttachmentData(attachmentId, ownerId, data, mimeType); }
  complete(attachmentId: string, ownerId: string, dto: CompleteUploadDTO) { return this.store.completeAttachmentUpload(attachmentId, ownerId, dto); }
  get(attachmentId: string, viewerId: string) { return this.store.getAttachment(attachmentId, viewerId); }
  delete(attachmentId: string, ownerId: string) { return this.store.deleteAttachment(attachmentId, ownerId); }
}
