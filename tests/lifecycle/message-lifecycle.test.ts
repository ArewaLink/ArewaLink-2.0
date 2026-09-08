import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';

export async function testMessageLifecycle(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 25: message editing, deletion, pinning and saved messages';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = RealtimeService.getInstance();
    realtime.resetForTesting();
    const messages = new MessagesService(store, realtime);
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a6666666-6666-4666-8666-666666666666';
    const group = store.createGroupConversation(ownerId, { title: 'Lifecycle Test', memberUserIds: [memberId] });
    if (!group.conversation) throw new Error('Conversation fixture failed');
    const conversationId = group.conversation.id;
    const created = messages.sendMessage(conversationId, ownerId, { content: 'Original content' });
    if (!created.success || !created.message) throw new Error('Message fixture failed');
    const messageId = created.message.id;

    if (messages.editMessage(conversationId, messageId, memberId, { content: 'No' }).success) throw new Error('Non-author edited message');
    const edited = messages.editMessage(conversationId, messageId, ownerId, { content: 'Edited content' });
    if (!edited.success || edited.message?.id !== messageId || edited.message?.content !== 'Edited content' || !edited.message.editedAt) throw new Error('Author edit failed');

    const pin = messages.pinMessage(conversationId, messageId, ownerId, true);
    if (!pin.success || !pin.pinned) throw new Error('Authorized pin failed');
    if (!messages.pinMessage(conversationId, messageId, ownerId, true).success) throw new Error('Pin was not idempotent');
    if (messages.pinMessage(conversationId, messageId, memberId, true).success) throw new Error('Ordinary group member pinned message');

    const saved = messages.saveMessage(conversationId, messageId, memberId);
    if (!saved.success || !saved.saved) throw new Error('Member save failed');
    if (!messages.saveMessage(conversationId, messageId, memberId).success) throw new Error('Save was not idempotent');
    if ((messages.getSavedMessages(ownerId).saved || []).length !== 0) throw new Error('Saved messages leaked across accounts');

    const deleted = messages.deleteMessage(conversationId, messageId, ownerId, 'everyone');
    if (!deleted.success) throw new Error('Author deletion failed');
    if (messages.editMessage(conversationId, messageId, ownerId, { content: 'After delete' }).success) throw new Error('Deleted message was editable');
    if (messages.pinMessage(conversationId, messageId, ownerId, true).success) throw new Error('Deleted message was pinnable');
    if (messages.saveMessage(conversationId, messageId, memberId).success) throw new Error('Deleted message was saveable');
    if (messages.reactToMessage(conversationId, messageId, memberId, { emoji: '👍' }).success) throw new Error('Deleted message accepted a reaction');
    if (messages.votePoll(conversationId, 'missing-poll', memberId, []).success) throw new Error('Missing poll unexpectedly accepted a vote');
    const savedAfterDelete = messages.getSavedMessages(memberId).saved?.[0]?.message;
    if (!savedAfterDelete || savedAfterDelete.content !== 'This message was deleted' || savedAfterDelete.attachments) throw new Error('Deleted saved message exposed live content');
    if (messages.deleteMessage(conversationId, messageId, outsiderId, 'everyone').success) throw new Error('Outsider deleted message');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/message-lifecycle.test.ts')) {
  testMessageLifecycle().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
}
