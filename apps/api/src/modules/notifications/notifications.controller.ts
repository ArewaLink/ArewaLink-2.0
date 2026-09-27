import {
  ApiResponseEnvelope,
  ApiErrorEnvelope,
  Notification,
  NotificationCategory,
  NotificationPreferences,
  DeviceToken,
  RegisterDeviceTokenDTO,
  UpdateNotificationPreferencesDTO,
  GetNotificationsQueryDTO,
  PaginatedNotificationsResult,
  NotificationCategoryDefinition,
  NotificationEligibilityRequest,
  NotificationEligibilityResult,
  NotificationChannel,
  NotificationPriority,
  NotificationType,
} from '../../../../../packages/shared-types/src/index.ts';
import { NotificationsService } from './notifications.service.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { PushDeliveryService } from './push-delivery.service.ts';

export interface AuthenticatedNotificationDispatchRequest {
  type: NotificationType;
  category: NotificationCategory;
  priority?: NotificationPriority;
  title: string;
  body: string;
  actorId?: string;
  actorName?: string;
  actorHandle?: string;
  conversationId?: string;
  deepLink?: string;
}

export class NotificationsController {
  private notificationsService: NotificationsService;
  private pushDeliveryService: PushDeliveryService;

  constructor(notificationsService?: NotificationsService) {
    this.notificationsService = notificationsService || NotificationsService.getInstance();
    this.pushDeliveryService = PushDeliveryService.getInstance();
  }

  private createMeta() {
    return {
      timestamp: new Date().toISOString(),
      requestId: `req_${CryptoService.randomBytesHex(6)}`,
    };
  }

