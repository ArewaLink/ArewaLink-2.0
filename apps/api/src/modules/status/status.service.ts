import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { NotificationsService } from '../notifications/notifications.service.ts';
import {
  Status,
  StatusView,
  StatusReaction,
  StatusFeedResponse,
  CreateStatusDTO,
  ReplyStatusDTO,
  StatusVisibility,
  MessageType,
  NotificationType,
  NotificationCategory,
  NotificationPriority,
  Conversation,
  Message,
} from '../../../../../packages/shared-types/src/index.ts';

/**
 * Service orchestrating Ephemeral Status / Stories lifecycle,
 * server-authoritative privacy, 24-hour expiration, reactions, replies,
 * realtime broadcasts, and notification dispatch.
 */
export class StatusService {
  private static instance: StatusService;
  private store: AuthStore;
  private realtime: RealtimeService;
  private notifications: NotificationsService;
  private expirationInterval: NodeJS.Timeout | null = null;

  constructor(
    store?: AuthStore,
    realtime?: RealtimeService,
    notifications?: NotificationsService
  ) {
    this.store = store || AuthStore.getInstance();
    this.realtime = realtime || RealtimeService.getInstance();
    this.notifications = notifications || NotificationsService.getInstance();
    this.startExpirationWorker();
  }

  public static getInstance(): StatusService {
    if (!StatusService.instance) {
      StatusService.instance = new StatusService();
    }
    return StatusService.instance;
  }

  /**
   * Initializes the recurring server-authoritative background worker
   * that sweeps expired statuses every 60 seconds.
   */
  public startExpirationWorker(intervalMs: number = 60000): void {
    if (this.expirationInterval) return;
    this.expirationInterval = setInterval(() => {
      this.sweepExpiredStatuses();
    }, intervalMs);

    // Unref so Node process does not hang in tests/cli
    if (this.expirationInterval.unref) {
      this.expirationInterval.unref();
    }
  }

  /**
   * Stops background worker (useful for testing cleanup)
   */
  public stopExpirationWorker(): void {
    if (this.expirationInterval) {
      clearInterval(this.expirationInterval);
      this.expirationInterval = null;
    }
  }

  /**
   * Sweeps active statuses and marks expired ones.
   * Broadcasts realtime expiration events for any transitioned statuses.
   */
  public sweepExpiredStatuses(): { expiredCount: number; expiredIds: string[] } {
    const { expiredCount, expiredIds } = this.store.expireStatuses();
    if (expiredCount > 0) {
      for (const id of expiredIds) {
        this.realtime.emit('status:expired', { statusId: id });
      }
    }
    return { expiredCount, expiredIds };
  }

  /**
   * Creates a new status and emits realtime updates to authorized audiences
   */
  public createStatus(
    userId: string,
    data: CreateStatusDTO
  ): { success: boolean; status?: Status; error?: string; statusCode?: number } {
    const result = this.store.createStatus(userId, data);
    if (!result.success || !result.status) {
      return result;
    }

    const createdStatus = result.status;

    // Realtime notification broadcast based on audience rules
    if (createdStatus.visibility === StatusVisibility.EVERYONE) {
      for (const targetId of this.store.getActiveAccountIds()) {
        if (!this.store.isBlockedBidirectional(userId, targetId)) {
          this.realtime.emitToUser(targetId, 'status:created', { status: this.publicStatus(createdStatus), creatorId: userId });
        }
      }
    } else if (createdStatus.visibility === StatusVisibility.MY_CONNECTIONS) {
      for (const targetId of createdStatus.allowedUserIds || []) {
        if (!this.store.isBlockedBidirectional(userId, targetId)) {
          this.realtime.emitToUser(targetId, 'status:created', {
          status: this.publicStatus(createdStatus),
          creatorId: userId,
          });
        }
      }
    } else if (createdStatus.visibility === StatusVisibility.CUSTOM && createdStatus.allowedUserIds) {
      for (const targetId of createdStatus.allowedUserIds) {
        this.realtime.emitToUser(targetId, 'status:created', {
          status: this.publicStatus(createdStatus),
          creatorId: userId,
        });
      }
    }

    // Always emit back to creator
    this.realtime.emitToUser(userId, 'status:created', {
      status: this.publicStatus(createdStatus),
      creatorId: userId,
    });

    return result;
  }

