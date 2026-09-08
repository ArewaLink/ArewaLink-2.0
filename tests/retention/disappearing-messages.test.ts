import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { DisappearingMessageDuration } from '../../packages/shared-types/src/index.ts';

export async function testDisappearingMessages(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 26: disappearing messages and retention policies';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = RealtimeService.getInstance();
    realtime.resetForTesting();
    const messages = new MessagesService(store, realtime);
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a6666666-6666-4666-8666-666666666666';
    const group = store.createGroupConversation(ownerId, { title: 'Retention Test', memberUserIds: [memberId] });
    if (!group.conversation) throw new Error('Conversation fixture failed');
    const conversationId = group.conversation.id;

    const defaultPolicy = messages.getDisappearingPolicy(conversationId, memberId);
    if (!defaultPolicy.success || defaultPolicy.duration !== DisappearingMessageDuration.OFF) throw new Error('Default policy was not OFF');
    if (messages.setDisappearingPolicy(conversationId, memberId, DisappearingMessageDuration.DAYS_7).success) throw new Error('Group member changed retention policy');
    if (messages.setDisappearingPolicy(conversationId, ownerId, 123 as DisappearingMessageDuration).success) throw new Error('Unsupported duration accepted');
    const policy = messages.setDisappearingPolicy(conversationId, ownerId, DisappearingMessageDuration.HOURS_24);
    if (!policy.success) throw new Error('Owner could not set retention policy');

    const expiring = messages.sendMessage(conversationId, ownerId, { content: 'Expires under server policy' });
    if (!expiring.success || !expiring.message?.expiresAt) throw new Error('Policy did not assign server expiry');
    const expiryDelta = Date.parse(expiring.message.expiresAt) - Date.parse(expiring.message.createdAt);
    if (expiryDelta !== DisappearingMessageDuration.HOURS_24 * 1000) throw new Error('Expiry was not server-derived from policy');
    const stored = store.getMessage(expiring.message.id)!;
    stored.expiresAt = new Date(Date.now() - 1000).toISOString();

    let expirationEvent: any;
    realtime.on('message:expired', (event) => { expirationEvent = event; });
    const read = messages.getConversationMessages(conversationId, memberId);
    const expiredMessage = read.data?.messages.find((message) => message.id === expiring.message!.id);
    if (!expiredMessage?.isDeleted || expiredMessage.content !== 'This message was deleted' || expiredMessage.attachments || expiredMessage.poll || expiredMessage.mentions) throw new Error('Expired content was exposed');
    if (!expirationEvent || expirationEvent.messageId !== expiring.message.id || 'content' in expirationEvent) throw new Error('Unsafe expiration event');
    if (messages.editMessage(conversationId, expiring.message.id, ownerId, { content: 'No longer available' }).success) throw new Error('Expired message was editable');
    if (messages.reactToMessage(conversationId, expiring.message.id, memberId, { emoji: '👍' }).success) throw new Error('Expired message accepted reaction');
    if (messages.pinMessage(conversationId, expiring.message.id, ownerId, true).success) throw new Error('Expired message accepted pin');
    if (messages.saveMessage(conversationId, expiring.message.id, memberId).success) throw new Error('Expired message accepted save');

    const off = messages.setDisappearingPolicy(conversationId, ownerId, DisappearingMessageDuration.OFF);
    if (!off.success) throw new Error('Owner could not disable retention policy');
    const future = messages.sendMessage(conversationId, ownerId, { content: 'Future message after off' });
    if (!future.success || future.message?.expiresAt) throw new Error('OFF assigned a future expiry');
    if (messages.getDisappearingPolicy(conversationId, outsiderId).success) throw new Error('Outsider read retention policy');
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/disappearing-messages.test.ts')) {
  testDisappearingMessages().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
}
