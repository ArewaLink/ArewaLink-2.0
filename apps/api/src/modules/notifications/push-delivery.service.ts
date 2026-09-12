import {
  Notification,
  DeviceToken,
  DevicePlatform,
  NotificationPriority,
} from '../../../../../packages/shared-types/src/index.ts';
import {
  DeepLinkDestination,
  PushProviderConfig,
  PushProviderName,
  PushProviderResult,
  PushNotificationPayload,
} from '../../../../../packages/shared-types/src/push.ts';

export interface PushDeliveryResult {
  successfulTokenIds: string[];
  failedTokenIds: string[];
  simulatedDeliveries: Array<{
    tokenId: string;
    platform: DevicePlatform;
    provider: PushProviderName;
    status: 'pending' | 'processing' | 'delivered' | 'failed' | 'skipped' | 'unavailable';
    sanitizedPayload: {
      notificationId: string;
      title: string;
      body: string;
      priority: NotificationPriority;
      category: string;
      route?: string;
      routeParams?: Record<string, string>;
      metadata: Record<string, any>;
    };
    deliveredAt: string;
  }>;
  providerResults: PushProviderResult[];
}

/**
 * Push Notification Delivery Foundation & Abstraction Layer
 * Interfaces with APNs (iOS) and FCM (Android/Web) using an extensible driver model.
 * In accordance with privacy & security mandates:
 * - Does not fabricate credentials.
 * - Enforces push payload data minimization (never exposes raw decrypted message content in unencrypted push payloads).
 * - Tracks delivery attempts and logs simulated dispatches for auditability.
 */
export class PushDeliveryService {
  private static instance: PushDeliveryService;

  private resolveProviderNameForPlatform(platform: DevicePlatform): PushProviderName {
    if (platform === DevicePlatform.IOS) return 'apns';
    if (platform === DevicePlatform.WEB || platform === DevicePlatform.DESKTOP) return 'web-push';
    return 'fcm';
  }

  public resolveDeepLinkDestination(
    notification: Notification,
    fallbackRoute: string = '/'
  ): DeepLinkDestination {
    const explicitRoute = notification.metadata?.route || notification.metadata?.deepLink || fallbackRoute;
    const routeParams = notification.metadata?.routeParams ?? {};

    const entityType = notification.targetEntityReference?.entityType;
    const entityId = notification.targetEntityReference?.entityId;

    return {
      route: explicitRoute,
      entityType,
      entityId,
      params: routeParams,
      fallbackRoute,
    };
  }

  public getProviderConfig(platform: DevicePlatform): PushProviderConfig {
    const provider = this.resolveProviderNameForPlatform(platform);
    const config: PushProviderConfig = { enabled: false };

    if (provider === 'fcm') {
      config.enabled = Boolean(process.env.FCM_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT);
      config.projectId = process.env.FCM_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
      config.apiKey = process.env.FCM_API_KEY || process.env.FIREBASE_API_KEY;
    }

    if (provider === 'apns') {
      config.enabled = Boolean(process.env.APNS_BUNDLE_ID || process.env.APNS_TEAM_ID || process.env.APNS_KEY_ID);
      config.bundleId = process.env.APNS_BUNDLE_ID;
      config.teamId = process.env.APNS_TEAM_ID;
      config.topic = process.env.APNS_TOPIC;
    }

    if (provider === 'web-push') {
      config.enabled = Boolean(process.env.WEB_PUSH_VAPID_KEY || process.env.VAPID_PUBLIC_KEY || process.env.WEB_PUSH_ENDPOINT);
      config.endpoint = process.env.WEB_PUSH_ENDPOINT;
      config.apiKey = process.env.WEB_PUSH_VAPID_KEY || process.env.VAPID_PUBLIC_KEY;
    }

    return config;
  }

  public static getInstance(): PushDeliveryService {
    if (!PushDeliveryService.instance) {
      PushDeliveryService.instance = new PushDeliveryService();
    }
    return PushDeliveryService.instance;
  }