  /**
   * Retrieves status by ID enforcing privacy barriers
   */
  public getStatusById(
    statusId: string,
    callerId: string
  ): { success: boolean; status?: Status; error?: string; statusCode?: number } {
    return this.store.getStatusById(statusId, callerId);
  }

  /**
   * Records view on a status.
   * Emits realtime event to the status author if this is a fresh view.
   */
  public recordStatusView(
    statusId: string,
    viewerId: string
  ): { success: boolean; view?: StatusView; isNewView: boolean; viewsCount?: number; error?: string; statusCode?: number } {
    const result = this.store.recordStatusView(statusId, viewerId);
    if (result.success && result.isNewView) {
      // Look up status to identify author
      const statusRes = this.store.getStatusById(statusId, viewerId);
      if (statusRes.success && statusRes.status) {
        const authorId = statusRes.status.userId;
        this.realtime.emitToUser(authorId, 'status:viewed', {
          statusId,
          viewerId,
          viewsCount: result.viewsCount || 1,
          viewedAt: result.view?.viewedAt || new Date().toISOString(),
        });
      }
    }
    return result;
  }

  /**
   * Retrieves viewers list for a status.
   * Protected by strict IDOR check (author only).
   */
  public getStatusViewers(
    statusId: string,
    callerId: string
  ): { success: boolean; views?: StatusView[]; viewsCount?: number; error?: string; statusCode?: number } {
    return this.store.getStatusViewers(statusId, callerId);
  }

  /**
   * Adds or updates a reaction on an active status.
   * Emits realtime event and dispatches notification to status owner.
   */
  public addStatusReaction(
    statusId: string,
    userId: string,
    reaction: string
  ): {
    success: boolean;
    reactionRecord?: StatusReaction;
    action?: 'added' | 'updated';
    reactionsCount?: number;
    error?: string;
    statusCode?: number;
  } {
    const result = this.store.addStatusReaction(statusId, userId, reaction);
    if (!result.success) {
      return result;
    }

    const statusRes = this.store.getStatusById(statusId, userId);
    if (statusRes.success && statusRes.status) {
      const authorId = statusRes.status.userId;

      // Realtime event to story owner
      this.realtime.emitToUser(authorId, 'status:reaction', {
        statusId,
        userId,
        reaction,
        action: result.action || 'added',
        reactionsCount: result.reactionsCount || 1,
      });

      // Dispatch notification if reactor is not the owner
      if (authorId !== userId) {
        const actorProfile = this.store.findProfileByUserId(userId);
        const actorName = actorProfile?.fullName || actorProfile?.handle || 'A connection';
        const snippet = statusRes.status.content
          ? `"${statusRes.status.content.slice(0, 30)}${statusRes.status.content.length > 30 ? '...' : ''}"`
          : 'your media status';

        this.notifications.dispatchNotification({
          recipientId: authorId,
          actorId: userId,
          type: NotificationType.STATUS_REACTION,
          category: NotificationCategory.STATUS,
          priority: NotificationPriority.NORMAL,
          title: `${actorName} reacted to your story`,
          body: `${reaction} on ${snippet}`,
          metadata: {
            statusId,
            reaction,
            actorName,
            actorAvatar: actorProfile?.avatarUrl,
          },
          targetEntityReference: {
            entityType: 'status',
            entityId: statusId,
          },
        });
      }
    }

    return result;
  }

  /**
   * Removes reaction from status
   */
  public removeStatusReaction(
    statusId: string,
    userId: string
  ): { success: boolean; reactionsCount?: number; error?: string; statusCode?: number } {
    const result = this.store.removeStatusReaction(statusId, userId);
    if (result.success) {
      const statusRes = this.store.getStatusById(statusId, userId);
      if (statusRes.success && statusRes.status) {
        this.realtime.emitToUser(statusRes.status.userId, 'status:reaction_removed', {
          statusId,
          userId,
          reactionsCount: result.reactionsCount || 0,
        });
      }
    }
    return result;
  }

