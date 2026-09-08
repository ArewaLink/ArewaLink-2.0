/**
 * ArewaLink 2.0 Shared Enums
 */

export enum UserRole {
  USER = 'user',
  MODERATOR = 'moderator',
  ADMIN = 'admin',
  SUPER_ADMIN = 'super_admin',
}

export enum AccountStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  PENDING_VERIFICATION = 'pending_verification',
  DEACTIVATED = 'deactivated',
  PENDING_DELETION = 'pending_deletion',
}

export enum ThemePreference {
  SYSTEM = 'system',
  DARK = 'dark',
  LIGHT = 'light',
}

export enum LanguagePreference {
  ENGLISH = 'en',
  HAUSA = 'ha',
  ARABIC = 'ar',
  FRENCH = 'fr',
}

export enum DevicePlatform {
  WEB = 'web',
  IOS = 'ios',
  ANDROID = 'android',
  DESKTOP = 'desktop',
}

export enum PrivacyVisibility {
  EVERYONE = 'everyone',
  CONTACTS = 'contacts',
  NOBODY = 'nobody',
}

export enum StatusType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
}

export enum StatusVisibility {
  EVERYONE = 'everyone',
  MY_CONNECTIONS = 'my_connections',
  CUSTOM = 'custom',
}

export enum StatusLifecycle {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  DELETED = 'deleted',
}

export enum ConversationType {
  DIRECT = 'direct',
  GROUP = 'group',
  CHANNEL = 'channel',
}

export enum ConversationMemberRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
}

export enum DisappearingMessageDuration {
  OFF = 0,
  HOURS_24 = 86400,
  DAYS_7 = 604800,
  DAYS_30 = 2592000,
}

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  DOCUMENT = 'document',
  FILE = 'file',
  SYSTEM = 'system',
  POLL = 'poll',
}

export enum AttachmentStatus {
  INITIALIZING = 'initializing',
  UPLOADING = 'uploading',
  UPLOADED = 'uploaded',
  PROCESSING = 'processing',
  READY = 'ready',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum MediaCategory {
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  DOCUMENT = 'document',
  FILE = 'file',
  AVATAR = 'avatar',
}

export enum MessageStatus {
  SENDING = 'sending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  READ = 'read',
  FAILED = 'failed',
}

export enum PresenceStatus {
  ONLINE = 'online',
  AWAY = 'away',
  OFFLINE = 'offline',
}

export enum CallType {
  AUDIO = 'audio',
  VOICE = 'audio',
  VIDEO = 'video',
}

export enum CallStatus {
  IDLE = 'idle',
  INITIATING = 'initiating',
  RINGING = 'ringing',
  ACCEPTED = 'accepted',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  ENDED = 'ended',
  DECLINED = 'declined',
  REJECTED = 'declined',
  MISSED = 'missed',
  BUSY = 'busy',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
}

export enum CallEndReason {
  NORMAL = 'normal',
  DECLINED = 'declined',
  MISSED = 'missed',
  BUSY = 'busy',
  CANCELLED = 'cancelled',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
  NETWORK_ERROR = 'network_error',
}

export enum RelationshipStatus {
  NONE = 'none',
  PENDING_OUTGOING = 'pending_outgoing',
  PENDING_INCOMING = 'pending_incoming',
  ACCEPTED = 'accepted',
  BLOCKED = 'blocked',
}

export enum ReportCategory {
  SPAM = 'spam',
  HARASSMENT = 'harassment',
  INAPPROPRIATE_CONTENT = 'inappropriate_content',
  IMPERSONATION = 'impersonation',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  OTHER = 'other',
}

export enum ReportStatus {
  PENDING = 'pending',
  UNDER_REVIEW = 'under_review',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
}
