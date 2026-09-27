import { AuthStore } from '../auth/auth.store.ts';
import { RealtimeService } from '../realtime/realtime.service.ts';
import { PushDeliveryService } from './push-delivery.service.ts';
import {
  AuthStoreNotificationPreferencesRepository,
  NotificationPreferencesRepository,
  PostgresNotificationPreferencesRepository,
} from './postgres-notification-preferences.repository.ts';
import {
  Notification,
  NotificationType,
  NotificationCategory,
  NotificationPriority,
  NotificationPreferences,
  DeviceToken,
  NotificationDeliveryStatus,
  RegisterDeviceTokenDTO,
  UpdateNotificationPreferencesDTO,
  GetNotificationsQueryDTO,
  PaginatedNotificationsResult,
  NotificationChannel,
  NotificationFrequency,
  NotificationEligibilityRequest,
  NotificationEligibilityResult,
} from '../../../../../packages/shared-types/src/index.ts';

export interface DispatchNotificationDTO {
  recipientId: string;
  actorId?: string;
  type: NotificationType;
  category: NotificationCategory;
  priority?: NotificationPriority;
  title: string;
  body: string;
  metadata?: Record<string, any>;
  targetEntityReference?: {
    entityType: 'conversation' | 'user' | 'group' | 'security' | 'system' | 'call' | 'status';
    entityId: string;
  };
  expiresAt?: string;
}

/**
 * Notifications Engine & Delivery Service (Step 11)
 * Coordinates persistent alerts, real-time socket events, push notification abstractions,
 * quiet hours, privacy-aware message previews, and device token lifecycle.
 */
export class NotificationsService {
  private static instance: NotificationsService;
  private store: AuthStore;
  private realtime: RealtimeService;
  private pushDelivery: PushDeliveryService;
  private preferencesRepository: NotificationPreferencesRepository;
  private preferenceSnapshots = new Map<string, NotificationPreferences>();

  constructor(
    store?: AuthStore,
    realtime?: RealtimeService,
    pushDelivery?: PushDeliveryService,
    preferencesRepository?: NotificationPreferencesRepository,
  ) {
    this.store = store || AuthStore.getInstance();
    this.realtime = realtime || RealtimeService.getInstance();
    this.pushDelivery = pushDelivery || PushDeliveryService.getInstance();
    this.preferencesRepository = preferencesRepository || new PostgresNotificationPreferencesRepository();
  }

  public static getInstance(): NotificationsService {
    if (!NotificationsService.instance) {
      NotificationsService.instance = new NotificationsService();
    }
    return NotificationsService.instance;
  }

  /**
   * Retrieves paginated notifications for a recipient
   */
  public getNotifications(
    userId: string,
    query?: GetNotificationsQueryDTO
  ): PaginatedNotificationsResult {
    return this.store.getNotifications(userId, query);
  }

  /**
   * Retrieves server-authoritative unread notification count
   */
  public getUnreadCount(userId: string): number {
    return this.store.getUnreadNotificationCount(userId);
  }

  /**
   * Marks a single notification as read and emits realtime synchronization
   */
  public markAsRead(
    userId: string,
    notificationId: string
  ): {
    success: boolean;
    unreadCount: number;
    notification?: Notification;
    error?: string;
    statusCode?: number;
  } {
    const result = this.store.markNotificationAsRead(userId, notificationId);
    if (result.success) {
      const now = new Date().toISOString();
      this.realtime.emitToUser(userId, 'notification:read', {
        notificationId,
        unreadCount: result.unreadCount,
        userId,
        readAt: now,
      });
      this.realtime.emitToUser(userId, 'notification:unread-count', {
        userId,
        unreadCount: result.unreadCount,
      });
    }
    return result;
  }

  /**
   * Marks all notifications (optionally filtered by category) as read
   */
  public markAllAsRead(
    userId: string,
    category?: NotificationCategory
  ): { success: boolean; readCount: number; unreadCount: number } {
    const result = this.store.markAllNotificationsAsRead(userId, category);
    if (result.success) {
      const now = new Date().toISOString();
      this.realtime.emitToUser(userId, 'notification:read', {
        allRead: true,
        category,
        unreadCount: result.unreadCount,
        userId,
        readAt: now,
      });
      this.realtime.emitToUser(userId, 'notification:unread-count', {
        userId,
        unreadCount: result.unreadCount,
      });
    }
    return result;
  }