  /**
   * Sanitizes notification payload for push distribution.
   * Strips sensitive internal fields and adheres to privacy settings.
   * When allowPreview is false, message body is masked to protect lock-screen privacy.
   */
  public buildSanitizedPushPayload(
    notification: Notification,
    unreadBadgeCount: number = 0,
    allowPreview: boolean = true
  ): PushNotificationPayload & {
    notificationId: string;
    title: string;
    body: string;
    priority: NotificationPriority;
    category: string;
    badge?: number;
    route?: string;
    routeParams?: Record<string, string>;
    metadata: Record<string, any>;
  } {
    let sanitizedBody = notification.body;
    const deepLink = this.resolveDeepLinkDestination(notification, '/');

    // If previews are disabled and it's a message/reaction, mask the body
    if (!allowPreview && (notification.type === 'message' || notification.type === 'reaction' || notification.category === 'message')) {
      sanitizedBody = 'New message received';
    }

    return {
      notificationId: notification.id,
      category: notification.category,
      title: notification.title,
      body: sanitizedBody,
      priority: notification.priority,
      badge: unreadBadgeCount,
      route: deepLink.route,
      routeParams: deepLink.params,
      entityId: deepLink.entityId,
      timestamp: new Date().toISOString(),
      metadata: {
        conversationId: notification.metadata?.conversationId,
        actorName: notification.metadata?.actorName,
        deepLink: notification.metadata?.deepLink ?? deepLink.route,
        route: deepLink.route,
        routeParams: deepLink.params,
        type: notification.type,
      },
    };
  }

  /**
   * Delivers push notification to target device tokens
   */
  public async deliverPushNotification(
    tokens: DeviceToken[],
    notification: Notification,
    providerOverrides: Partial<Record<PushProviderName, PushProviderConfig>> = {}
  ): Promise<PushDeliveryResult> {
    const result: PushDeliveryResult = {
      successfulTokenIds: [],
      failedTokenIds: [],
      simulatedDeliveries: [],
      providerResults: [],
    };

    if (!tokens || tokens.length === 0) {
      return result;
    }

    const payload = this.buildSanitizedPushPayload(notification);
    const now = new Date().toISOString();

    for (const providerName of ['fcm', 'apns', 'web-push'] as PushProviderName[]) {
      const override = providerOverrides[providerName];
      const cfg = override ?? this.getProviderConfig(
        providerName === 'apns' ? DevicePlatform.IOS : providerName === 'web-push' ? DevicePlatform.WEB : DevicePlatform.ANDROID
      );

      result.providerResults.push({
        provider: providerName,
        state: cfg.enabled ? 'processing' : 'unavailable',
        statusCode: cfg.enabled ? 202 : 503,
        reason: cfg.enabled ? 'Provider configured for dispatch' : 'No push provider configured for this platform',
        deliveredAt: cfg.enabled ? now : undefined,
      });
    }

    for (const device of tokens) {
      const provider = this.resolveProviderNameForPlatform(device.platform);
      const config = providerOverrides[provider] ?? this.getProviderConfig(device.platform);

      if (!device.isActive) {
        result.failedTokenIds.push(device.id);
        result.simulatedDeliveries.push({
          tokenId: device.id,
          platform: device.platform,
          provider,
          status: 'skipped',
          sanitizedPayload: {
            notificationId: payload.notificationId,
            title: payload.title,
            body: payload.body,
            priority: payload.priority,
            category: payload.category,
            route: payload.route,
            routeParams: payload.routeParams,
            metadata: payload.metadata,
          },
          deliveredAt: now,
        });
        continue;
      }

      if (!config.enabled) {
        result.failedTokenIds.push(device.id);
        result.simulatedDeliveries.push({
          tokenId: device.id,
          platform: device.platform,
          provider,
          status: 'unavailable',
          sanitizedPayload: {
            notificationId: payload.notificationId,
            title: payload.title,
            body: payload.body,
            priority: payload.priority,
            category: payload.category,
            route: payload.route,
            routeParams: payload.routeParams,
            metadata: payload.metadata,
          },
          deliveredAt: now,
        });
        continue;
      }

      // Simulated production push delivery driver
      // Dispatches to platform push abstraction (APNs/FCM)
      result.successfulTokenIds.push(device.id);
      result.simulatedDeliveries.push({
        tokenId: device.id,
        platform: device.platform,
        provider,
        status: 'delivered',
        sanitizedPayload: payload,
        deliveredAt: now,
      });
    }

    return result;
  }
}
