import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { PushDeliveryService } from '../../apps/api/src/modules/notifications/push-delivery.service.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import {
  NotificationCategory,
  NotificationPriority,
  NotificationType,
  PushPlatform,
  MessageType,
} from '../../packages/shared-types/src/index.ts';

export async function testNotificationsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 11: Notifications, Alert Center, Preferences, Quiet Hours & Push Delivery Foundation';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const notifService = NotificationsService.getInstance();
    const pushService = PushDeliveryService.getInstance();
    const convService = new ConversationsService(store);
    const msgService = new MessagesService(store);

    const user1Id = 'a1111111-1111-4111-8111-111111111111'; // Amina
    const user2Id = 'a2222222-2222-4222-8222-222222222222'; // Abubakar

    // =========================================================================
    // 1. VERIFY SEEDED NOTIFICATIONS & RETRIEVAL
    // =========================================================================
    const initialList = notifService.getNotifications(user1Id);
    if (initialList.notifications.length === 0) {
      return { name, passed: false, error: 'Expected seeded notifications for user1, but received empty list' };
    }
    const initialUnread = notifService.getUnreadCount(user1Id);
    if (initialUnread === 0) {
      return { name, passed: false, error: 'Expected non-zero initial unread count for user1' };
    }

    // =========================================================================
    // 2. CATEGORY FILTERING & UNREAD FILTERING
    // =========================================================================
    const secList = notifService.getNotifications(user1Id, {
      category: NotificationCategory.SECURITY,
    });
    if (secList.notifications.some((n) => n.category !== NotificationCategory.SECURITY)) {
      return { name, passed: false, error: 'Category filter returned notifications of wrong category' };
    }

    const unreadList = notifService.getNotifications(user1Id, { unreadOnly: true });
    if (unreadList.notifications.some((n) => n.isRead)) {
      return { name, passed: false, error: 'unreadOnly filter returned already read notifications' };
    }

    // =========================================================================
    // 3. MARK AS READ & UNREAD COUNT DECREMENTATION
    // =========================================================================
    const firstUnread = unreadList.notifications[0];
    const markReadRes = notifService.markAsRead(user1Id, firstUnread.id);
    if (!markReadRes.success || !markReadRes.notification?.isRead) {
      return { name, passed: false, error: 'Failed to mark notification as read' };
    }

    const unreadAfterOne = notifService.getUnreadCount(user1Id);
    if (unreadAfterOne !== initialUnread - 1) {
      return {
        name,
        passed: false,
        error: `Unread count did not decrement correctly. Expected ${initialUnread - 1}, got ${unreadAfterOne}`,
      };
    }

    // =========================================================================
    // 4. MARK ALL AS READ
    // =========================================================================
    const markAllRes = notifService.markAllAsRead(user1Id);
    if (!markAllRes.success) {
      return { name, passed: false, error: 'Failed to mark all notifications as read' };
    }
    const unreadAfterAll = notifService.getUnreadCount(user1Id);
    if (unreadAfterAll !== 0) {
      return { name, passed: false, error: `Expected 0 unread after markAllAsRead, got ${unreadAfterAll}` };
    }

    // =========================================================================
    // 5. DELETE NOTIFICATION
    // =========================================================================
    const delRes = notifService.deleteNotification(user1Id, firstUnread.id);
    if (!delRes.success) {
      return { name, passed: false, error: 'Failed to delete notification' };
    }
    const postDelList = notifService.getNotifications(user1Id);
    if (postDelList.notifications.some((n) => n.id === firstUnread.id)) {
      return { name, passed: false, error: 'Deleted notification still present in user feed' };
    }

    // =========================================================================
    // 6. NOTIFICATION PREFERENCES & IMMUTABLE SECURITY ALERTS
    // =========================================================================
    const initialPrefs = await notifService.getPreferences(user1Id);
    if (!initialPrefs || initialPrefs.userId !== user1Id) {
      return { name, passed: false, error: 'Failed to get default preferences for user' };
    }

    // Update preferences (mute groups, mute reactions)
    const updatedPrefs = await notifService.updatePreferences(user1Id, {
      groups: false,
      reactions: false,
      messagePreviews: false,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      quietHoursTimezone: 'Africa/Lagos',
    });

    if (updatedPrefs.groups !== false || updatedPrefs.reactions !== false || updatedPrefs.messagePreviews !== false) {
      return { name, passed: false, error: 'Preferences failed to update mutable channels' };
    }

    if (updatedPrefs.security !== true) {
      return { name, passed: false, error: 'Security preference was altered, but must remain strictly true' };
    }

    // =========================================================================
    // 7. QUIET HOURS EVALUATION & CRITICAL SECURITY BYPASS
    // =========================================================================
    // Check quiet hours helper with custom times
    const isQuietActive = notifService.isQuietHoursActive(updatedPrefs);
    // Even if quiet hours is active or inactive, critical notifications must always dispatch:
    const criticalSecNotif = await notifService.notifySecurityLogin(
      user1Id,
      'Firefox on Android 14',
      '197.210.55.12',
      'Kaduna, Nigeria'
    );
    if (!criticalSecNotif || criticalSecNotif.priority !== NotificationPriority.CRITICAL) {
      return { name, passed: false, error: 'Critical security notification failed to dispatch' };
    }

    // Verify it arrived in feed regardless of any settings
    const secFeed = notifService.getNotifications(user1Id, { category: NotificationCategory.SECURITY });
    if (!secFeed.notifications.some((n) => n.id === criticalSecNotif.id)) {
      return { name, passed: false, error: 'Critical security notification not found in user feed' };
    }

    // =========================================================================
    // 8. PUSH NOTIFICATION SANITIZATION & PRIVACY MASKING
    // =========================================================================
    // 8a. Test with messagePreviews = false (content masked)
    const dispatchRes = await notifService.dispatchNotification({
      recipientId: user1Id,
      type: NotificationType.MESSAGE,
      category: NotificationCategory.MESSAGE,
      title: 'Confidential Message from Abubakar',
      body: 'This is private sensitive financial information',
      priority: NotificationPriority.NORMAL,
      actorId: user2Id,
    });

    const privateMsgNotif = dispatchRes.notification;
    if (!privateMsgNotif) {
      return { name, passed: false, error: 'Failed to dispatch test private message notification' };
    }

    const maskedPushPayload = pushService.buildSanitizedPushPayload(
      privateMsgNotif,
      1,
      false // messagePreviews = false
    );

    if (maskedPushPayload.body.includes('financial information')) {
      return {
        name,
        passed: false,
        error: 'CRITICAL PRIVACY LEAK: Sanitized push payload exposed private message body when previews were masked',
      };
    }
    if (!maskedPushPayload.body.includes('New message received')) {
      return {
        name,
        passed: false,
        error: `Expected masked push body to contain generic 'New message received', got: ${maskedPushPayload.body}`,
      };
    }

    // 8b. Test with messagePreviews = true (preview allowed)
    const allowedPushPayload = pushService.buildSanitizedPushPayload(
      privateMsgNotif,
      1,
      true // messagePreviews = true
    );
    if (!allowedPushPayload.body.includes('financial information')) {
      return {
        name,
        passed: false,
        error: 'Push payload did not include snippet when messagePreviews was explicitly enabled',
      };
    }

    // =========================================================================
    // 9. DEVICE TOKEN LIFECYCLE MANAGEMENT
    // =========================================================================
    const regAndroid = notifService.registerDeviceToken(user1Id, {
      token: 'fcm_test_token_amina_pixel9_001',
      platform: PushPlatform.ANDROID,
      deviceId: 'pixel-9-pro-abuja',
    });
    if (!regAndroid || !regAndroid.token) {
      return { name, passed: false, error: 'Failed to register Android device token' };
    }

    const regIos = notifService.registerDeviceToken(user1Id, {
      token: 'apns_test_token_amina_iphone_002',
      platform: PushPlatform.IOS,
      deviceId: 'iphone-15-pro-abuja',
    });
    if (!regIos || !regIos.token) {
      return { name, passed: false, error: 'Failed to register iOS device token' };
    }

    const tokensList = notifService.getUserDeviceTokens(user1Id);
    if (tokensList.length < 2) {
      return { name, passed: false, error: `Expected at least 2 registered device tokens, got ${tokensList.length}` };
    }

    // Unregister Android token
    const unregRes = notifService.unregisterDeviceToken(user1Id, 'fcm_test_token_amina_pixel9_001');
    if (!unregRes.success) {
      return { name, passed: false, error: 'Failed to unregister Android device token' };
    }
    const tokensAfterUnreg = notifService.getUserDeviceTokens(user1Id);
    if (tokensAfterUnreg.some((t) => t.token === 'fcm_test_token_amina_pixel9_001')) {
      return { name, passed: false, error: 'Unregistered device token still found in active tokens list' };
    }

    // =========================================================================
    // 10. AUTOMATIC DISPATCH ON DIRECT MESSAGE & REACTION
    // =========================================================================
    // Turn message notifications back on for user2
    await notifService.updatePreferences(user2Id, { messages: true, reactions: true });
    const user2InitialUnread = notifService.getUnreadCount(user2Id);

    // Create 1-to-1 conversation
    const directConv = convService.getOrCreateDirectConversation(user1Id, user2Id);
    if (!directConv.success || !directConv.conversation) {
      return { name, passed: false, error: 'Failed to establish conversation for dispatch test' };
    }

    // Send message from user1 to user2
    const msgRes = msgService.sendMessage(directConv.conversation.id, user1Id, {
      content: 'Salam Abubakar, testing automatic notification dispatch!',
      type: MessageType.TEXT,
    });
    if (!msgRes.success || !msgRes.message) {
      return { name, passed: false, error: 'Failed to send direct message' };
    }

    // Check that user2 received an automatic notification
    const user2UnreadAfterMsg = notifService.getUnreadCount(user2Id);
    if (user2UnreadAfterMsg <= user2InitialUnread) {
      return {
        name,
        passed: false,
        error: `Expected user2 unread count to increase after incoming direct message. Before: ${user2InitialUnread}, After: ${user2UnreadAfterMsg}`,
      };
    }

    // Add reaction from user2 to user1's message
    const user1UnreadBeforeReaction = notifService.getUnreadCount(user1Id);
    const reactRes = msgService.reactToMessage(
      directConv.conversation.id,
      msgRes.message.id,
      user2Id,
      { emoji: '🔥' }
    );
    if (!reactRes.success) {
      return { name, passed: false, error: 'Failed to add reaction' };
    }

    const user1UnreadAfterReaction = notifService.getUnreadCount(user1Id);
    if (user1UnreadAfterReaction <= user1UnreadBeforeReaction) {
      return {
        name,
        passed: false,
        error: `Expected user1 unread count to increase after reaction on their message. Before: ${user1UnreadBeforeReaction}, After: ${user1UnreadAfterReaction}`,
      };
    }

    return { name, passed: true };
  } catch (err: any) {
    return { name, passed: false, error: err?.message || String(err) };
  }
}
