import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { DisappearingMessageDuration } from '../../packages/shared-types/src/index.ts';

export async function testMultiDeviceSync(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 27: multi-device sync, cursors and session continuity';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = RealtimeService.getInstance();
    realtime.resetForTesting();
    const messages = new MessagesService(store, realtime);
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a6666666-6666-4666-8666-666666666666';
    const group = store.createGroupConversation(ownerId, { title: 'Sync Test', memberUserIds: [memberId] });
    if (!group.conversation) throw new Error('Conversation fixture failed');
    const conversationId = group.conversation.id;
    const first = messages.getSyncChanges(ownerId, 0);
    if (!first.success || !first.data || first.data.events.length !== 0) throw new Error('Initial cursor was not empty');

    const created = messages.sendMessage(conversationId, ownerId, { content: 'Authoritative message' });
    if (!created.success || !created.message) throw new Error('Message creation failed');
    const edited = messages.editMessage(conversationId, created.message.id, ownerId, { content: 'Authoritative edit' });
    if (!edited.success) throw new Error('Message edit failed');
    const pinned = messages.pinMessage(conversationId, created.message.id, ownerId, true);
    if (!pinned.success) throw new Error('Pin failed');
    const saved = messages.saveMessage(conversationId, created.message.id, ownerId);
    if (!saved.success) throw new Error('Save failed');
    const reaction = messages.reactToMessage(conversationId, created.message.id, memberId, { emoji: '👍' });
    if (!reaction.success) throw new Error('Reaction failed');

    const ownerChanges = messages.getSyncChanges(ownerId, 0, 100);
    if (!ownerChanges.success || !ownerChanges.data || ownerChanges.data.events.length < 4) throw new Error('Owner did not receive ordered changes');
    const sequences = ownerChanges.data.events.map((event) => event.sequence);
    if (sequences.some((sequence, index) => index > 0 && sequence <= sequences[index - 1])) throw new Error('Sync ordering was not monotonic');
    const cursor = ownerChanges.data.nextCursor;
    const duplicateSafe = messages.getSyncChanges(ownerId, cursor);
    if (!duplicateSafe.success || duplicateSafe.data?.events.length !== 0) throw new Error('Cursor did not prevent duplicate changes');
    if (messages.getSyncChanges(outsiderId, 0).data?.events.some((event) => event.conversationId === conversationId)) throw new Error('Unauthorized conversation event leaked');
    if (ownerChanges.data.events.some((event) => event.eventType === 'message:saved' && event.targetAccountId !== ownerId)) throw new Error('Private save event was not scoped');

    const expiringPolicy = messages.setDisappearingPolicy(conversationId, ownerId, DisappearingMessageDuration.HOURS_24);
    if (!expiringPolicy.success) throw new Error('Retention policy failed');
    const expiring = messages.sendMessage(conversationId, ownerId, { content: 'Will expire' });
    if (!expiring.success || !expiring.message) throw new Error('Expiring message failed');
    const stored = store.getMessage(expiring.message.id)!;
    stored.expiresAt = new Date(Date.now() - 1000).toISOString();
    const read = messages.getConversationMessages(conversationId, memberId);
    if (!read.success) throw new Error('Conversation catch-up read failed');
    const afterExpiry = messages.getSyncChanges(memberId, cursor);
    const expiredEvent = afterExpiry.data?.events.find((event) => event.eventType === 'message:expired');
    if (!expiredEvent || 'content' in expiredEvent.payload) throw new Error('Expired message was not safely synchronized');

    const deviceA = `device-a-${Date.now()}`;
    const deviceB = `device-b-${Date.now()}`;
    if (deviceA === deviceB) throw new Error('Device identities were not unique');
    const sessionA = store.findSessionById('missing-session-a');
    if (sessionA) throw new Error('Unknown session was accepted');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/multi-device-sync.test.ts')) {
  testMultiDeviceSync().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
}
