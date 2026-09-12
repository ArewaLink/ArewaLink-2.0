export type PushProviderName = 'fcm' | 'apns' | 'web-push';

export type PushDeliveryState = 'pending' | 'processing' | 'delivered' | 'failed' | 'skipped' | 'unavailable';

export interface PushDeviceRegistration {
  id: string;
  userId: string;
  platform: 'android' | 'ios' | 'web';
  provider: PushProviderName;
  token: string;
  deviceId?: string;
  appVersion?: string;
  isActive: boolean;
  createdAt: string;
  lastSeenAt?: string;
}

export interface PushNotificationPayload {
  notificationId: string;
  category: string;
  title: string;
  body: string;
  route?: string;
  routeParams?: Record<string, string>;
  entityId?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface PushProviderResult {
  provider: PushProviderName;
  state: PushDeliveryState;
  statusCode?: number;
  messageId?: string;
  reason?: string;
  deliveredAt?: string;
}

export interface PushProviderConfig {
  enabled: boolean;
  projectId?: string;
  apiKey?: string;
  bundleId?: string;
  teamId?: string;
  topic?: string;
  endpoint?: string;
}

export interface DeepLinkDestination {
  route: string;
  entityType?: string;
  entityId?: string;
  params?: Record<string, string>;
  fallbackRoute: string;
}