  /**
   * Replies to a status.
   * Creates or locates the direct 1-to-1 conversation between replier and author,
   * posts message referencing the status, broadcasts message in realtime,
   * and triggers high-priority notification to the story author.
   */
  public replyToStatus(
    statusId: string,
    senderId: string,
    dto: ReplyStatusDTO
  ): {
    success: boolean;
    conversation?: Conversation;
    message?: Message;
    error?: string;
    statusCode?: number;
  } {
    const content = dto.content ? dto.content.trim() : '';
    if (!content) {
      return { success: false, error: 'Reply content cannot be empty', statusCode: 400 };
    }

    // Validate access to target status
    const statusRes = this.store.getStatusById(statusId, senderId);
    if (!statusRes.success || !statusRes.status) {
      return {
        success: false,
        error: statusRes.error || 'Target status not found or inaccessible',
        statusCode: statusRes.statusCode || 404,
      };
    }

    const status = statusRes.status;
    const authorId = status.userId;

    // Get or atomically create 1-to-1 direct conversation with author
    const directRes = this.store.getOrCreateDirectConversation(senderId, authorId);
    if (!directRes.success || !directRes.conversation) {
      return {
        success: false,
        error: directRes.error || 'Failed to initialize conversation with status author',
        statusCode: directRes.statusCode || 400,
      };
    }

    const conversationId = directRes.conversation.id;

    // Format reply message referencing the ephemeral story
    const statusSnippet = status.content
      ? `"${status.content.slice(0, 45)}${status.content.length > 45 ? '...' : ''}"`
      : `[${status.type} status]`;

    const formattedContent = `[Story Reply: ${statusSnippet}] ${content}`;

    const messageResult = this.store.sendMessage(conversationId, senderId, {
      type: MessageType.TEXT,
      content: formattedContent,
    });

    if (!messageResult.success || !messageResult.message) {
      return {
        success: false,
        error: messageResult.error || 'Failed to dispatch story reply message',
        statusCode: messageResult.statusCode || 400,
      };
    }

    // Broadcast message to direct conversation
    this.realtime.broadcastMessage(conversationId, messageResult.message);

    // Emit dedicated status:reply event to author
    this.realtime.emitToUser(authorId, 'status:reply', {
      statusId,
      senderId,
      conversationId,
      messageId: messageResult.message.id,
      content,
    });

    // Dispatch status reply notification
    if (authorId !== senderId) {
      const senderProfile = this.store.findProfileByUserId(senderId);
      const senderName = senderProfile?.fullName || senderProfile?.handle || 'A connection';

      this.notifications.dispatchNotification({
        recipientId: authorId,
        actorId: senderId,
        type: NotificationType.STATUS_REPLY,
        category: NotificationCategory.STATUS,
        priority: NotificationPriority.HIGH,
        title: `${senderName} replied to your story`,
        body: `"${content}" in response to: ${statusSnippet}`,
        metadata: {
          statusId,
          conversationId,
          messageId: messageResult.message.id,
          actorName: senderName,
          actorAvatar: senderProfile?.avatarUrl,
        },
        targetEntityReference: {
          entityType: 'status',
          entityId: statusId,
        },
      });
    }

    return {
      success: true,
      conversation: directRes.conversation,
      message: messageResult.message,
      statusCode: 201,
    };
  }

  /**
   * Retrieves authoritative status feed for caller
   */
  public getStatusFeed(
    callerId: string
  ): { success: boolean; feed: StatusFeedResponse; statusCode?: number } {
    return this.store.getStatusFeed(callerId);
  }

  /**
   * Deletes a status and emits deletion event
   */
  public deleteStatus(
    statusId: string,
    callerId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    const result = this.store.deleteStatus(statusId, callerId);
    if (result.success) {
      this.realtime.emit('status:deleted', { statusId, userId: callerId });
    }
    return result;
  }

  private publicStatus(status: Status): Status {
    const sanitized = { ...status };
    delete sanitized.allowedUserIds;
    delete sanitized.excludedUserIds;
    return sanitized;
  }
}
