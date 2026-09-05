import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  Attachment,
  InitUploadDTO,
  InitUploadResponse,
  CompleteUploadDTO,
  MediaCategory,
} from '../../../../../packages/shared-types/src/index.ts';
import { MediaService } from './media.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class MediaController {
  private mediaService: MediaService;

  constructor(mediaService?: MediaService) {
    this.mediaService = mediaService || new MediaService();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * Initialize Media Upload
   * POST /api/v1/media/upload/init
   */
  async initUpload(
    authHeader: string | undefined,
    body: InitUploadDTO
  ): Promise<ApiResponseEnvelope<InitUploadResponse> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.originalFileName || !body.mimeType || !body.mediaCategory) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'originalFileName, mimeType, and mediaCategory are required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.mediaService.initUpload(auth.user.userId, body);

    if (!result.success || !result.data) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to initialize upload',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: result.data,
      meta: this.createMeta(),
    };
  }

  /**
   * Direct Binary Upload
   * POST /api/v1/media/upload/:id/data
   */
  async uploadData(
    authHeader: string | undefined,
    attachmentId: string,
    fileBuffer: Buffer | Uint8Array,
    mimeType?: string
  ): Promise<ApiResponseEnvelope<Attachment> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!attachmentId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'attachmentId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = await this.mediaService.uploadData(attachmentId, auth.user.userId, fileBuffer, mimeType);

    if (!result.success || !result.attachment) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to upload media data',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.attachment,
      meta: this.createMeta(),
    };
  }

  /**
   * Complete Upload
   * POST /api/v1/media/upload/:id/complete
   */
  async completeUpload(
    authHeader: string | undefined,
    attachmentId: string,
    body: CompleteUploadDTO
  ): Promise<ApiResponseEnvelope<Attachment> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!attachmentId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'attachmentId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.mediaService.completeUpload(attachmentId, auth.user.userId, body);

    if (!result.success || !result.attachment) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to complete media upload',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.attachment,
      meta: this.createMeta(),
    };
  }

  /**
   * Get Attachment Metadata (Anti-IDOR Protected)
   * GET /api/v1/media/:id
   */
  async getAttachment(
    authHeader: string | undefined,
    attachmentId: string
  ): Promise<ApiResponseEnvelope<Attachment> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!attachmentId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'attachmentId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.mediaService.getAttachment(attachmentId, auth.user.userId);

    if (!result.success || !result.attachment) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Attachment not found',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.attachment,
      meta: this.createMeta(),
    };
  }

  /**
   * Download / Stream Attachment Content (Anti-IDOR Protected)
   * GET /api/v1/media/:id/download
   */
  async downloadAttachment(
    authHeader: string | undefined,
    attachmentId: string
  ): Promise<{ success: boolean; data?: Buffer; mimeType?: string; fileName?: string; error?: string; statusCode?: number }> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return {
        success: false,
        statusCode: 401,
        error: 'Unauthorized',
      };
    }

    return this.mediaService.getAttachmentData(attachmentId, auth.user.userId);
  }

  /**
   * Delete Attachment
   * DELETE /api/v1/media/:id
   */
  async deleteAttachment(
    authHeader: string | undefined,
    attachmentId: string
  ): Promise<ApiResponseEnvelope<{ deleted: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.mediaService.deleteAttachment(attachmentId, auth.user.userId);

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Failed to delete attachment',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { deleted: true },
      meta: this.createMeta(),
    };
  }

  /**
   * Get Conversation Media Gallery
   * GET /api/v1/conversations/:id/media?category=...
   */
  async getConversationMedia(
    authHeader: string | undefined,
    conversationId: string,
    category?: MediaCategory
  ): Promise<ApiResponseEnvelope<Attachment[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.mediaService.getConversationAttachments(conversationId, auth.user.userId, category);

    if (!result.success || !result.attachments) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Failed to retrieve conversation media',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.attachments,
      meta: this.createMeta(),
    };
  }
}
