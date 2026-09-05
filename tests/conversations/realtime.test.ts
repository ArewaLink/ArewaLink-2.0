import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { MessageStatus, MessageType, PrivacyVisibility } from '../../packages/shared-types/src/index.ts';

export async function testRealtimeFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const convService = new ConversationsService(store);
    const msgService = new MessagesService(store);
    const authService = new AuthService(store);
    const realtimeService = RealtimeService.getInstance();
    realtimeService.resetForTesting();

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const abubakarId = 'a2222222-2222-4222-8222-222222222222';
    const intruderId = 'a3333333-3333-4333-8333-333333333333';

    // 1. Establish direct conversation between Amina and Abubakar
    const convRes = convService.getOrCreateDirectConversation(aminaId, abubakarId);
    if (!convRes.success || !convRes.conversation) {
      throw new Error(`Failed to create conv: ${convRes.error}`);
    }
    const convId = convRes.conversation.id;

    // 2. Generate auth tokens
    const aminaLogin = await authService.login(
      { identifier: '+2348012345678', password: 'ArewaPass2026!' },
      '192.168.10.1'
    );
    if (!aminaLogin.success || !aminaLogin.data?.tokens) {
      throw new Error(`Failed to login Amina: ${JSON.stringify(aminaLogin)}`);
    }

    const abubakarLogin = await authService.login(
      { identifier: '+2348023456789', password: 'AdminSecure2026#' },
      '192.168.10.2'
    );
    if (!abubakarLogin.success || !abubakarLogin.data?.tokens) {
      throw new Error(`Failed to login Abubakar: ${JSON.stringify(abubakarLogin)}`);
    }

    const intruderLogin = await authService.login(
      { identifier: '+2348034567890', password: 'ModSafe2026!' },
      '192.168.10.3'
    );
    if (!intruderLogin.success || !intruderLogin.data?.tokens) {
      throw new Error(`Failed to login Intruder: ${JSON.stringify(intruderLogin)}`);
    }

    // 3. Multi-device presence test
    const aminaSocketPhone = 'socket-amina-phone';
    const aminaSocketWeb = 'socket-amina-web';
    const abubakarSocket = 'socket-abubakar-phone';
    const intruderSocket = 'socket-intruder-phone';

    // Initially Amina is offline
    const initPres = realtimeService.getUserPresence(aminaId);
    if (initPres.status !== 'offline') {
      throw new Error(`Expected initial offline status, got ${initPres.status}`);
    }

    // Connect device 1 (phone) -> should be online
    const connPhone = realtimeService.handleConnection(aminaSocketPhone, `Bearer ${aminaLogin.data.tokens.accessToken}`);
    if (!connPhone.success) throw new Error(`Phone connection failed: ${connPhone.error}`);
    if (realtimeService.getUserPresence(aminaId).status !== 'online') {
      throw new Error('Amina should be online after connecting phone');
    }

    // Connect device 2 (web) -> should remain online
    const connWeb = realtimeService.handleConnection(aminaSocketWeb, `Bearer ${aminaLogin.data.tokens.accessToken}`);
    if (!connWeb.success) throw new Error(`Web connection failed: ${connWeb.error}`);
    if (realtimeService.getUserPresence(aminaId).status !== 'online') {
      throw new Error('Amina should remain online after connecting second device');
    }

    // Disconnect device 1 (phone) -> should STILL be online because web is active!
    realtimeService.handleDisconnect(aminaSocketPhone);
    if (realtimeService.getUserPresence(aminaId).status !== 'online') {
      throw new Error('Amina should still be online with one active socket remaining');
    }

    // Disconnect device 2 (web) -> should now be offline!
    realtimeService.handleDisconnect(aminaSocketWeb);
    if (realtimeService.getUserPresence(aminaId).status !== 'offline') {
      throw new Error('Amina should be offline when all sockets disconnect');
    }

    // Reconnect Amina & Abubakar
    realtimeService.handleConnection(aminaSocketPhone, `Bearer ${aminaLogin.data.tokens.accessToken}`);
    realtimeService.handleConnection(abubakarSocket, `Bearer ${abubakarLogin.data.tokens.accessToken}`);
    realtimeService.handleConnection(intruderSocket, `Bearer ${intruderLogin.data.tokens.accessToken}`);

    // 4. Room Subscription & Scoping
    const aminaSub = realtimeService.subscribeToConversationRoom(aminaSocketPhone, convId);
    if (!aminaSub.success) throw new Error(`Amina subscription failed: ${aminaSub.error}`);

    const abubakarSub = realtimeService.subscribeToConversationRoom(abubakarSocket, convId);
    if (!abubakarSub.success) throw new Error(`Abubakar subscription failed: ${abubakarSub.error}`);

    const intruderSub = realtimeService.subscribeToConversationRoom(intruderSocket, convId);
    if (intruderSub.success || intruderSub.statusCode !== 403) {
      throw new Error(`Intruder subscription should be forbidden (403), got status ${intruderSub.statusCode}`);
    }

    // 5. Ephemeral Typing Indicator
    const typingOk = realtimeService.sendTypingIndicator(aminaSocketPhone, convId, true);
    if (!typingOk.success) throw new Error(`Typing indicator failed: ${typingOk.error}`);
    const typingUsers = realtimeService.getActiveTypingUsers(convId);
    if (!typingUsers.includes(aminaId)) {
      throw new Error('Amina should be in active typing list');
    }

    // Intruder typing rejected
    const typingIntruder = realtimeService.sendTypingIndicator(intruderSocket, convId, true);
    if (typingIntruder.success) {
      throw new Error('Intruder should not be allowed to send typing indicator');
    }

    // Stop typing
    realtimeService.sendTypingIndicator(aminaSocketPhone, convId, false);
    if (realtimeService.getActiveTypingUsers(convId).includes(aminaId)) {
      throw new Error('Amina should not be in active typing list after sending stop');
    }

    // 6. Message Lifecycle & Automatic Delivery
    // When Amina sends a message and Abubakar is connected, it should automatically be marked DELIVERED!
    const sendRes = msgService.sendMessage(convId, aminaId, {
      content: 'Salam Abubakar, testing realtime delivery!',
      type: MessageType.TEXT,
    });
    if (!sendRes.success || !sendRes.message) {
      throw new Error(`Send failed: ${sendRes.error}`);
    }
    const messageId = sendRes.message.id;

    // Verify status is DELIVERED because Abubakar had an active socket
    const storedMsg = store.getMessageById(messageId);
    if (!storedMsg) throw new Error('Message not found');
    if (storedMsg.status !== MessageStatus.DELIVERED) {
      throw new Error(`Expected DELIVERED status for active recipient, got ${storedMsg.status}`);
    }
    if (!storedMsg.deliveredAt) {
      throw new Error('deliveredAt timestamp was not set on delivery');
    }

    // 7. Security: Sender cannot mark their own message as read/delivered
    const senderAck = msgService.acknowledgeDelivery(convId, aminaId, [messageId]);
    if (senderAck.updatedMessageIds.includes(messageId)) {
      throw new Error('Sender should not be permitted to acknowledge delivery of own message');
    }

    // 8. Security: Non-participant cannot mark message as read
    const intruderRead = msgService.markConversationAsRead(convId, intruderId);
    if (intruderRead.success) {
      throw new Error('Non-participant was able to mark conversation as read');
    }

    // 9. Read Receipt Execution by Recipient (Abubakar)
    const readRes = msgService.markConversationAsRead(convId, abubakarId, messageId);
    if (!readRes.success) throw new Error(`Read receipt failed: ${readRes.error}`);

    const readMsg = store.getMessageById(messageId);
    if (readMsg?.status !== MessageStatus.READ) {
      throw new Error(`Expected READ status, got ${readMsg?.status}`);
    }
    if (!readMsg?.readAt) {
      throw new Error('readAt timestamp was not set');
    }

    // 10. Monotonic receipt rule: Cannot downgrade from READ back to DELIVERED
    const downgradeRes = store.acknowledgeDelivery(convId, abubakarId, [messageId]);
    if (downgradeRes.updatedMessageIds.includes(messageId)) {
      throw new Error('Message status was downgraded from READ to DELIVERED');
    }
    const checkMsg = store.getMessageById(messageId);
    if (checkMsg?.status !== MessageStatus.READ) {
      throw new Error('Message status was downgraded from READ');
    }

    // 11. Privacy-Filtered Presence
    // Set Abubakar's presence privacy to NOBODY
    store.updatePrivacySettings(abubakarId, { onlineStatusVisibility: PrivacyVisibility.NOBODY });
    const privPres = store.getUserPresenceFiltered(abubakarId, aminaId);
    if (privPres.status !== 'offline' || privPres.lastSeenAt !== null) {
      throw new Error(`Privacy NOBODY failed: expected offline/null, got ${privPres.status}/${privPres.lastSeenAt}`);
    }

    // 12. Reconnection Synchronization Catchup
    const syncRes = msgService.syncConversation(convId, aminaId, new Date(Date.now() - 60000).toISOString());
    if (!syncRes.success || !syncRes.data) {
      throw new Error(`Sync failed: ${syncRes.error}`);
    }
    if (syncRes.data.messages.length === 0) {
      throw new Error('Sync should return recent messages');
    }

    return {
      name: 'Step 07: Realtime Messaging, Presence, Ephemeral Typing & Receipt Lifecycle Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Step 07: Realtime Messaging, Presence, Ephemeral Typing & Receipt Lifecycle Verification',
      passed: false,
      error: err.message,
    };
  }
}
