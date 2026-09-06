import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  Status,
  StatusFeedResponse,
  StatusReaction,
  StatusViewersResponse,
  CreateStatusDTO,
  ReactStatusDTO,
  ReplyStatusDTO,
  Conversation,
  Message,
  UserRole,
} from '../../../../../packages/shared-types/src/index.ts';
import { StatusService } from './status.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class StatusController {
  private statusService: StatusService;

  constructor(statusService?: StatusService) {
    this.statusService = statusService || StatusService.getInstance();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * POST /api/v1/statuses
   * Creates a new ephemeral status (Text, Image, Video)
   */
  async createStatus(
    authHeader: string | undefined,
    body: CreateStatusDTO
  ): Promise<ApiResponseEnvelope<Status> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.type) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Status type is required (text, image, or video)',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.statusService.createStatus(auth.user.userId, body);
    if (!result.success || !result.status) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'STATUS_CREATION_FAILED',
          message: result.error || 'Failed to create status',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: result.status,
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/statuses/feed
   * Retrieves caller's authoritative status feed partitioned into:
   * - myStatus
   * - recentUpdates (unseen)
   * - viewedUpdates
   */
  async getStatusFeed(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<StatusFeedResponse> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.statusService.getStatusFeed(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: result.feed,
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/statuses/:id
   * Retrieves single status by ID verifying access rules
   */
  async getStatusById(
    authHeader: string | undefined,
    statusId: string
  ): Promise<ApiResponseEnvelope<Status> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.statusService.getStatusById(statusId, auth.user.userId);
    if (!result.success || !result.status) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 410 ? 'STATUS_EXPIRED' : 'STATUS_NOT_FOUND',
          message: result.error || 'Status not found or inaccessible',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.status,
      meta: this.createMeta(),
    };
  }

  /**
   * DELETE /api/v1/statuses/:id
   * Deletes a status (Author or Admin only)
   */
  async deleteStatus(
    authHeader: string | undefined,
    statusId: string
  ): Promise<ApiResponseEnvelope<{ deleted: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.statusService.deleteStatus(statusId, auth.user.userId);
    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'DELETE_FAILED',
          message: result.error || 'Failed to delete status',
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
   * POST /api/v1/statuses/:id/view
   * Records a view on a status
   */
  async recordStatusView(
    authHeader: string | undefined,
    statusId: string
  ): Promise<ApiResponseEnvelope<{ viewed: boolean; isNewView: boolean; viewsCount?: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.statusService.recordStatusView(statusId, auth.user.userId);
    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 410 ? 'STATUS_EXPIRED' : 'VIEW_RECORD_FAILED',
          message: result.error || 'Failed to record status view',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        viewed: true,
        isNewView: result.isNewView,
        viewsCount: result.viewsCount,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/statuses/:id/views
   * Retrieves list of viewers for a status (Owner only)
   */
  async getStatusViewers(
    authHeader: string | undefined,
    statusId: string
  ): Promise<ApiResponseEnvelope<StatusViewersResponse> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.statusService.getStatusViewers(statusId, auth.user.userId);
    if (!result.success || !result.views) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'VIEWERS_FETCH_FAILED',
          message: result.error || 'Failed to retrieve viewers',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        statusId,
        views: result.views,
        viewsCount: result.viewsCount || result.views.length,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/statuses/:id/reactions
   * Adds or updates a reaction on a status
   */
  async addReaction(
    authHeader: string | undefined,
    statusId: string,
    body: ReactStatusDTO
  ): Promise<ApiResponseEnvelope<StatusReaction> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.reaction) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Reaction string is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.statusService.addStatusReaction(statusId, auth.user.userId, body.reaction);
    if (!result.success || !result.reactionRecord) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'REACTION_FAILED',
          message: result.error || 'Failed to add reaction to status',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: result.statusCode || 200,
      data: result.reactionRecord,
      meta: this.createMeta(),
    };
  }

  /**
   * DELETE /api/v1/statuses/:id/reactions
   * Removes reaction from status
   */
  async removeReaction(
    authHeader: string | undefined,
    statusId: string
  ): Promise<ApiResponseEnvelope<{ removed: boolean; reactionsCount: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.statusService.removeStatusReaction(statusId, auth.user.userId);
    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'REACTION_REMOVAL_FAILED',
          message: result.error || 'Failed to remove reaction',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        removed: true,
        reactionsCount: result.reactionsCount || 0,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/statuses/:id/reply
   * Replies to a status via direct message
   */
  async replyToStatus(
    authHeader: string | undefined,
    statusId: string,
    body: ReplyStatusDTO
  ): Promise<ApiResponseEnvelope<{ conversation: Conversation; message: Message }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.content || !body.content.trim()) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Reply content cannot be empty',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.statusService.replyToStatus(statusId, auth.user.userId, body);
    if (!result.success || !result.conversation || !result.message) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: 'REPLY_FAILED',
          message: result.error || 'Failed to reply to status',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: {
        conversation: result.conversation,
        message: result.message,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/statuses/sweep-expired
   * Sweeps expired statuses across the platform
   */
  async sweepExpired(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<{ expiredCount: number; expiredIds: string[] }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (auth.user.role !== UserRole.ADMIN && auth.user.role !== UserRole.SUPER_ADMIN) {
      return {
        success: false,
        statusCode: 403,
        error: { code: 'FORBIDDEN', message: 'Only administrators can sweep expired statuses' },
        meta: this.createMeta(),
      };
    }

    const result = this.statusService.sweepExpiredStatuses();
    return {
      success: true,
      statusCode: 200,
      data: result,
      meta: this.createMeta(),
    };
  }
}