  /**
   * GET /api/v1/notifications
   * Fetch persistent notification history with optional category filtering and pagination
   */
  public async getNotifications(
    authHeader: string | undefined,
    query?: GetNotificationsQueryDTO
  ): Promise<ApiResponseEnvelope<PaginatedNotificationsResult> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.notificationsService.getNotifications(auth.user.userId, query);
    return {
      success: true,
      statusCode: 200,
      data: result,
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/notifications/unread-count
   * Fetch unread notifications count
   */
  public async getUnreadCount(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<{ unreadCount: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const unreadCount = this.notificationsService.getUnreadCount(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: { unreadCount },
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/devices
   * Fetch active push devices owned by the authenticated user.
   */
  public async getDeviceTokens(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<DeviceToken[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return {
      success: true,
      statusCode: 200,
      data: this.notificationsService.getUserDeviceTokens(auth.user.userId),
      meta: this.createMeta(),
    };
  }

  /**
   * PATCH /api/v1/notifications/:id/read
   * Mark a single notification as read
   */
  public async markAsRead(
    authHeader: string | undefined,
    notificationId: string
  ): Promise<ApiResponseEnvelope<{ unreadCount: number; notification: Notification }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.notificationsService.markAsRead(auth.user.userId, notificationId);
    if (!result.success || !result.notification) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Notification not found or access denied',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: {
        unreadCount: result.unreadCount,
        notification: result.notification,
      },
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/notifications/read-all
   * Mark all notifications (or all in a specific category) as read
   */
  public async markAllAsRead(
    authHeader: string | undefined,
    body?: { category?: NotificationCategory }
  ): Promise<ApiResponseEnvelope<{ readCount: number; unreadCount: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.notificationsService.markAllAsRead(auth.user.userId, body?.category);
    return {
      success: true,
      statusCode: 200,
      data: result,
      meta: this.createMeta(),
    };
  }

  /**
   * DELETE /api/v1/notifications/:id
   * Delete a notification
   */
  public async deleteNotification(
    authHeader: string | undefined,
    notificationId: string
  ): Promise<ApiResponseEnvelope<{ unreadCount: number }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.notificationsService.deleteNotification(auth.user.userId, notificationId);
    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Notification not found or access denied',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { unreadCount: result.unreadCount },
      meta: this.createMeta(),
    };
  }

  /**
   * GET /api/v1/notification-preferences
   * Fetch notification preferences and quiet hours configuration
   */
  public async getPreferences(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<NotificationPreferences> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const prefs = await this.notificationsService.getPreferences(auth.user.userId);
    return {
      success: true,
      statusCode: 200,
      data: prefs,
      meta: this.createMeta(),
    };
  }

  /**
   * PATCH /api/v1/notification-preferences
   * Update notification preferences & quiet hours
   */
  public async updatePreferences(
    authHeader: string | undefined,
    body: UpdateNotificationPreferencesDTO
  ): Promise<ApiResponseEnvelope<NotificationPreferences> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    try {
      const updated = await this.notificationsService.updatePreferences(auth.user.userId, body);
      return {
        success: true,
        statusCode: 200,
        data: updated,
        meta: this.createMeta(),
      };
    } catch (error) {
      const validation = error as Error & { statusCode?: number; code?: string };
      if (validation.statusCode !== 400) throw error;
      return {
        success: false,
        statusCode: 400,
        error: { code: validation.code || 'VALIDATION_ERROR', message: validation.message },
        meta: this.createMeta(),
      };
    }
  }

  /**
   * GET /api/v1/notifications/categories
   * Returns the canonical notification taxonomy for frontend rendering.
   */
  public async getCategories(
    authHeader: string | undefined
  ): Promise<ApiResponseEnvelope<NotificationCategoryDefinition[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    return {
      success: true,
      statusCode: 200,
      data: [
        { value: NotificationCategory.ALL, label: 'All Alerts', description: 'All notification categories', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.MESSAGE, label: 'Messages', description: 'Direct messages and message delivery', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.GROUP, label: 'Groups', description: 'Group conversations and channel activity', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.MENTION, label: 'Mentions', description: 'Mentions and replies', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.CONNECTION, label: 'Connections', description: 'Connection requests and social activity', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.CALL, label: 'Calls', description: 'Calls and voice meeting alerts', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.STATUS, label: 'Status', description: 'Status and story activity', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH] },
        { value: NotificationCategory.SECURITY, label: 'Security', description: 'Security and account alerts', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH, NotificationChannel.EMAIL] },
        { value: NotificationCategory.SYSTEM, label: 'System', description: 'System announcements and platform updates', supportedChannels: [NotificationChannel.IN_APP, NotificationChannel.PUSH, NotificationChannel.EMAIL] },
      ],
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/notifications/eligibility
   * Evaluates whether a notification should be surfaced for the authenticated user.
   */
  public async evaluateEligibility(
    authHeader: string | undefined,
    body: NotificationEligibilityRequest
  ): Promise<ApiResponseEnvelope<NotificationEligibilityResult> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.notificationsService.evaluateNotificationEligibility({
      ...body,
      userId: auth.user.userId,
    });

    return {
      success: true,
      statusCode: 200,
      data: result,
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/notifications/dispatch
   * Dispatch a notification to the authenticated user and return its sanitized push payload.
   */
  public async dispatchNotification(
    authHeader: string | undefined,
    body: AuthenticatedNotificationDispatchRequest
  ): Promise<ApiResponseEnvelope<{ notification: Notification; pushPayload: ReturnType<PushDeliveryService['buildSanitizedPushPayload']> }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = await this.notificationsService.dispatchNotification({
      recipientId: auth.user.userId,
      actorId: body.actorId,
      type: body.type,
      category: body.category,
      priority: body.priority,
      title: body.title,
      body: body.body,
      metadata: {
        actorName: body.actorName,
        actorHandle: body.actorHandle,
        conversationId: body.conversationId,
        deepLink: body.deepLink,
      },
      targetEntityReference: body.conversationId
        ? { entityType: 'conversation', entityId: body.conversationId }
        : undefined,
    });
    const preferences = await this.notificationsService.getPreferences(auth.user.userId);

    return {
      success: true,
      statusCode: 201,
      data: {
        notification: result.notification,
        pushPayload: this.pushDeliveryService.buildSanitizedPushPayload(
          result.notification,
          this.notificationsService.getUnreadCount(auth.user.userId),
          preferences.messagePreviews
        ),
      },
      meta: this.createMeta(),
    };
  }

  /**
   * POST /api/v1/devices/register
   * Register or update mobile/web push device token
   */
  public async registerDeviceToken(
    authHeader: string | undefined,
    body: RegisterDeviceTokenDTO
  ): Promise<ApiResponseEnvelope<DeviceToken> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    if (!body.platform || !body.token) {
      return {
        success: false,
        statusCode: 400,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Both platform and token are required for device push registration',
        },
        meta: this.createMeta(),
      };
    }

    const device = this.notificationsService.registerDeviceToken(auth.user.userId, body);
    return {
      success: true,
      statusCode: 201,
      data: device,
      meta: this.createMeta(),
    };
  }

  /**
   * DELETE /api/v1/devices/:id
   * Unregister mobile/web push device token
   */
  public async unregisterDeviceToken(
    authHeader: string | undefined,
    tokenId: string
  ): Promise<ApiResponseEnvelope<{ success: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      return auth.error!;
    }

    const result = this.notificationsService.unregisterDeviceToken(auth.user.userId, tokenId);
    if (!result.success) {
      return {
        success: false,
        statusCode: result.statusCode || 404,
        error: {
          code: result.statusCode === 403 ? 'FORBIDDEN' : 'NOT_FOUND',
          message: result.error || 'Device token not found',
        },
        meta: this.createMeta(),
      };
    }

    return {
      success: true,
      statusCode: 200,
      data: { success: true },
      meta: this.createMeta(),
    };
  }
}
