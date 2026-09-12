import { DevicePlatform } from './enums.ts';

export { DevicePlatform as PushPlatform };

export enum NotificationType {
  MESSAGE = 'message',
  REPLY = 'reply',
  REACTION = 'reaction',
  MENTION = 'mention',
  GROUP_MESSAGE = 'group_message',
  GROUP_INVITE = 'group_invite',
  GROUP_MEMBER_JOINED = 'group_member_joined',
  GROUP_ADMIN_PROMOTED = 'group_admin_promoted',
  CONNECTION_REQUEST = 'connection_request',
  CONNECTION_ACCEPTED = 'connection_accepted',
  CALL_INCOMING = 'call_incoming',
  CALL_MISSED = 'call_missed',
  STATUS_REACTION = 'status_reaction',
  STATUS_REPLY = 'status_reply',
  SECURITY_NEW_LOGIN = 'security_new_login',
  SECURITY_PASSWORD_CHANGED = 'security_password_changed',
  SYSTEM_ANNOUNCEMENT = 'system_announcement',
}

export enum NotificationCategory {
  ALL = 'all',
  MESSAGE = 'message',
  GROUP = 'group',
  MENTION = 'mention',
  CONNECTION = 'connection',
  CALL = 'call',
  STATUS = 'status',
  SECURITY = 'security',
  SYSTEM = 'system',
}

export enum NotificationPriority {
  CRITICAL = 'critical',
  HIGH = 'high',
  NORMAL = 'normal',
  LOW = 'low',
}

export enum NotificationChannel {
  IN_APP = 'in_app',
  PUSH = 'push',
  EMAIL = 'email',
  SMS = 'sms',
}

export enum NotificationFrequency {
  IMMEDIATE = 'immediate',
  REDUCED = 'reduced',
  DIGEST = 'digest',
}

export enum NotificationDeliveryStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  UNAVAILABLE = 'unavailable',
}

export interface NotificationMetadata {
  conversationId?: string;
  messageId?: string;
  actorName?: string;
  actorAvatar?: string;
  actorHandle?: string;
  groupName?: string;
  groupId?: string;
  callId?: string;
  deviceInfo?: string;
  ipAddress?: string;
  location?: string;
  deepLink?: string;
  route?: string;
  routeParams?: Record<string, string>;
  idempotencyKey?: string;
  provider?: string;
  [key: string]: any;
}

export interface Notification {
  id: string;
  recipientId: string;
  actorId?: string;
  type: NotificationType;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  body: string;
  metadata: NotificationMetadata;
  targetEntityReference?: {
    entityType: 'conversation' | 'user' | 'group' | 'security' | 'system' | 'call' | 'status';
    entityId: string;
  };
  isRead: boolean;
  readAt?: string;
  createdAt: string;
  expiresAt?: string;
  deliveryStatus?: NotificationDeliveryStatus;
}

export interface NotificationPreferences {
  userId: string;
  messages: boolean;
  groups: boolean;
  calls: boolean;
  mentions: boolean;
  connections: boolean;
  reactions: boolean;
  security: boolean; // Immutable true for critical security alerts
  sound: boolean;
  vibration: boolean;
  messagePreviews: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "22:00"
  quietHoursEnd: string; // "07:00"
  quietHoursTimezone: string; // e.g. "Africa/Lagos" or "UTC"
  frequency?: NotificationFrequency;
  deliveryChannels?: Partial<Record<NotificationChannel, boolean>>;
  updatedAt: string;
}

export interface DeviceToken {
  id: string;
  userId: string;
  platform: DevicePlatform;
  token: string;
  deviceId?: string;
  isActive: boolean;
  createdAt: string;
  lastUsedAt: string;
}

export interface RegisterDeviceTokenDTO {
  platform: DevicePlatform;
  token: string;
  deviceId?: string;
}

export interface UpdateNotificationPreferencesDTO {
  messages?: boolean;
  groups?: boolean;
  calls?: boolean;
  mentions?: boolean;
  connections?: boolean;
  reactions?: boolean;
  sound?: boolean;
  vibration?: boolean;
  messagePreviews?: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  quietHoursTimezone?: string;
  frequency?: NotificationFrequency;
  deliveryChannels?: Partial<Record<NotificationChannel, boolean>>;
}

export interface GetNotificationsQueryDTO {
  category?: NotificationCategory;
  unreadOnly?: boolean;
  cursor?: string;
  limit?: number;
}

export interface PaginatedNotificationsResult {
  notifications: Notification[];
  nextCursor?: string;
  totalUnread: number;
  hasMore: boolean;
}

export interface MarkNotificationsReadDTO {
  notificationIds?: string[];
  all?: boolean;
  category?: NotificationCategory;
}

export interface NotificationCategoryDefinition {
  value: NotificationCategory;
  label: string;
  description: string;
  supportedChannels?: NotificationChannel[];
}

export interface NotificationEligibilityRequest {
  category?: NotificationCategory;
  type?: NotificationType;
  priority?: NotificationPriority;
  channel?: NotificationChannel;
  userId?: string;
}

export interface NotificationEligibilityResult {
  eligible: boolean;
  reason?: string;
  quietHoursActive: boolean;
  suppressedByPreferences: boolean;
  categoryEnabled: boolean;
  channelAllowed: boolean;
}