  /**
   * Deletes a notification belonging to the recipient
   */
  public deleteNotification(
    userId: string,
    notificationId: string
  ): { success: boolean; unreadCount: number; error?: string; statusCode?: number } {
    const result = this.store.deleteNotification(userId, notificationId);
    if (result.success) {
      this.realtime.emitToUser(userId, 'notification:unread-count', {
        userId,
        unreadCount: result.unreadCount,
      });
    }
    return result;
  }

  /**
   * Retrieves user notification preferences
   */
  public async getPreferences(userId: string): Promise<NotificationPreferences> {
    const preferences = await this.preferencesRepository.findByUserId(userId);
    if (preferences) {
      this.preferenceSnapshots.set(userId, preferences);
      return preferences;
    }

    if (this.store.findAccountById(userId)) {
      const fallbackPreferences = this.store.getNotificationPreferences(userId);
      this.preferenceSnapshots.set(userId, fallbackPreferences);
      return fallbackPreferences;
    }

    const createdPreferences = await this.preferencesRepository.createDefaultForUser(userId);
    this.preferenceSnapshots.set(userId, createdPreferences);
    return createdPreferences;
  }
  /**
   * Updates user notification preferences
   */
  public async updatePreferences(
    userId: string,
    updates: UpdateNotificationPreferencesDTO
  ): Promise<NotificationPreferences> {
    validatePreferenceUpdates(updates);

    try {
      const preferences = await this.preferencesRepository.update(userId, updates);
      this.preferenceSnapshots.set(userId, preferences);
      return preferences;
    } catch (error: any) {
      const fallbackToAuthStore =
        (error?.statusCode === 404 || error?.message === 'NOTIFICATION_PREFERENCES_USER_NOT_FOUND') &&
        !!this.store.findAccountById(userId);

      if (fallbackToAuthStore) {
        const preferences = this.store.updateNotificationPreferences(userId, updates);
        this.preferenceSnapshots.set(userId, preferences);
        return preferences;
      }

      throw error;
    }
  }

  /**
   * Evaluates notification eligibility for the authenticated user.
   * This is the rule-based intelligence boundary for Step 46.
   */
  public async evaluateNotificationEligibility(
    request: NotificationEligibilityRequest
  ): Promise<NotificationEligibilityResult> {
    if (!request.userId) {
      return {
        eligible: false,
        reason: 'USER_NOT_AUTHENTICATED',
        quietHoursActive: false,
        suppressedByPreferences: true,
        categoryEnabled: false,
        channelAllowed: false,
      };
    }

    const prefs = await this.getPreferences(request.userId);
    const category = request.category ?? NotificationCategory.ALL;
    const categoryEnabled = this.isCategoryEnabled(prefs, category);
    const channel = request.channel ?? NotificationChannel.IN_APP;
    const channelAllowed = this.isChannelAllowed(prefs, channel);
    const quietHoursActive = this.isQuietHoursActive(prefs);

    const isCriticalSecurity = category === NotificationCategory.SECURITY || request.priority === NotificationPriority.CRITICAL;
    const channelSuppressesQuietHours = channel !== NotificationChannel.IN_APP && quietHoursActive && !isCriticalSecurity;

    const eligible = categoryEnabled && channelAllowed && !channelSuppressesQuietHours;

    return {
      eligible,
      reason: eligible
        ? undefined
        : channelSuppressesQuietHours
          ? 'QUIET_HOURS_ACTIVE'
          : !categoryEnabled
            ? 'CATEGORY_DISABLED'
            : 'CHANNEL_DISABLED',
      quietHoursActive,
      suppressedByPreferences: !categoryEnabled || !channelAllowed,
      categoryEnabled,
      channelAllowed,
    };
  }

  private isCategoryEnabled(prefs: NotificationPreferences, category: NotificationCategory): boolean {
    if (category === NotificationCategory.ALL) return true;
    if (category === NotificationCategory.MESSAGE) return prefs.messages;
    if (category === NotificationCategory.GROUP) return prefs.groups;
    if (category === NotificationCategory.CALL) return prefs.calls;
    if (category === NotificationCategory.MENTION) return prefs.mentions;
    if (category === NotificationCategory.CONNECTION) return prefs.connections;
    if (category === NotificationCategory.SECURITY) return prefs.security;
    if (category === NotificationCategory.SYSTEM) return true;
    if (category === NotificationCategory.STATUS) return true;
    return true;
  }

