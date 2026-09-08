import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { NotificationsService } from '../notifications/notifications.service.ts';
import {
  Message,
  SendMessageDTO,
  EditMessageDTO,
  DeleteMessageDTO,
  ReactMessageDTO,
  ForwardMessageDTO,
  MessageDetailsResponse,
  SavedMessage,
  MessageReaction,
  PaginatedMessagesResult,
  RealtimeSyncResponsePayload,
  RealtimeMessageStatusUpdateEvent,
  RealtimeMessageBatchStatusUpdateEvent,
  SyncEvent,
} from '../../../../../packages/shared-types/src/index.ts';
import { LinksService } from '../links/links.service.ts';
import { InMemoryInteractiveMessageRepository, InteractiveMessageRepository } from './interactive.repository.ts';
import { PostgresInteractiveMessageRepository } from './postgres-interactive.repository.ts';
import { AbuseControlService, ABUSE_POLICIES } from '../abuse/abuse.service.ts';

export class MessagesService {
  private links: LinksService;
  private interactiveRepository: InteractiveMessageRepository;
  private abuse = new AbuseControlService();

  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private realtime: RealtimeService = RealtimeService.getInstance()
  ) {
    this.links = new LinksService(this.store, this.realtime);
    this.interactiveRepository = process.env.INTERACTIVE_REPOSITORY === 'postgres' ? new PostgresInteractiveMessageRepository() : new InMemoryInteractiveMessageRepository();
  }

  private recordSyncEvent(input: Omit<SyncEvent, 'sequence' | 'eventId' | 'createdAt'>): void {
    const event = this.store.recordSyncEvent(input);
    void this.interactiveRepository.persistSyncEvent(event).catch(() => {});
  }

  /**
   * Sends a message in a conversation with server-side validation, blocking check,
   * idempotency, and immediate realtime broadcast to participants.
   */
  public sendMessage(
    conversationId: string,
    senderId: string,
    dto: SendMessageDTO
  ): { success: boolean; message?: Message; error?: string; statusCode?: number; deduplicated?: boolean } {
    const limit = this.abuse.check(ABUSE_POLICIES.messageSend, { accountId: senderId });
    if (!limit.allowed) return { success: false, error: 'Message rate limit exceeded', statusCode: 429 };
    const result = this.store.sendMessage(conversationId, senderId, dto);

    // If message successfully created (and not deduplicated old submission), broadcast via Realtime
    if (result.success && result.message && !result.deduplicated) {
      this.realtime.broadcastMessage(conversationId, result.message);
      this.recordSyncEvent({ eventType: 'message:received', conversationId, entityId: result.message.id, actorId: senderId, payload: { message: result.message } });
      void this.links.enrichMessage(conversationId, result.message.id, senderId, result.message.content);
      if (result.message.poll) void this.interactiveRepository.persistPoll(result.message.poll, result.message.mentions).catch(() => {});
      if (result.message.expiresAt) void this.interactiveRepository.persistMessageExpiry(result.message.id, result.message.expiresAt).catch(() => {});

      // Step 11: Dispatch notifications to conversation participants
      try {
        const senderProfile = this.store.findProfileByUserId(senderId);
        const senderName = senderProfile?.fullName || 'Someone';
        const members = this.store.getActiveConversationMembers(conversationId);
        const notifService = NotificationsService.getInstance();
        const snippet = result.message.content || 'Sent an attachment';

        for (const m of members) {
          if (m.userId !== senderId) {
            notifService.notifyNewMessage(
              conversationId,
              senderId,
              senderName,
              m.userId,
              snippet,
              !!result.message.replyToId
            ).catch(() => {});
          }
        }
      } catch (err) {
        // Non-blocking notification dispatch
      }
    }

    return result;
  }

  /**
   * Retrieves messages with cursor-based pagination
   */
  public getConversationMessages(
    conversationId: string,
    callerId: string,
    cursor?: string,
    limit?: number
  ): { success: boolean; data?: PaginatedMessagesResult; error?: string; statusCode?: number } {
    if (!this.store.isConversationMember(conversationId, callerId)) return this.store.getConversationMessages(conversationId, callerId, cursor, limit);
    const expiredIds = this.store.expireMessagesInConversation(conversationId);
    for (const messageId of expiredIds) {
      const expired = this.store.getMessageById(messageId);
      if (expired) {
        void this.interactiveRepository.persistDeletion(expired).catch(() => {});
        this.realtime.broadcastMessageExpired(conversationId, messageId, expired.deletedAt || new Date().toISOString());
        this.recordSyncEvent({ eventType: 'message:expired', conversationId, entityId: messageId, actorId: expired.senderId, payload: { messageId, conversationId, deletedAt: expired.deletedAt } });
      }
    }
    return this.store.getConversationMessages(conversationId, callerId, cursor, limit);
  }

  public getDisappearingPolicy(conversationId: string, userId: string) {
    return this.store.getDisappearingPolicy(conversationId, userId);
  }

  public setDisappearingPolicy(conversationId: string, userId: string, duration: import('../../../../../packages/shared-types/src/index.ts').DisappearingMessageDuration) {
    const result = this.store.setDisappearingPolicy(conversationId, userId, duration);
    if (result.success && result.duration !== undefined && result.configuredAt) void this.interactiveRepository.persistDisappearingPolicy(conversationId, result.duration, userId, result.configuredAt).catch(() => {});
    return result;
  }

  /**
   * Acknowledges delivery receipt for recipient
   * Transitions SENT -> DELIVERED, and emits realtime status update
   */
  public acknowledgeDelivery(
    conversationId: string,
    recipientId: string,
    messageIds: string[]
  ): { success: boolean; updatedMessageIds: string[]; error?: string; statusCode?: number } {
    const result = this.store.acknowledgeDelivery(conversationId, recipientId, messageIds);

    if (result.success && result.updatedMessageIds.length > 0) {
      const now = new Date().toISOString();
      const roomId = `conversation:${conversationId}`;

      for (const msgId of result.updatedMessageIds) {
        const event: RealtimeMessageStatusUpdateEvent = {
          messageId: msgId,
          conversationId,
          status: 'delivered',
          userId: recipientId,
          updatedAt: now,
        };
        this.realtime.emitToRoom(roomId, 'message:status_update', event);
      }

      const batchEvent: RealtimeMessageBatchStatusUpdateEvent = {
        messageIds: result.updatedMessageIds,
        conversationId,
        status: 'delivered',
        userId: recipientId,
        updatedAt: now,
      };
      this.realtime.emitToRoom(roomId, 'message:batch_status_update', batchEvent);
    }

    return result;
  }

  /**
   * Marks conversation messages as read
   * Transitions SENT/DELIVERED -> READ, updates read position, and emits realtime events
   */
  public markConversationAsRead(
    conversationId: string,
    callerId: string,
    upToMessageId?: string
  ): {
    success: boolean;
    readMessageIds: string[];
    unreadCount: number;
    lastReadMessageId?: string;
    error?: string;
    statusCode?: number;
  } {
    const result = this.store.markConversationAsRead(conversationId, callerId, upToMessageId);

    if (result.success && result.readMessageIds.length > 0) {
      const now = new Date().toISOString();
      const roomId = `conversation:${conversationId}`;

      for (const msgId of result.readMessageIds) {
        const event: RealtimeMessageStatusUpdateEvent = {
          messageId: msgId,
          conversationId,
          status: 'read',
          userId: callerId,
          updatedAt: now,
        };
        this.realtime.emitToRoom(roomId, 'message:status_update', event);
      }

      const batchEvent: RealtimeMessageBatchStatusUpdateEvent = {
        messageIds: result.readMessageIds,
        conversationId,
        status: 'read',
        userId: callerId,
        updatedAt: now,
      };
      this.realtime.emitToRoom(roomId, 'message:batch_status_update', batchEvent);

      this.realtime.emitToRoom(roomId, 'conversation:read', {
        conversationId,
        userId: callerId,
        lastReadMessageId: result.lastReadMessageId,
        unreadCount: result.unreadCount,
      });
    }

    return result;
  }

  /**
   * Synchronizes missed messages and delivery updates upon reconnection
   */
  public syncConversation(
    conversationId: string,
    callerId: string,
    since?: string
  ): {
    success: boolean;
    data?: RealtimeSyncResponsePayload;
    error?: string;
    statusCode?: number;
  } {
    const result = this.store.syncConversation(conversationId, callerId, since);

    if (!result.success || !result.messages) {
      return {
        success: false,
        error: result.error || 'Failed to synchronize conversation',
        statusCode: result.statusCode || 400,
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        conversationId,
        messages: result.messages,
        statusUpdates: result.statusUpdates || [],
        unreadCount: result.unreadCount || 0,
        lastReadMessageId: result.lastReadMessageId,
      },
    };
  }

  /**
   * Edits message content with realtime broadcast
   */
  public editMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    dto: EditMessageDTO
  ): { success: boolean; message?: Message; error?: string; statusCode?: number } {
    const result = this.store.editMessage(conversationId, messageId, userId, dto);
    if (result.success && result.message) {
      this.realtime.broadcastMessageUpdated(conversationId, result.message);
      this.recordSyncEvent({ eventType: 'message:updated', conversationId, entityId: messageId, actorId: userId, payload: { message: result.message } });
      void this.interactiveRepository.persistEdit(result.message).catch(() => {});
    }
    return result;
  }

  /**
   * Deletes a message for self or everyone with realtime broadcast
   */
  public deleteMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    deleteFor: 'self' | 'everyone'
  ): { success: boolean; isDeletedForEveryone?: boolean; message?: Message; error?: string; statusCode?: number } {
    const result = this.store.deleteMessage(conversationId, messageId, userId, deleteFor);
    if (result.success && result.message) {
      this.realtime.broadcastMessageDeleted(
        conversationId,
        messageId,
        result.isDeletedForEveryone || false,
        userId,
        result.message.deletedAt || new Date().toISOString(),
        result.message.deletedFor
      );
      void this.interactiveRepository.persistDeletion(result.message).catch(() => {});
      this.recordSyncEvent({ eventType: 'message:deleted', conversationId, entityId: messageId, actorId: userId, payload: { messageId, conversationId, isDeletedForEveryone: result.isDeletedForEveryone, deletedAt: result.message.deletedAt } });
    }
    return result;
  }

  /**
   * Reacts or toggles emoji reaction with realtime broadcast
   */
  public reactToMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    dto: ReactMessageDTO
  ): {
    success: boolean;
    action?: 'added' | 'removed' | 'updated';
    emoji?: string;
    reactions?: MessageReaction[];
    message?: Message;
    error?: string;
    statusCode?: number;
  } {
    const result = this.store.reactToMessage(conversationId, messageId, userId, dto.emoji);
    if (result.success && result.reactions) {
      this.realtime.broadcastMessageReaction(
        conversationId,
        messageId,
        userId,
        dto.emoji,
        result.action || 'added',
        result.reactions
      );
      this.recordSyncEvent({ eventType: 'message:reaction_updated', conversationId, entityId: messageId, actorId: userId, payload: { messageId, conversationId, reactions: result.reactions } });

      // Step 11: Notify message author if a new reaction was added
      if (result.action === 'added') {
        try {
          const targetMsg = this.store.getMessageById(messageId);
          if (targetMsg && targetMsg.senderId !== userId) {
            const reactorProfile = this.store.findProfileByUserId(userId);
            const reactorName = reactorProfile?.fullName || 'Someone';
            NotificationsService.getInstance().notifyMessageReaction(
              conversationId,
              userId,
              reactorName,
              targetMsg.senderId,
              dto.emoji,
              targetMsg.content
            ).catch(() => {});
          }
        } catch (err) {
          // Non-blocking notification dispatch
        }
      }
    }
    return result;
  }

  public votePoll(conversationId: string, pollId: string, userId: string, optionIds: string[]) {
    const result = this.store.votePoll(conversationId, pollId, userId, optionIds);
    if (result.success) void this.interactiveRepository.persistVote(pollId, userId, optionIds).catch(() => {});
    if (result.success && result.poll) this.realtime.broadcastPollVote(conversationId, result.poll);
    if (result.success && result.poll) this.recordSyncEvent({ eventType: 'poll:vote', conversationId, entityId: result.poll.messageId, actorId: userId, payload: { poll: result.poll, messageId: result.poll.messageId, conversationId } });
    return result;
  }

  /**
   * Removes emoji reaction with realtime broadcast
   */
  public removeReaction(
    conversationId: string,
    messageId: string,
    userId: string,
    emoji?: string
  ): { success: boolean; reactions?: MessageReaction[]; message?: Message; error?: string; statusCode?: number } {
    const result = this.store.removeReaction(conversationId, messageId, userId, emoji);
    if (result.success && result.reactions) {
      this.realtime.broadcastMessageReaction(
        conversationId,
        messageId,
        userId,
        emoji || '',
        'removed',
        result.reactions
      );
      this.recordSyncEvent({ eventType: 'message:reaction_updated', conversationId, entityId: messageId, actorId: userId, payload: { messageId, conversationId, reactions: result.reactions } });
    }
    return result;
  }

  /**
   * Forwards a message to multiple target conversations with realtime delivery
   */
  public forwardMessage(
    sourceConversationId: string,
    messageId: string,
    userId: string,
    dto: ForwardMessageDTO
  ): { success: boolean; forwardedMessages?: Message[]; error?: string; statusCode?: number } {
    const result = this.store.forwardMessage(sourceConversationId, messageId, dto.targetConversationIds, userId);
    if (result.success && result.forwardedMessages) {
      for (const fwdMsg of result.forwardedMessages) {
        this.realtime.broadcastMessage(fwdMsg.conversationId, fwdMsg);
      }
      this.realtime.broadcastMessageForwarded(
        sourceConversationId,
        dto.targetConversationIds,
        result.forwardedMessages.map((m) => m.id),
        userId
      );
    }
    return result;
  }

  /**
   * Retrieves message delivery/read recipient breakdown
   */
  public getMessageDetails(
    conversationId: string,
    messageId: string,
    userId: string
  ): { success: boolean; data?: MessageDetailsResponse; error?: string; statusCode?: number } {
    return this.store.getMessageDetails(conversationId, messageId, userId);
  }

  public pinMessage(conversationId: string, messageId: string, userId: string, pinned: boolean) {
    const result = pinned
      ? this.store.pinMessage(conversationId, messageId, userId)
      : this.store.unpinMessage(conversationId, messageId, userId);
    if (result.success) {
      if (pinned) void this.interactiveRepository.persistPin(conversationId, messageId, userId, result.pinnedAt).catch(() => {});
      else void this.interactiveRepository.removePin(conversationId, messageId).catch(() => {});
      this.realtime.broadcastMessagePin(conversationId, messageId, pinned, userId, result.pinnedAt);
      this.recordSyncEvent({ eventType: pinned ? 'message:pinned' : 'message:unpinned', conversationId, entityId: messageId, actorId: userId, payload: { messageId, conversationId, pinned, pinnedBy: result.pinnedBy, pinnedAt: result.pinnedAt } });
    }
    return result;
  }

  public saveMessage(conversationId: string, messageId: string, userId: string) {
    const result = this.store.saveMessageForUser(conversationId, messageId, userId);
    if (result.success && result.saved) void this.interactiveRepository.persistSavedMessage(result.saved).catch(() => {});
    if (result.success) this.recordSyncEvent({ eventType: 'message:saved', conversationId, entityId: messageId, actorId: userId, targetAccountId: userId, payload: { messageId, conversationId } });
    return result;
  }

  public unsaveMessage(messageId: string, userId: string) {
    const result = this.store.unsaveMessage(messageId, userId);
    if (result.success) void this.interactiveRepository.removeSavedMessage(userId, messageId).catch(() => {});
    if (result.success) this.recordSyncEvent({ eventType: 'message:unsaved', entityId: messageId, actorId: userId, targetAccountId: userId, payload: { messageId } });
    return result;
  }

  public getSavedMessages(userId: string): { success: boolean; saved?: SavedMessage[]; error?: string; statusCode?: number } {
    return this.store.getSavedMessages(userId);
  }

  public getSyncChanges(accountId: string, cursor?: number, limit?: number) {
    return this.store.getSyncChanges(accountId, cursor, limit);
  }
}
