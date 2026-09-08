import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  Message,
  SendMessageDTO,
  EditMessageDTO,
  DeleteMessageDTO,
  ReactMessageDTO,
  ForwardMessageDTO,
  MessageReaction,
  MessageDetailsResponse,
  PaginatedMessagesResult,
  SavedMessage,
  DisappearingMessageDuration,
  UpdateDisappearingMessagesDTO,
  SyncBatch,
} from '../../../../../packages/shared-types/src/index.ts';
import { MessagesService } from './messages.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';

export class MessagesController {
  private messagesService: MessagesService;

  constructor(messagesService?: MessagesService) {
    this.messagesService = messagesService || new MessagesService();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * Send Message to Conversation
   * POST /api/v1/conversations/:id/messages
   */
  async sendMessage(
    authHeader: string | undefined,
    conversationId: string,
    body: SendMessageDTO
  ): Promise<ApiResponseEnvelope<Message> | ApiErrorEnvelope> {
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
          message: 'conversationId is required',
        },
        meta: this.createMeta(),
      };
    }

    const hasAttachments = !!(body && Array.isArray(body.attachmentIds) && body.attachmentIds.length > 0);
    const content = typeof body?.content === 'string' ? body.content.trim() : '';

    if (!content && !hasAttachments) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Message content or at least one attachment is required',
        },
        meta: this.createMeta(),
      };
    }

    if (content.length > 4000) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Message exceeds maximum length of 4000 characters',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.sendMessage(conversationId, auth.user.userId, {
      content,
      type: body.type,
      clientMessageId: body.clientMessageId,
      replyToId: body.replyToId,
      attachmentIds: body.attachmentIds,
    });

    if (!result.success || !result.message) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to send message',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: result.statusCode || 201,
      data: result.message,
      meta: this.createMeta(),
    };
  }

  /**
   * Get Messages for Conversation with Cursor Pagination
   * GET /api/v1/conversations/:id/messages?cursor=...&limit=...
   */
  async getMessages(
    authHeader: string | undefined,
    conversationId: string,
    cursor?: string,
    limit?: number
  ): Promise<ApiResponseEnvelope<PaginatedMessagesResult> | ApiErrorEnvelope> {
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
          message: 'conversationId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.getConversationMessages(
      conversationId,
      auth.user.userId,
      cursor,
      limit ? Number(limit) : 50
    );

    if (!result.success || !result.data) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Messages not found',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.data,
      meta: this.createMeta(),
    };
  }

  /**
   * Acknowledge Delivery Receipts
   * POST /api/v1/conversations/:id/delivered
   */
  async acknowledgeDelivery(
    authHeader: string | undefined,
    conversationId: string,
    body: { messageIds: string[] }
  ): Promise<ApiResponseEnvelope<{ updatedMessageIds: string[] }> | ApiErrorEnvelope> {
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
          message: 'conversationId is required',
        },
        meta: this.createMeta(),
      };
    }

    if (!body || !Array.isArray(body.messageIds)) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'messageIds must be an array of message IDs',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.acknowledgeDelivery(
      conversationId,
      auth.user.userId,
      body.messageIds
    );

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to acknowledge message delivery',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { updatedMessageIds: result.updatedMessageIds },
      meta: this.createMeta(),
    };
  }

  /**
   * Mark Conversation as Read
   * POST /api/v1/conversations/:id/read
   */
  async markAsRead(
    authHeader: string | undefined,
    conversationId: string,
    body?: { upToMessageId?: string }
  ): Promise<ApiResponseEnvelope<{ readMessageIds: string[]; unreadCount: number; lastReadMessageId?: string }> | ApiErrorEnvelope> {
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
          message: 'conversationId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.markConversationAsRead(
      conversationId,
      auth.user.userId,
      body?.upToMessageId
    );

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to mark conversation as read',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        readMessageIds: result.readMessageIds,
        unreadCount: result.unreadCount,
        lastReadMessageId: result.lastReadMessageId,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * Sync Conversation Messages & Lifecycle States (Reconnection Synchronization)
   * GET /api/v1/conversations/:id/sync?since=...
   */
  async syncConversation(
    authHeader: string | undefined,
    conversationId: string,
    since?: string
  ): Promise<ApiResponseEnvelope<any> | ApiErrorEnvelope> {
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
          message: 'conversationId is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.syncConversation(
      conversationId,
      auth.user.userId,
      since
    );

    if (!result.success || !result.data) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to sync conversation',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.data,
      meta: this.createMeta(),
    };
  }

  /**
   * Edit Message
   * PATCH /api/v1/conversations/:id/messages/:messageId
   */
  async editMessage(
    authHeader: string | undefined,
    conversationId: string,
    messageId: string,
    body: EditMessageDTO
  ): Promise<ApiResponseEnvelope<Message> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId || !messageId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId and messageId are required',
        },
        meta: this.createMeta(),
      };
    }

    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    if (!content) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Edited message content cannot be empty',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.editMessage(conversationId, messageId, auth.user.userId, {
      content,
    });

    if (!result.success || !result.message) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to edit message',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.message,
      meta: this.createMeta(),
    };
  }

  /**
   * Delete Message (Self or Everyone)
   * DELETE /api/v1/conversations/:id/messages/:messageId
   */
  async deleteMessage(
    authHeader: string | undefined,
    conversationId: string,
    messageId: string,
    body: DeleteMessageDTO
  ): Promise<ApiResponseEnvelope<{ isDeletedForEveryone: boolean; messageId: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId || !messageId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId and messageId are required',
        },
        meta: this.createMeta(),
      };
    }

    const deleteFor = body?.deleteFor === 'everyone' ? 'everyone' : 'self';
    const result = this.messagesService.deleteMessage(conversationId, messageId, auth.user.userId, deleteFor);

    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to delete message',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        isDeletedForEveryone: result.isDeletedForEveryone || false,
        messageId,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * React or Toggle Reaction on Message
   * POST /api/v1/conversations/:id/messages/:messageId/reactions
   */
  async reactToMessage(
    authHeader: string | undefined,
    conversationId: string,
    messageId: string,
    body: ReactMessageDTO
  ): Promise<
    | ApiResponseEnvelope<{
        action: 'added' | 'removed' | 'updated';
        emoji: string;
        reactions: MessageReaction[];
      }>
    | ApiErrorEnvelope
  > {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId || !messageId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId and messageId are required',
        },
        meta: this.createMeta(),
      };
    }

    if (!body?.emoji) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Reaction emoji is required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.reactToMessage(conversationId, messageId, auth.user.userId, body);

    if (!result.success || !result.reactions) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to update reaction',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        action: result.action || 'added',
        emoji: result.emoji || body.emoji,
        reactions: result.reactions,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * Remove Reaction from Message
   * DELETE /api/v1/conversations/:id/messages/:messageId/reactions
   */
  async removeReaction(
    authHeader: string | undefined,
    conversationId: string,
    messageId: string,
    emoji?: string
  ): Promise<ApiResponseEnvelope<{ reactions: MessageReaction[] }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId || !messageId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId and messageId are required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.removeReaction(conversationId, messageId, auth.user.userId, emoji);

    if (!result.success || !result.reactions) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to remove reaction',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        reactions: result.reactions,
      },
      meta: this.createMeta(),
    };
  }

  async votePoll(authHeader: string | undefined, conversationId: string, pollId: string, body: { optionIds: string[] }): Promise<ApiResponseEnvelope<unknown> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    const result = this.messagesService.votePoll(conversationId, pollId, auth.user.userId, body?.optionIds || []);
    if (!result.success) return { success: false, statusCode: result.statusCode || 400, error: { code: 'POLL_VOTE_FAILED', message: result.error || 'Failed to vote' }, meta: this.createMeta() };
    return { success: true, statusCode: 200, data: result.poll, meta: this.createMeta() };
  }

  /**
   * Forward Message
   * POST /api/v1/conversations/:id/messages/:messageId/forward
   */
  async forwardMessage(
    authHeader: string | undefined,
    conversationId: string,
    messageId: string,
    body: ForwardMessageDTO
  ): Promise<ApiResponseEnvelope<{ forwardedMessages: Message[] }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId || !messageId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId and messageId are required',
        },
        meta: this.createMeta(),
      };
    }

    if (!body?.targetConversationIds || !Array.isArray(body.targetConversationIds) || body.targetConversationIds.length === 0) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'At least one targetConversationId must be specified',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.forwardMessage(conversationId, messageId, auth.user.userId, body);

    if (!result.success || !result.forwardedMessages) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to forward message',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 201,
      data: {
        forwardedMessages: result.forwardedMessages,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * Get Message Delivery & Read Details
   * GET /api/v1/conversations/:id/messages/:messageId/details
   */
  async getMessageDetails(
    authHeader: string | undefined,
    conversationId: string,
    messageId: string
  ): Promise<ApiResponseEnvelope<MessageDetailsResponse> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!conversationId || !messageId) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'conversationId and messageId are required',
        },
        meta: this.createMeta(),
      };
    }

    const result = this.messagesService.getMessageDetails(conversationId, messageId, auth.user.userId);

    if (!result.success || !result.data) {
      return {
        success: false,
        statusCode: result.statusCode || 400,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
          message: result.error || 'Failed to get message details',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: result.data,
      meta: this.createMeta(),
    };
  }

  async pinMessage(authHeader: string | undefined, conversationId: string, messageId: string, pinned: boolean): Promise<ApiResponseEnvelope<{ pinned: boolean; pinnedAt?: string; pinnedBy?: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    if (!conversationId || !messageId) return { success: false, statusCode: 400, error: { code: 'VALIDATION_ERROR', message: 'conversationId and messageId are required' }, meta: this.createMeta() };
    const result = this.messagesService.pinMessage(conversationId, messageId, auth.user.userId, pinned);
    if (!result.success) return { success: false, statusCode: result.statusCode || 400, error: { code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', message: result.error || 'Failed to update pin' }, meta: this.createMeta() };
    return { success: true, statusCode: 200, data: { pinned: result.pinned || false, pinnedAt: result.pinnedAt, pinnedBy: result.pinnedBy }, meta: this.createMeta() };
  }

  async saveMessage(authHeader: string | undefined, conversationId: string, messageId: string): Promise<ApiResponseEnvelope<SavedMessage> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = this.messagesService.saveMessage(conversationId, messageId, auth.user.userId);
    if (!result.success || !result.saved) return { success: false, statusCode: result.statusCode || 400, error: { code: result.statusCode === 403 ? 'FORBIDDEN' : result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', message: result.error || 'Failed to save message' }, meta: this.createMeta() };
    return { success: true, statusCode: result.statusCode || 201, data: result.saved, meta: this.createMeta() };
  }

  async unsaveMessage(authHeader: string | undefined, messageId: string): Promise<ApiResponseEnvelope<{ messageId: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = this.messagesService.unsaveMessage(messageId, auth.user.userId);
    if (!result.success) return { success: false, statusCode: result.statusCode || 400, error: { code: 'BAD_REQUEST', message: result.error || 'Failed to unsave message' }, meta: this.createMeta() };
    return { success: true, statusCode: 200, data: { messageId }, meta: this.createMeta() };
  }

  async getSavedMessages(authHeader: string | undefined): Promise<ApiResponseEnvelope<SavedMessage[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = this.messagesService.getSavedMessages(auth.user.userId);
    return { success: true, statusCode: 200, data: result.saved || [], meta: this.createMeta() };
  }

  async getDisappearingPolicy(authHeader: string | undefined, conversationId: string): Promise<ApiResponseEnvelope<{ duration: DisappearingMessageDuration; configuredBy?: string; configuredAt?: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = this.messagesService.getDisappearingPolicy(conversationId, auth.user.userId);
    if (!result.success || result.duration === undefined) return { success: false, statusCode: result.statusCode || 400, error: { code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND', message: result.error || 'Failed to read disappearing-message policy' }, meta: this.createMeta() };
    return { success: true, statusCode: 200, data: { duration: result.duration, configuredBy: result.configuredBy, configuredAt: result.configuredAt }, meta: this.createMeta() };
  }

  async setDisappearingPolicy(authHeader: string | undefined, conversationId: string, body: UpdateDisappearingMessagesDTO): Promise<ApiResponseEnvelope<{ duration: DisappearingMessageDuration; configuredBy?: string; configuredAt?: string }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    if (!conversationId || !body || typeof body.duration !== 'number') return { success: false, statusCode: 400, error: { code: 'VALIDATION_ERROR', message: 'conversationId and a supported duration are required' }, meta: this.createMeta() };
    const result = this.messagesService.setDisappearingPolicy(conversationId, auth.user.userId, body.duration);
    if (!result.success || result.duration === undefined) return { success: false, statusCode: result.statusCode || 400, error: { code: result.statusCode === 403 ? 'FORBIDDEN' : 'BAD_REQUEST', message: result.error || 'Failed to update disappearing-message policy' }, meta: this.createMeta() };
    return { success: true, statusCode: 200, data: { duration: result.duration, configuredBy: result.configuredBy, configuredAt: result.configuredAt }, meta: this.createMeta() };
  }

  async getSyncChanges(authHeader: string | undefined, cursor?: number, limit?: number): Promise<ApiResponseEnvelope<SyncBatch> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) return auth.error!;
    const result = this.messagesService.getSyncChanges(auth.user.userId, cursor, limit);
    if (!result.success || !result.data) return { success: false, statusCode: result.statusCode || 400, error: { code: result.statusCode === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', message: result.error || 'Failed to synchronize changes' }, meta: this.createMeta() };
    return { success: true, statusCode: 200, data: result.data, meta: this.createMeta() };
  }
}