  private isChannelAllowed(prefs: NotificationPreferences, channel: NotificationChannel): boolean {
    const deliveryChannels = prefs.deliveryChannels ?? {
      [NotificationChannel.IN_APP]: true,
      [NotificationChannel.PUSH]: true,
      [NotificationChannel.EMAIL]: false,
      [NotificationChannel.SMS]: false,
    };

    if (channel === NotificationChannel.IN_APP) return deliveryChannels.in_app ?? true;
    if (channel === NotificationChannel.PUSH) return deliveryChannels.push ?? true;
    if (channel === NotificationChannel.EMAIL) return deliveryChannels.email ?? false;
    if (channel === NotificationChannel.SMS) return deliveryChannels.sms ?? false;

    return true;
  }

  /**
   * Registers a device push token
   */
  public registerDeviceToken(
    userId: string,
    dto: RegisterDeviceTokenDTO
  ): DeviceToken {
    return this.store.registerDeviceToken(userId, dto);
  }

  /**
   * Unregisters a device push token
   */
  public unregisterDeviceToken(
    userId: string,
    tokenId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    return this.store.unregisterDeviceToken(userId, tokenId);
  }

  /**
   * Retrieves active device push tokens for a user
   */
  public getUserDeviceTokens(userId: string): DeviceToken[] {
    return this.store.getUserActiveDeviceTokens(userId);
  }

  /**
   * Dispatches a notification: stores in database, emits realtime socket event,
   * and triggers sanitized push delivery if eligible.
   */
  public async dispatchNotification(
    params: DispatchNotificationDTO
  ): Promise<{
    notification: Notification;
    suppressedPush: boolean;
    suppressedInApp: boolean;
    suppressedByPreferences: boolean;
    providerResults?: Array<{ provider: string; state: string; statusCode?: number; reason?: string; deliveredAt?: string }>;
  }> {
    const cachedPreferences = this.preferenceSnapshots.get(params.recipientId);
    const preferences = cachedPreferences || await this.getPreferences(params.recipientId);
    const creationResult = this.store.createNotification(params, preferences);
    const { notification, suppressedPush, suppressedInApp, suppressedByPreferences } = creationResult;
    notification.deliveryStatus = NotificationDeliveryStatus.PENDING;

    if (!suppressedInApp) {
      const unreadCount = this.store.getUnreadNotificationCount(params.recipientId);

      // 1. Emit realtime socket notification event to user
      this.realtime.emitToUser(params.recipientId, 'notification:new', {
        notification,
        unreadCount,
      });

      this.realtime.emitToUser(params.recipientId, 'notification:unread-count', {
        userId: params.recipientId,
        unreadCount,
      });

    }

    if (suppressedPush) {
      notification.deliveryStatus = NotificationDeliveryStatus.SKIPPED;
    } else if (!suppressedPush) {
      const activeTokens = this.store.getUserActiveDeviceTokens(params.recipientId);
      if (activeTokens.length > 0) {
        const deliveryResult = await this.pushDelivery.deliverPushNotification(activeTokens, notification);
        notification.deliveryStatus = deliveryResult.failedTokenIds.length === activeTokens.length
          ? NotificationDeliveryStatus.UNAVAILABLE
          : deliveryResult.successfulTokenIds.length > 0
            ? NotificationDeliveryStatus.DELIVERED
            : NotificationDeliveryStatus.SKIPPED;
        notification.metadata = {
          ...notification.metadata,
          provider: deliveryResult.providerResults[0]?.provider ?? 'unavailable',
          deliveryStatus: notification.deliveryStatus,
        };
        (creationResult as any).providerResults = deliveryResult.providerResults;
      } else {
        notification.deliveryStatus = NotificationDeliveryStatus.SKIPPED;
        notification.metadata = {
          ...notification.metadata,
          provider: 'none',
          deliveryStatus: NotificationDeliveryStatus.SKIPPED,
        };
      }
    }

    if (suppressedByPreferences) notification.deliveryStatus = NotificationDeliveryStatus.SKIPPED;

    return creationResult;
  }

