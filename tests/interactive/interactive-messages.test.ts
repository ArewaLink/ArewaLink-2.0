import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { MessageType } from '../../packages/shared-types/src/index.ts';

export async function testInteractiveMessages(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 24: Reactions, polls, mentions and interactive authorization';
  try {
    const store = AuthStore.getInstance(); store.resetForTesting();
    const realtime = RealtimeService.getInstance(); realtime.resetForTesting();
    const messages = new MessagesService(store, realtime);
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a6666666-6666-4666-8666-666666666666';
    const group = store.createGroupConversation(ownerId, { title: 'Interactive Test', memberUserIds: [memberId] });
    if (!group.conversation) throw new Error('Conversation fixture failed');
    const created = messages.sendMessage(group.conversation.id, ownerId, { content: 'Choose one', poll: { question: 'Favorite?', options: ['Tea', 'Coffee'], mentionAccountIds: [memberId] } });
    if (!created.success || !created.message?.poll || created.message.type !== MessageType.POLL) throw new Error('Poll message creation failed');
    if (!created.message.mentions?.length) throw new Error('Valid mention was not stored');
    const invalid = messages.sendMessage(group.conversation.id, ownerId, { content: 'bad', poll: { question: 'Bad', options: ['same', 'SAME'] } });
    if (invalid.success) throw new Error('Duplicate poll options accepted');
    const pollId = created.message.poll.id;
    const optionId = created.message.poll.options[0].id;
    if (messages.votePoll(group.conversation.id, pollId, outsiderId, [optionId]).success) throw new Error('Outsider voted in poll');
    const vote = messages.votePoll(group.conversation.id, pollId, memberId, [optionId]);
    if (!vote.success || vote.poll?.voteCounts?.[optionId] !== 1) throw new Error('Authorized poll vote failed');
    const reaction = messages.reactToMessage(group.conversation.id, created.message.id, memberId, { emoji: '👍' });
    if (!reaction.success) throw new Error('Authorized reaction failed');
    if (messages.reactToMessage(group.conversation.id, created.message.id, outsiderId, { emoji: '👍' }).success) throw new Error('Unauthorized reaction succeeded');
    const invalidReaction = messages.reactToMessage(group.conversation.id, created.message.id, memberId, { emoji: '🚀' });
    if (invalidReaction.success) throw new Error('Invalid reaction succeeded');
    return { name, passed: true };
  } catch (error: any) { return { name, passed: false, error: error?.message || String(error) }; }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/interactive-messages.test.ts')) testInteractiveMessages().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
