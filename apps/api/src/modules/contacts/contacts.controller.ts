import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  DiscoverableUser,
  ContactSummary,
  UserRelationship,
  UserBlockRecord,
  UserReportRecord,
  ReportCategory,
} from '../../../../../packages/shared-types/src/index.ts';
import { ContactsService } from './contacts.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';

export class ContactsController {
  private contactsService: ContactsService;

  constructor(contactsService?: ContactsService) {
    this.contactsService = contactsService || new ContactsService();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * Search discoverable users
   * GET /api/v1/users/search?q=...&limit=...&page=...
   */
  async searchUsers(
    authHeader: string | undefined,
    query: string,
    limit?: number,
    page?: number
  ): Promise<
    | ApiResponseEnvelope<{
        users: DiscoverableUser[];
        total: number;
        page: number;
        limit: number;
      }>
    | ApiErrorEnvelope
  > {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const results = this.contactsService.searchUsers(auth.user.userId, query, limit, page);
    return {
      success: true,
      statusCode: 200,
      data: results,
      meta: {
        ...this.createMeta(),
        pagination: {
          page: results.page,
          limit: results.limit,
          total: results.total,
          totalPages: Math.ceil(results.total / results.limit),
        },
      },
    };
  }

  /**
   * Get user public profile with privacy & relationship status
   * GET /api/v1/users/:userId
   */
  async getUserProfile(
    authHeader: string | undefined,
    targetUserId: string
  ): Promise<ApiResponseEnvelope<DiscoverableUser> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.contactsService.getUserProfileById(auth.user.userId, targetUserId);
    if (!res.success || !res.user) {
      return {
        success: false,
        statusCode: 404,
        error: {
          code: 'USER_NOT_FOUND',
          message: res.error || 'User not found or unavailable',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: res.user,
      meta: this.createMeta(),
    };
  }

  /**
   * Get user's accepted contacts
   * GET /api/v1/contacts
   */
  async getContacts(
    authHeader?: string
  ): Promise<ApiResponseEnvelope<ContactSummary[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const contacts = this.contactsService.getContacts(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: contacts,
      meta: this.createMeta(),
    };
  }

  /**
   * Get pending relationship requests (incoming & outgoing)
   * GET /api/v1/contacts/requests
   */
  async getPendingRequests(authHeader?: string): Promise<
    | ApiResponseEnvelope<{
        incoming: ContactSummary[];
        outgoing: ContactSummary[];
      }>
    | ApiErrorEnvelope
  > {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const requests = this.contactsService.getPendingRequests(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: requests,
      meta: this.createMeta(),
    };
  }

  /**
   * Send connection request
   * POST /api/v1/contacts/request
   */
  async sendRequest(
    authHeader: string | undefined,
    body: { targetUserId: string }
  ): Promise<ApiResponseEnvelope<UserRelationship> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.targetUserId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'targetUserId is required',
        },
        meta: this.createMeta(),
      };
    }

    const res = this.contactsService.sendConnectionRequest(auth.user.userId, body.targetUserId);
    if (!res.success || !res.relationship) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'REQUEST_FAILED',
          message: res.error || 'Failed to send connection request',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: res.relationship,
      meta: this.createMeta(),
    };
  }

  /**
   * Accept incoming request
   * POST /api/v1/contacts/:relationshipId/accept
   */
  async acceptRequest(
    authHeader: string | undefined,
    relationshipId: string
  ): Promise<ApiResponseEnvelope<UserRelationship> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.contactsService.acceptConnectionRequest(auth.user.userId, relationshipId);
    if (!res.success || !res.relationship) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'ACCEPT_FAILED',
          message: res.error || 'Failed to accept connection request',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: res.relationship,
      meta: this.createMeta(),
    };
  }

  /**
   * Decline incoming request
   * POST /api/v1/contacts/:relationshipId/decline
   */
  async declineRequest(
    authHeader: string | undefined,
    relationshipId: string
  ): Promise<ApiResponseEnvelope<{ message: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.contactsService.declineConnectionRequest(auth.user.userId, relationshipId);
    if (!res.success) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'DECLINE_FAILED',
          message: res.error || 'Failed to decline connection request',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { message: 'Connection request declined' },
      meta: this.createMeta(),
    };
  }

  /**
   * Cancel outgoing request
   * POST /api/v1/contacts/:relationshipId/cancel
   */
  async cancelRequest(
    authHeader: string | undefined,
    relationshipId: string
  ): Promise<ApiResponseEnvelope<{ message: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.contactsService.cancelConnectionRequest(auth.user.userId, relationshipId);
    if (!res.success) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'CANCEL_FAILED',
          message: res.error || 'Failed to cancel connection request',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { message: 'Connection request cancelled' },
      meta: this.createMeta(),
    };
  }

  /**
   * Remove contact
   * DELETE /api/v1/contacts/user/:targetUserId
   */
  async removeContact(
    authHeader: string | undefined,
    targetUserId: string
  ): Promise<ApiResponseEnvelope<{ message: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.contactsService.removeContact(auth.user.userId, targetUserId);
    if (!res.success) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'REMOVE_FAILED',
          message: res.error || 'Failed to remove contact',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { message: 'Contact removed successfully' },
      meta: this.createMeta(),
    };
  }

  /**
   * Get blocked users
   * GET /api/v1/blocks
   */
  async getBlockedUsers(
    authHeader?: string
  ): Promise<ApiResponseEnvelope<UserBlockRecord[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const list = this.contactsService.getBlockedUsers(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: list,
      meta: this.createMeta(),
    };
  }

  /**
   * Block a user
   * POST /api/v1/blocks
   */
  async blockUser(
    authHeader: string | undefined,
    body: { targetUserId: string; reason?: string }
  ): Promise<ApiResponseEnvelope<UserBlockRecord> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.targetUserId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'targetUserId is required',
        },
        meta: this.createMeta(),
      };
    }

    const res = this.contactsService.blockUser(auth.user.userId, body.targetUserId, body.reason);
    if (!res.success || !res.blockRecord) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'BLOCK_FAILED',
          message: res.error || 'Failed to block user',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: res.blockRecord,
      meta: this.createMeta(),
    };
  }

  /**
   * Unblock a user
   * DELETE /api/v1/blocks/:targetUserId
   */
  async unblockUser(
    authHeader: string | undefined,
    targetUserId: string
  ): Promise<ApiResponseEnvelope<{ message: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const res = this.contactsService.unblockUser(auth.user.userId, targetUserId);
    if (!res.success) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'UNBLOCK_FAILED',
          message: res.error || 'Failed to unblock user',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { message: 'User unblocked successfully' },
      meta: this.createMeta(),
    };
  }

  /**
   * Report a user
   * POST /api/v1/reports
   */
  async reportUser(
    authHeader: string | undefined,
    body: { reportedUserId: string; category: ReportCategory; explanation?: string }
  ): Promise<ApiResponseEnvelope<UserReportRecord> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.reportedUserId || !body.category) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'reportedUserId and category are required',
        },
        meta: this.createMeta(),
      };
    }

    const res = this.contactsService.submitReport(
      auth.user.userId,
      body.reportedUserId,
      body.category,
      body.explanation
    );

    if (!res.success || !res.report) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'REPORT_FAILED',
          message: res.error || 'Failed to submit report',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: res.report,
      meta: this.createMeta(),
    };
  }

  /**
   * Get User Presence Status with Privacy Filtering
   * GET /api/v1/users/:id/presence
   */
  async getUserPresence(
    authHeader: string | undefined,
    targetUserId: string
  ): Promise<ApiResponseEnvelope<{ userId: string; status: string; lastSeenAt: string | null }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!targetUserId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'targetUserId is required',
        },
        meta: this.createMeta(),
      };
    }

    const presence = RealtimeService.getInstance().getUserPresence(targetUserId, auth.user.userId);

    return {
      success: true,
      statusCode: 200,
      data: {
        userId: targetUserId,
        status: presence.status,
        lastSeenAt: presence.lastSeenAt || null,
      },
      meta: this.createMeta(),
    };
  }
}