  /**
   * Checks whether quiet hours is currently active for the given preferences.
   */
  public isQuietHoursActive(prefs: NotificationPreferences, now: Date = new Date()): boolean {
    if (!prefs.quietHoursEnabled) return false;
    if (!prefs.quietHoursStart || !prefs.quietHoursEnd) return false;

    try {
      const [startH, startM] = prefs.quietHoursStart.split(':').map((value) => Number.parseInt(value, 10) || 0);
      const [endH, endM] = prefs.quietHoursEnd.split(':').map((value) => Number.parseInt(value, 10) || 0);
      const timeZone = prefs.quietHoursTimezone || 'UTC';

      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const parts = formatter.formatToParts(now);
      const currentHour = Number.parseInt(parts.find((part) => part.type === 'hour')?.value ?? '0', 10);
      const currentMinute = Number.parseInt(parts.find((part) => part.type === 'minute')?.value ?? '0', 10);

      const currentVal = currentHour * 60 + currentMinute;
      const startVal = startH * 60 + startM;
      const endVal = endH * 60 + endM;

      if (startVal < endVal) {
        return currentVal >= startVal && currentVal < endVal;
      }

      return currentVal >= startVal || currentVal < endVal;
    } catch {
      return false;
    }
  }

  /**
   * Helper: Dispatches new message notification to a recipient
   */
  public async notifyNewMessage(
    conversationId: string,
    senderId: string,
    senderName: string,
    recipientId: string,
    messageContent: string,
    isReply?: boolean
  ): Promise<Notification | null> {
    if (senderId === recipientId) return null;

    const result = await this.dispatchNotification({
      recipientId,
      actorId: senderId,
      type: isReply ? NotificationType.REPLY : NotificationType.MESSAGE,
      category: NotificationCategory.MESSAGE,
      priority: NotificationPriority.NORMAL,
      title: isReply ? `${senderName} replied to your message` : senderName,
      body: messageContent,
      metadata: {
        conversationId,
        actorName: senderName,
        deepLink: `/chats/${conversationId}`,
      },
      targetEntityReference: {
        entityType: 'conversation',
        entityId: conversationId,
      },
    });
    return result.notification;
  }

  /**
   * Helper: Dispatches message reaction notification
   */
  public async notifyMessageReaction(
    conversationId: string,
    actorId: string,
    actorName: string,
    recipientId: string,
    emoji: string,
    messageSnippet?: string
  ): Promise<Notification | null> {
    if (actorId === recipientId) return null;

    const result = await this.dispatchNotification({
      recipientId,
      actorId,
      type: NotificationType.REACTION,
      category: NotificationCategory.MESSAGE,
      priority: NotificationPriority.LOW,
      title: `${actorName} reacted to your message`,
      body: `${actorName} reacted with ${emoji}${messageSnippet ? `: "${messageSnippet.substring(0, 40)}..."` : ''}`,
      metadata: {
        conversationId,
        actorName,
        emoji,
        deepLink: `/chats/${conversationId}`,
      },
      targetEntityReference: {
        entityType: 'conversation',
        entityId: conversationId,
      },
    });
    return result.notification;
  }

  /**
   * Helper: Dispatches connection request notification
   */
  public async notifyConnectionRequest(
    requesterId: string,
    requesterName: string,
    requesterHandle: string,
    addresseeId: string
  ): Promise<Notification | null> {
    if (requesterId === addresseeId) return null;

    const result = await this.dispatchNotification({
      recipientId: addresseeId,
      actorId: requesterId,
      type: NotificationType.CONNECTION_REQUEST,
      category: NotificationCategory.CONNECTION,
      priority: NotificationPriority.HIGH,
      title: 'New Connection Request',
      body: `${requesterName} (@${requesterHandle}) wants to connect with you on ArewaLink.`,
      metadata: {
        actorName: requesterName,
        actorHandle: requesterHandle,
        deepLink: '/contacts',
      },
      targetEntityReference: {
        entityType: 'user',
        entityId: requesterId,
      },
    });
    return result.notification;
  }

  /**
   * Helper: Dispatches connection accepted notification
   */
  public async notifyConnectionAccepted(
    accepterId: string,
    accepterName: string,
    accepterHandle: string,
    requesterId: string
  ): Promise<Notification | null> {
    if (accepterId === requesterId) return null;

    const result = await this.dispatchNotification({
      recipientId: requesterId,
      actorId: accepterId,
      type: NotificationType.CONNECTION_ACCEPTED,
      category: NotificationCategory.CONNECTION,
      priority: NotificationPriority.NORMAL,
      title: 'Connection Accepted',
      body: `${accepterName} (@${accepterHandle}) accepted your connection request.`,
      metadata: {
        actorName: accepterName,
        actorHandle: accepterHandle,
        deepLink: `/contacts`,
      },
      targetEntityReference: {
        entityType: 'user',
        entityId: accepterId,
      },
    });
    return result.notification;
  }

