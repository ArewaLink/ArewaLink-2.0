import { Pool } from 'pg';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { PostgresNotificationPreferencesRepository } from '../../apps/api/src/modules/notifications/postgres-notification-preferences.repository.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { PushDeliveryService } from '../../apps/api/src/modules/notifications/push-delivery.service.ts';
import {
  NotificationCategory,
  NotificationChannel,
  NotificationFrequency,
  NotificationPriority,
  NotificationType,
} from '../../packages/shared-types/src/notification.ts';

const API_BASE_URL = 'http://localhost:4000/api/v1';
const TEST_CREDENTIALS = {
  identifier: '+234 801 234 5678',
  password: 'ArewaPass2026!',
  deviceName: 'Step46 Test Workstation',
  platform: 'web',
};


const DB_CONFIG = {
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USER ?? 'arewalink_app',
  password: process.env.DB_PASSWORD ?? 'ArewaLink_Local_2026!',
  database: process.env.DB_NAME ?? 'arewalink_v2_db',
  ssl: process.env.DB_SSL_MODE === 'require',
};

async function fetchJson<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let payload: any = text;
  try {
    payload = JSON.parse(text);
  } catch {
    // leave raw text for diagnostics
  }

  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || `HTTP ${response.status}`;
    throw new Error(`${response.status} ${path}: ${message}`);
  }

  return payload;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function verifyMigrationObjects(): Promise<void> {
  const pool = new Pool(DB_CONFIG);

  try {
    const columnQuery = await pool.query(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'notification_preferences'
       ORDER BY ordinal_position`
    );

    const columns = new Set(columnQuery.rows.map((row) => row.column_name));

    assert(columns.has('frequency'), 'notification_preferences.frequency column is missing');
    assert(columns.has('delivery_channels'), 'notification_preferences.delivery_channels column is missing');

    const notificationEventsQuery = await pool.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = 'notification_events'`
    );

    assert(notificationEventsQuery.rows.length === 1, 'notification_events table is missing');

    const indexQuery = await pool.query(
      `SELECT indexname
       FROM pg_indexes
       WHERE schemaname = 'public'
         AND tablename = 'notification_events'
       ORDER BY indexname`
    );

    const indexes = new Set(indexQuery.rows.map((row) => row.indexname));
    assert(indexes.has('idx_notification_events_user_idempotency_key'), 'notification_events uniqueness index is missing');
    assert(indexes.has('idx_notification_events_user_occurred_at'), 'notification_events user/occurred_at index is missing');
    assert(indexes.has('idx_notification_events_category'), 'notification_events category index is missing');
    assert(indexes.has('idx_notification_events_priority'), 'notification_events priority index is missing');
  } finally {
    await pool.end();
  }
}

