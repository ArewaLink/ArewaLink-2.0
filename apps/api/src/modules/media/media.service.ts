import { AuthStore } from '../auth/auth.store.ts';
import {
  Attachment,
  InitUploadDTO,
  InitUploadResponse,
  CompleteUploadDTO,
  MediaCategory,
} from '../../../../../packages/shared-types/src/index.ts';

export class MediaService {
  constructor(private store: AuthStore = AuthStore.getInstance()) {}

  /**
   * Initializes media upload request with metadata validation and scoped key generation
   */
  public initUpload(
    userId: string,
    dto: InitUploadDTO
  ): { success: boolean; data?: InitUploadResponse; attachment?: Attachment; error?: string; statusCode?: number } {
    const result = this.store.initAttachment(userId, dto);
    if (!result.success || !result.attachment) {
      return {
        success: false,
        error: result.error,
        statusCode: result.statusCode,
      };
    }

    const att = result.attachment;
    const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

    const response: InitUploadResponse = {
      attachmentId: att.id,
      uploadUrl: `/api/v1/media/upload/${att.id}/data`,
      storageKey: att.storageKey,
      expiresAt,
      maxSizeBytes: att.fileSizeBytes,
      mediaCategory: att.mediaCategory,
    };

    return {
      success: true,
      data: response,
      attachment: att,
      statusCode: 201,
    };
  }

  /**
   * Directly uploads binary payload for attachment
   */
  public async uploadData(
    attachmentId: string,
    userId: string,
    data: Buffer | Uint8Array,
    mimeType?: string
  ): Promise<{ success: boolean; attachment?: Attachment; error?: string; statusCode?: number }> {
    return this.store.uploadAttachmentData(attachmentId, userId, data, mimeType);
  }

  /**
   * Completes media upload
   */
  public completeUpload(
    attachmentId: string,
    userId: string,
    dto: CompleteUploadDTO
  ): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number } {
    return this.store.completeAttachmentUpload(attachmentId, userId, dto);
  }

  /**
   * Authorizes and retrieves attachment metadata
   */
  public getAttachment(
    attachmentId: string,
    userId: string
  ): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number } {
    return this.store.getAttachment(attachmentId, userId);
  }

  /**
   * Authorizes and retrieves binary content
   */
  public async getAttachmentData(
    attachmentId: string,
    userId: string
  ): Promise<{ success: boolean; data?: Buffer; mimeType?: string; fileName?: string; error?: string; statusCode?: number }> {
    return this.store.getAttachmentData(attachmentId, userId);
  }

  /**
   * Deletes attachment
   */
  public async deleteAttachment(
    attachmentId: string,
    userId: string
  ): Promise<{ success: boolean; error?: string; statusCode?: number }> {
    return this.store.deleteAttachment(attachmentId, userId);
  }

  /**
   * Retrieves conversation media gallery
   */
  public getConversationAttachments(
    conversationId: string,
    userId: string,
    category?: MediaCategory
  ): { success: boolean; attachments?: Attachment[]; error?: string; statusCode?: number } {
    return this.store.getConversationAttachments(conversationId, userId, category);
  }
}