  /**
   * Helper: Dispatches critical security alert for new logins
   */
  public async notifySecurityLogin(
    userId: string,
    deviceInfo: string,
    ipAddress?: string,
    location?: string
  ): Promise<Notification | null> {
    const result = await this.dispatchNotification({
      recipientId: userId,
      type: NotificationType.SECURITY_NEW_LOGIN,
      category: NotificationCategory.SECURITY,
      priority: NotificationPriority.CRITICAL, // Always critical
      title: 'Security Alert: New Sign-In Detected',
      body: `A new session was authenticated for your account from ${deviceInfo}${location ? ` near ${location}` : ''}.`,
      metadata: {
        deviceInfo,
        ipAddress: ipAddress || 'Unknown',
        location: location || 'Nigeria',
        deepLink: '/settings/sessions',
      },
      targetEntityReference: {
        entityType: 'security',
        entityId: `sec_${Date.now()}`,
      },
    });
    return result.notification;
  }
}

const preferenceBooleanFields = [
  'messages', 'groups', 'calls', 'mentions', 'connections', 'reactions', 'sound', 'vibration',
  'messagePreviews', 'quietHoursEnabled',
] as const;

const allowedPreferenceFields = new Set<string>([
  ...preferenceBooleanFields,
  'quietHoursStart',
  'quietHoursEnd',
  'quietHoursTimezone',
  'frequency',
  'deliveryChannels',
]);

function invalidPreferenceUpdate(message: string): Error {
  return Object.assign(new Error(message), { statusCode: 400, code: 'VALIDATION_ERROR' });
}

function validatePreferenceUpdates(updates: UpdateNotificationPreferencesDTO): void {
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw invalidPreferenceUpdate('Notification preference updates must be an object.');
  }
  for (const [key, value] of Object.entries(updates)) {
    if (!allowedPreferenceFields.has(key)) throw invalidPreferenceUpdate(`Unsupported notification preference: ${key}.`);
    if ((preferenceBooleanFields as readonly string[]).includes(key) && typeof value !== 'boolean') {
      throw invalidPreferenceUpdate(`${key} must be a boolean.`);
    }
  }

  if (updates.frequency !== undefined && !Object.values(NotificationFrequency).includes(updates.frequency)) {
    throw invalidPreferenceUpdate('frequency must be immediate, reduced, or digest.');
  }

  if (updates.deliveryChannels !== undefined) {
    if (!updates.deliveryChannels || typeof updates.deliveryChannels !== 'object' || Array.isArray(updates.deliveryChannels)) {
      throw invalidPreferenceUpdate('deliveryChannels must be an object.');
    }
    const channels = new Set<string>(Object.values(NotificationChannel));
    for (const [channel, enabled] of Object.entries(updates.deliveryChannels)) {
      if (!channels.has(channel)) throw invalidPreferenceUpdate(`Unsupported delivery channel: ${channel}.`);
      if (typeof enabled !== 'boolean') throw invalidPreferenceUpdate(`${channel} delivery setting must be a boolean.`);
    }
  }

  for (const [field, value] of [
    ['quietHoursStart', updates.quietHoursStart],
    ['quietHoursEnd', updates.quietHoursEnd],
  ] as const) {
    if (value !== undefined && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      throw invalidPreferenceUpdate(`${field} must use HH:mm format.`);
    }
  }

  if (updates.quietHoursTimezone !== undefined) {
    if (typeof updates.quietHoursTimezone !== 'string' || !updates.quietHoursTimezone.trim()) {
      throw invalidPreferenceUpdate('quietHoursTimezone must be a non-empty string.');
    }
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: updates.quietHoursTimezone });
    } catch {
      throw invalidPreferenceUpdate('quietHoursTimezone must be a valid IANA timezone.');
    }
  }

  for (const [field, value] of [
    ['quietHoursStart', updates.quietHoursStart],
    ['quietHoursEnd', updates.quietHoursEnd],
  ] as const) {
    if (value !== undefined && typeof value !== 'string') {
      throw invalidPreferenceUpdate(`${field} must be a string in HH:mm format.`);
    }
  }
}
