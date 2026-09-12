import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { PushDeliveryService } from '../../apps/api/src/modules/notifications/push-delivery.service.ts';
import { DevicePlatform, NotificationCategory, NotificationPriority, NotificationType } from '../../packages/shared-types/src/index.ts';

export async function testStep49PushNotificationsAndDeepLinkRouting(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 49: Push Notifications, FCM/APNs & Deep-Link Routing';

  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const notificationsService = NotificationsService.getInstance();
    const pushService = PushDeliveryService.getInstance();

    const recipientId = 'a1111111-1111-4111-8111-111111111111';
    const senderId = 'a2222222-2222-4222-8222-222222222222';

    notificationsService.updatePreferences(recipientId, {
      messages: true,
      groups: true,
      calls: true,
      mentions: true,
      connections: true,
      reactions: true,
      messagePreviews: true,
      quietHoursEnabled: false,
    });

    notificationsService.registerDeviceToken(recipientId, {
      platform: DevicePlatform.ANDROID,
      token: 'step49_android_fcm_token_01',
      deviceId: 'android-device-01',
    });
    notificationsService.registerDeviceToken(recipientId, {
      platform: DevicePlatform.IOS,
      token: 'step49_ios_apns_token_01',
      deviceId: 'ios-device-01',
    });

    const dispatch = await notificationsService.dispatchNotification({
      recipientId,
      actorId: senderId,
      type: NotificationType.MESSAGE,
      category: NotificationCategory.MESSAGE,
      priority: NotificationPriority.NORMAL,
      title: 'New message from Abubakar',
      body: 'This is a confidential message body.',
      metadata: {
        actorName: 'Abubakar Sadiq',
        conversationId: 'conv_step49_001',
        route: '/conversations/conv_step49_001',
        routeParams: { conversationId: 'conv_step49_001' },
      },
      targetEntityReference: {
        entityType: 'conversation',
        entityId: 'conv_step49_001',
      },
    });

    const notification = dispatch.notification;
    if (!notification || !notification.metadata?.route) {
      return { name, passed: false, error: 'Notification metadata did not include canonical route metadata for deep-link routing' };
    }

    if (notification.metadata.route !== '/conversations/conv_step49_001') {
      return { name, passed: false, error: `Expected canonical route to be preserved, got ${notification.metadata.route}` };
    }

    const payload = pushService.buildSanitizedPushPayload(notification, 1, true);
    if (!payload.route || payload.route !== '/conversations/conv_step49_001') {
      return { name, passed: false, error: 'Push payload was missing the route field required for deep-link dispatch' };
    }

    const tokens = notificationsService.getUserDeviceTokens(recipientId);
    const delivery = await pushService.deliverPushNotification(tokens, notification);

    if (!delivery.simulatedDeliveries || delivery.simulatedDeliveries.length === 0) {
      return { name, passed: false, error: 'Push delivery did not record any token deliveries' };
    }

    const unavailable = delivery.simulatedDeliveries.some((entry) => entry.status === 'unavailable');
    if (!unavailable) {
      return { name, passed: false, error: 'Expected provider unavailability state when no push provider is configured in test environment' };
    }

    if (!notification.deliveryStatus || !['delivered', 'unavailable', 'skipped'].includes(notification.deliveryStatus)) {
      return { name, passed: false, error: `Notification deliveryStatus was not recorded as a valid push state: ${notification.deliveryStatus}` };
    }

    return { name, passed: true };
  } catch (err: any) {
    return { name, passed: false, error: err?.message || String(err) };
  }
}