async function testNotificationIntelligence(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 46: Notification Intelligence & Preference Optimization';
  let persistencePool: Pool | undefined;
  let cleanupUserId: string | undefined;

  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const notifService = NotificationsService.getInstance();

    const loginRes = await fetchJson<any>('/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(TEST_CREDENTIALS),
    });

    assert(loginRes?.success, 'Auth login endpoint did not return success');
    assert(loginRes?.data?.tokens?.accessToken, 'Auth login did not return an access token');

    const token = loginRes.data.tokens.accessToken;
    const userId = loginRes.data.user.userId;

    cleanupUserId = userId;
    persistencePool = new Pool(DB_CONFIG);
    await persistencePool.query(
      'DELETE FROM notification_preferences WHERE user_id = $1::uuid',
      [userId],
    );

    const prefsRes = await fetchJson<any>('/notification-preferences', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    assert(prefsRes?.data && prefsRes.data.userId, 'GET /notification-preferences did not return a preferences object');
    assert(prefsRes.data.frequency === NotificationFrequency.IMMEDIATE, 'Default frequency should be immediate');
    assert(prefsRes.data.deliveryChannels?.in_app === true, 'Default in_app channel should be enabled');
    assert(prefsRes.data.deliveryChannels?.push === true, 'Default push channel should be enabled');
    assert(prefsRes.data.deliveryChannels?.email === false, 'Default email channel should be disabled');
    assert(prefsRes.data.deliveryChannels?.sms === false, 'Default SMS channel should be disabled');
    const initialPreferences = prefsRes.data;

    const categoriesRes = await fetchJson<any>('/notifications/categories', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    assert(Array.isArray(categoriesRes?.data), 'GET /notifications/categories did not return an array');
    assert(categoriesRes.data.some((category: any) => category.value === NotificationCategory.MESSAGE), 'MESSAGE category should be exposed');
    assert(categoriesRes.data.some((category: any) => category.value === NotificationCategory.SECURITY), 'SECURITY category should be exposed');

    const updatedPrefsPayload = {
      messages: false,
      groups: false,
      reactions: false,
      messagePreviews: false,
      frequency: NotificationFrequency.DIGEST,
      deliveryChannels: {
        in_app: true,
        push: false,
        email: true,
        sms: false,
      },
    };

    const updateRes = await fetchJson<any>('/notification-preferences', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updatedPrefsPayload),
    });

    assert(updateRes?.data?.messages === false, 'messages preference did not persist after update');
    assert(updateRes?.data?.groups === false, 'groups preference did not persist after update');
    assert(updateRes?.data?.reactions === false, 'reactions preference did not persist after update');
    assert(updateRes?.data?.frequency === NotificationFrequency.DIGEST, 'frequency preference did not persist after update');

    const reloadedPrefsRes = await fetchJson<any>('/notification-preferences', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    assert(reloadedPrefsRes?.data?.messages === false, 'updated preferences were not reloaded from the API');
    assert(reloadedPrefsRes?.data?.deliveryChannels?.push === false, 'push delivery channel did not persist');
    assert(reloadedPrefsRes?.data?.deliveryChannels?.email === true, 'email delivery channel did not persist');

    assert(persistencePool, 'Persistence pool was not initialized');
    const durablePreferencesService = new NotificationsService(
      store,
      undefined,
      undefined,
      new PostgresNotificationPreferencesRepository(persistencePool),
    );
    const preferencesFromFreshService = await durablePreferencesService.getPreferences(userId);
    assert(preferencesFromFreshService.frequency === NotificationFrequency.DIGEST, 'DIGEST did not persist through a fresh repository/service instance');
    assert(preferencesFromFreshService.deliveryChannels?.push === false && preferencesFromFreshService.deliveryChannels.email === true, 'Delivery channels did not persist through a fresh repository/service instance');

    const ownershipAttempt = await fetchJson<any>('/notification-preferences', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'a2222222-2222-4222-8222-222222222222', messages: true }),
    });
    assert(ownershipAttempt?.success === false && ownershipAttempt.statusCode === 400, 'Preference update accepted a body-supplied userId');
    const afterOwnershipAttempt = await fetchJson<any>('/notification-preferences', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert(afterOwnershipAttempt?.data?.userId === userId && afterOwnershipAttempt?.data?.messages === false, 'Body-supplied userId changed or exposed another user preference');

    const eligibilityRes = await fetchJson<any>('/notifications/eligibility', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        category: NotificationCategory.MESSAGE,
        channel: NotificationChannel.IN_APP,
      }),
    });

    assert(eligibilityRes?.data?.eligible === false, 'message category should be ineligible after disabling messages');
    assert(eligibilityRes?.data?.reason === 'CATEGORY_DISABLED', 'message category should be rejected for category-disabled reason');

    const enabledPrefs = await fetchJson<any>('/notification-preferences', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: true,
        groups: true,
        reactions: true,
        frequency: NotificationFrequency.IMMEDIATE,
        deliveryChannels: {
          in_app: true,
          push: true,
          email: false,
          sms: false,
        },
      }),
    });

    assert(enabledPrefs?.data?.messages === true, 'messages preference could not be re-enabled for follow-up checks');

    await fetchJson('/notification-preferences', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ deliveryChannels: { push: false, in_app: true, email: false, sms: false } }),
    });
    const pushChannelEligibility = await fetchJson<any>('/notifications/eligibility', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: NotificationCategory.MESSAGE, channel: NotificationChannel.PUSH }),
    });
    assert(pushChannelEligibility?.data?.eligible === false && pushChannelEligibility?.data?.reason === 'CHANNEL_DISABLED', 'Disabled push channel remained eligible');
    const emailChannelEligibility = await fetchJson<any>('/notifications/eligibility', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: NotificationCategory.MESSAGE, channel: NotificationChannel.EMAIL }),
    });
    assert(emailChannelEligibility?.data?.eligible === false && emailChannelEligibility?.data?.reason === 'CHANNEL_DISABLED', 'Disabled email channel remained eligible');

    const testRealtime = new RealtimeService(store);
    let inAppDispatchCount = 0;
    const captureInApp = () => { inAppDispatchCount += 1; };
    testRealtime.on(`user:${userId}:notification:new`, captureInApp);
    let stubPushCalls: number = 0;
    const stubPush = {
      deliverPushNotification: async () => {
        stubPushCalls += 1;
        return { successfulTokenIds: [], failedTokenIds: [], simulatedDeliveries: [], providerResults: [] };
      },
    } as unknown as PushDeliveryService;
    const channelPolicyService = new NotificationsService(
      store,
      testRealtime,
      stubPush,
      new PostgresNotificationPreferencesRepository(persistencePool),
    );
    const pushDisabledDispatch = await channelPolicyService.dispatchNotification({
      recipientId: userId,
      type: NotificationType.MESSAGE,
      category: NotificationCategory.MESSAGE,
      title: 'Step 46 push policy test',
      body: 'Push is disabled; in-app remains enabled.',
    });
    assert(pushDisabledDispatch.suppressedPush && !pushDisabledDispatch.suppressedInApp, 'Dispatch did not suppress only the disabled push channel');
    assert(inAppDispatchCount === 1, 'Disabled push dispatched externally or suppressed the in-app channel');
    assert(stubPushCalls === 0, 'Disabled push dispatched externally or suppressed the in-app channel');

    await channelPolicyService.updatePreferences(userId, {
      deliveryChannels: { in_app: false, push: true },
      quietHoursEnabled: false,
    });
    const inAppDisabledDispatch = await channelPolicyService.dispatchNotification({
      recipientId: userId,
      type: NotificationType.MESSAGE,
      category: NotificationCategory.MESSAGE,
      title: 'Step 46 in-app policy test',
      body: 'In-app is disabled; push remains eligible.',
    });
    assert(inAppDisabledDispatch.suppressedInApp && !inAppDisabledDispatch.suppressedPush, 'Dispatch did not suppress only the disabled in-app channel');
    assert(inAppDispatchCount === 1, 'Disabled in-app channel was emitted or enabled push was not invoked');
    const observedPushCalls = Number(stubPushCalls);
    if (observedPushCalls !== 1) {
      throw new Error('Disabled in-app channel was emitted or enabled push was not invoked');
    }
    testRealtime.off(`user:${userId}:notification:new`, captureInApp);

    await channelPolicyService.updatePreferences(userId, {
      deliveryChannels: { in_app: true, push: true, email: false, sms: false },
    });

    const quietHoursRes = await fetchJson<any>('/notification-preferences', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        quietHoursEnabled: true,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        quietHoursTimezone: 'Africa/Lagos',
      }),
    });

    assert(quietHoursRes?.data?.quietHoursEnabled === true, 'quiet hours preference did not persist');

    const quietEligibilityPush = await fetchJson<any>('/notifications/eligibility', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        category: NotificationCategory.MESSAGE,
        channel: NotificationChannel.PUSH,
      }),
    });

    const servicePrefs = quietHoursRes.data;
    const quietHoursActiveNow = notifService.isQuietHoursActive(servicePrefs, new Date());

    assert(
      quietEligibilityPush?.data?.eligible === !quietHoursActiveNow,
      'push eligibility should match the current runtime quiet-hours evaluation'
    );
    assert(
      quietEligibilityPush?.data?.reason === (quietHoursActiveNow ? 'QUIET_HOURS_ACTIVE' : undefined),
      'push eligibility should return the current runtime quiet-hours reason when active'
    );

    const quietEligibilityInApp = await fetchJson<any>('/notifications/eligibility', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        category: NotificationCategory.MESSAGE,
        channel: NotificationChannel.IN_APP,
      }),
    });

    assert(quietEligibilityInApp?.data?.eligible === true, 'in-app notifications should remain eligible during quiet hours');

    const criticalEligibility = await fetchJson<any>('/notifications/eligibility', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        category: NotificationCategory.MESSAGE,
        channel: NotificationChannel.PUSH,
        priority: NotificationPriority.CRITICAL,
      }),
    });

    assert(criticalEligibility?.data?.eligible === true, 'critical priority notifications should bypass quiet-hours suppression');

    const notificationsRes = await fetchJson<any>('/notifications', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    assert(notificationsRes?.data?.notifications && Array.isArray(notificationsRes.data.notifications), 'GET /notifications did not return a notification list');

    const unreadCountRes = await fetchJson<any>('/notifications/unread-count', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    assert(typeof unreadCountRes?.data?.unreadCount === 'number', 'GET /notifications/unread-count did not return a numeric unread count');

    if (notificationsRes.data.notifications.length > 0) {
      const firstNotificationId = notificationsRes.data.notifications[0].id;
      const readRes = await fetchJson<any>(`/notifications/${firstNotificationId}/read`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      assert(readRes?.data?.notification?.isRead === true, 'PATCH /notifications/:id/read did not mark the notification as read');
      assert(typeof readRes?.data?.unreadCount === 'number', 'PATCH /notifications/:id/read did not return unreadCount');
    }

    await verifyMigrationObjects();

    const unauthenticatedResponse = await fetch(`${API_BASE_URL}/notification-preferences`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer invalid-token',
      },
    });

    const unauthenticatedText = await unauthenticatedResponse.text();
    let unauthenticated: any = unauthenticatedText;

    try {
      unauthenticated = JSON.parse(unauthenticatedText);
    } catch {
      // leave the raw payload for diagnostics
    }

    assert(
      unauthenticatedResponse.status === 200 &&
        unauthenticated?.success === false &&
        unauthenticated?.statusCode === 401 &&
        unauthenticated?.error?.code === 'INVALID_TOKEN',
      `Invalid authentication should be rejected by the API guard, received ${unauthenticatedResponse.status}: ${unauthenticatedText}`
    );

    assert(servicePrefs.userId === userId, 'NotificationsService should expose the current user preferences');
    assert(servicePrefs.messages === true, 'NotificationsService should reflect the re-enabled messages preference');
    assert(servicePrefs.quietHoursEnabled === true, 'NotificationsService should reflect the re-enabled quiet-hours preference');
    assert(servicePrefs.quietHoursStart === '22:00', 'NotificationsService should retain the configured quiet-hours start');
    assert(servicePrefs.quietHoursEnd === '07:00', 'NotificationsService should retain the configured quiet-hours end');
    assert(servicePrefs.quietHoursTimezone === 'Africa/Lagos', 'NotificationsService should retain the configured quiet-hours timezone');

    const fixedDate = new Date('2026-09-11T23:30:00Z');
    const serviceQuietHours = notifService.isQuietHoursActive(servicePrefs, fixedDate);
    assert(serviceQuietHours === true, 'NotificationsService quiet-hours helper should detect overnight quiet hours correctly');

    await fetchJson('/notification-preferences', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: initialPreferences.messages,
        groups: initialPreferences.groups,
        calls: initialPreferences.calls,
        mentions: initialPreferences.mentions,
        connections: initialPreferences.connections,
        reactions: initialPreferences.reactions,
        sound: initialPreferences.sound,
        vibration: initialPreferences.vibration,
        messagePreviews: initialPreferences.messagePreviews,
        quietHoursEnabled: initialPreferences.quietHoursEnabled,
        quietHoursStart: initialPreferences.quietHoursStart,
        quietHoursEnd: initialPreferences.quietHoursEnd,
        quietHoursTimezone: initialPreferences.quietHoursTimezone,
        frequency: initialPreferences.frequency,
        deliveryChannels: initialPreferences.deliveryChannels,
      }),
    });

    return { name, passed: true };
  } catch (error: any) {
    return {
      name,
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    if (persistencePool) {
      try {
        if (cleanupUserId) {
          await persistencePool.query(
            'DELETE FROM notification_preferences WHERE user_id = $1::uuid',
            [cleanupUserId],
          );
        }
      } finally {
        await persistencePool.end();
      }
    }
  }
}

if (process.argv[1]?.includes('notification-intelligence.test.ts')) {
  testNotificationIntelligence()
    .then((result) => {
      console.log(`================================================================`);
      console.log(`STEP 46: Notification Intelligence & Preference Optimization`);
      console.log(`================================================================`);
      console.log(result.passed ? `ÃƒÂ¢Ã…â€œÃ¢â‚¬Â¦ [PASS] ${result.name}` : `ÃƒÂ¢Ã‚ÂÃ…â€™ [FAIL] ${result.name}: ${result.error}`);
      if (!result.passed) {
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error('Unhandled error in Step 46 test:', error);
      process.exitCode = 1;
    });
}

export { testNotificationIntelligence };

