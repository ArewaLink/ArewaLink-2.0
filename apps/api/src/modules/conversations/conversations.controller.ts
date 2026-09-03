import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  Conversation,
  ConversationMember,
  ConversationSummaryItem,
  CreateDirectConversationDTO,
  CreateGroupConversationDTO,
  UpdateGroupConversationDTO,
  AddGroupMembersDTO,
  UpdateMemberRoleDTO,
  TransferGroupOwnershipDTO,
  LeaveGroupDTO,
} from '../../../../../packages/shared-types/src/index.ts';
import { ConversationsService } from './conversations.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class ConversationsController {
  private conversationsService: ConversationsService;

  constructor(conversationsService?: ConversationsService) {
    this.conversationsService = conversationsService || new ConversationsService();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * Get or Create 1-to-1 Direct Conversation
   * POST /api/v1/conversations/direct or POST /api/v1/conversations
   */
  async createOrGetDirectConversation(
    authHeader: string | undefined,
    body: CreateDirectConversationDTO
  ): Promise<ApiResponseEnvelope<Conversation> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.targetUserId || typeof body.targetUserId !== 'string') {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'targetUserId is required and must be a valid user UUID',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.conversationsService.getOrCreateDirectConversation(
      auth.user.userId,
      body.targetUserId.trim()
    );

    if (!result.success || !result.conversation) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to initialize conversation',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: result.statusCode || (result.isNew ? 201 : 200),
      data: result.conversation,
      meta: this.createMeta(),
    };
  }

  /**
   * List Conversations for Current User
   * GET /api/v1/conversations
   */
  async listUserConversations(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<{ conversations: ConversationSummaryItem[]; total: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const conversations = this.conversationsService.getUserConversations(auth.user.userId);

    return {
      success: true,
      statusCode: 200,
      data: {
        conversations,
        total: conversations.length,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * Get Conversation Details by ID
   * GET /api/v1/conversations/:id
   */
  async getConversationById(
    authHeader: string | undefined,
    conversationId: string
  ): Promise<ApiResponseEnvelope<Conversation> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId parameter is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.conversationsService.getConversationById(conversationId, auth.user.userId);

    if (!result.success || !result.conversation) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Conversation not found',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.conversation,
      meta: this.createMeta(),
    };
  }

  // ============================================================================
  // STEP 09: GROUP CONVERSATIONS & MEMBER MANAGEMENT ENDPOINTS
  // ============================================================================

  /**
   * Create a new Group Conversation
   * POST /api/v1/conversations/group
   */
  async createGroupConversation(
    authHeader: string | undefined,
    body: CreateGroupConversationDTO
  ): Promise<ApiResponseEnvelope<Conversation> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.title || typeof body.title !== 'string' || !body.title.trim()) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'title is required and must be between 1 and 100 characters',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.conversationsService.createGroupConversation(auth.user.userId, body);

    if (!result.success || !result.conversation) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to create group conversation',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: result.conversation,
      meta: this.createMeta(),
    };
  }

  /**
   * Add members to group
   * POST /api/v1/conversations/:id/members
   */
  async addGroupMembers(
    authHeader: string | undefined,
    conversationId: string,
    body: AddGroupMembersDTO
  ): Promise<ApiResponseEnvelope<{ addedMembers: ConversationMember[]; conversation: Conversation }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !Array.isArray(body.memberUserIds) || body.memberUserIds.length === 0) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'memberUserIds must be a non-empty array of user UUIDs',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.conversationsService.addGroupMembers(conversationId, auth.user.userId, body);

    if (!result.success || !result.addedMembers || !result.conversation) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to add members',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        addedMembers: result.addedMembers,
        conversation: result.conversation,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * Remove member from group
   * DELETE /api/v1/conversations/:id/members/:userId
   */
  async removeGroupMember(
    authHeader: string | undefined,
    conversationId: string,
    targetUserId: string
  ): Promise<ApiResponseEnvelope<{ removedUserId: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.conversationsService.removeGroupMember(conversationId, auth.user.userId, targetUserId);

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to remove member',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { removedUserId: targetUserId },
      meta: this.createMeta(),
    };
  }

  /**
   * Leave group
   * POST /api/v1/conversations/:id/leave
   */
  async leaveGroup(
    authHeader: string | undefined,
    conversationId: string,
    body?: LeaveGroupDTO
  ): Promise<ApiResponseEnvelope<{ left: boolean; disbanded?: boolean; newOwnerId?: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.conversationsService.leaveGroup(conversationId, auth.user.userId, body);

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to leave group',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        left: true,
        disbanded: result.disbanded,
        newOwnerId: result.newOwnerId,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * Update member role
   * PATCH /api/v1/conversations/:id/members/:userId/role
   */
  async updateMemberRole(
    authHeader: string | undefined,
    conversationId: string,
    targetUserId: string,
    body: UpdateMemberRoleDTO
  ): Promise<ApiResponseEnvelope<ConversationMember> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.role) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'role is required (admin or member)',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.conversationsService.updateMemberRole(conversationId, auth.user.userId, targetUserId, body);

    if (!result.success || !result.member) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to update member role',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.member,
      meta: this.createMeta(),
    };
  }

  /**
   * Transfer group ownership
   * POST /api/v1/conversations/:id/transfer-ownership
   */
  async transferGroupOwnership(
    authHeader: string | undefined,
    conversationId: string,
    body: TransferGroupOwnershipDTO
  ): Promise<ApiResponseEnvelope<Conversation> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body || !body.newOwnerUserId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'newOwnerUserId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.conversationsService.transferGroupOwnership(conversationId, auth.user.userId, body);

    if (!result.success || !result.conversation) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to transfer ownership',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.conversation,
      meta: this.createMeta(),
    };
  }

  /**
   * Update group information and settings
   * PATCH /api/v1/conversations/:id
   */
  async updateGroup(
    authHeader: string | undefined,
    conversationId: string,
    body: UpdateGroupConversationDTO
  ): Promise<ApiResponseEnvelope<Conversation> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.conversationsService.updateGroup(conversationId, auth.user.userId, body);

    if (!result.success || !result.conversation) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to update group',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.conversation,
      meta: this.createMeta(),
    };
  }

  /**
   * Get active members of a group
   * GET /api/v1/conversations/:id/members
   */
  async getGroupMembers(
    authHeader: string | undefined,
    conversationId: string
  ): Promise<ApiResponseEnvelope<ConversationMember[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.conversationsService.getGroupMembers(conversationId, auth.user.userId);

    if (!result.success || !result.members) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Group not found',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.members,
      meta: this.createMeta(),
    };
  }

  /**
   * Disband a group conversation
   * POST /api/v1/conversations/:id/disband
   */
  async disbandGroup(
    authHeader: string | undefined,
    conversationId: string
  ): Promise<ApiResponseEnvelope<{ disbanded: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.conversationsService.disbandGroup(conversationId, auth.user.userId);

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to disband group',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { disbanded: true },
      meta: this.createMeta(),
    };
  }
}
