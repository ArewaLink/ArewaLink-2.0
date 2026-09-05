import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import {
  MessageType,
} from '../../packages/shared-types/src/index.ts';

export async function testAdvancedMessageInteractions(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 10: Advanced Message Interactions, Reactions, Editing, Deletion, Forwarding & Details Verification';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const convService = new ConversationsService(store);
    const msgService = new MessagesService(store);

    const user1Id = 'a1111111-1111-4111-8111-111111111111'; // Amina
    const user2Id = 'a2222222-2222-4222-8222-222222222222'; // Abubakar
    const user3Id = 'a3333333-3333-4333-8333-333333333333'; // Zainab

    // 1. Create 1-to-1 conversation between user1 and user2
    const directRes = convService.getOrCreateDirectConversation(user1Id, user2Id);
    if (!directRes.success || !directRes.conversation) {
      return { name, passed: false, error: 'Failed to create test direct conversation' };
    }
    const directConvId = directRes.conversation.id;

    // 2. Send initial message from user1
    const msg1Res = msgService.sendMessage(directConvId, user1Id, {
      content: 'Hello, this is the original message for interaction tests!',
      type: MessageType.TEXT,
    });
    if (!msg1Res.success || !msg1Res.message) {
      return { name, passed: false, error: 'Failed to send initial message' };
    }
    const msg1Id = msg1Res.message.id;

    // 3. TEST: Message Reply
    const replyRes = msgService.sendMessage(directConvId, user2Id, {
      content: 'Replying to your original message with thoughtful commentary',
      type: MessageType.TEXT,
      replyToId: msg1Id,
    });
    if (!replyRes.success || !replyRes.message || replyRes.message.replyToId !== msg1Id) {
      return { name, passed: false, error: 'Failed to send message with replyToId' };
    }
    if (!replyRes.message.replyTo || replyRes.message.replyTo.id !== msg1Id) {
      return { name, passed: false, error: 'Reply message did not populate replyTo reference' };
    }

    // 4. TEST: Reactions Lifecycle
    // 4a. React with approved emoji 👍
    const reactRes = msgService.reactToMessage(directConvId, msg1Id, user2Id, {
      emoji: '👍',
    });
    if (!reactRes.success || !reactRes.reactions?.some((r) => r.emoji === '👍')) {
      return { name, passed: false, error: 'Failed to add approved reaction 👍' };
    }

    // 4b. React with second approved emoji ❤️ by user1
    const reactRes2 = msgService.reactToMessage(directConvId, msg1Id, user1Id, {
      emoji: '❤️',
    });
    if (!reactRes2.success || reactRes2.reactions?.length !== 2) {
      return { name, passed: false, error: 'Failed to record multiple user reactions' };
    }

    // 4c. Toggle same emoji to remove it
    const unreactRes = msgService.reactToMessage(directConvId, msg1Id, user1Id, {
      emoji: '❤️',
    });
    if (!unreactRes.success || unreactRes.reactions?.some((r) => r.emoji === '❤️' && r.userId === user1Id)) {
      return { name, passed: false, error: 'Toggling reaction did not remove it' };
    }

    // 4d. Reject unapproved emoji
    const invalidEmojiRes = msgService.reactToMessage(directConvId, msg1Id, user1Id, {
      emoji: '🌮',
    });
    if (invalidEmojiRes.success) {
      return { name, passed: false, error: 'Should have rejected unapproved emoji 🌮' };
    }

    // 5. TEST: Message Editing Lifecycle
    // 5a. Author edits within 15 minutes
    const editRes = msgService.editMessage(directConvId, msg1Id, user1Id, {
      content: 'Hello, this is the EDITED original message!',
    });
    if (!editRes.success || !editRes.message?.isEdited || editRes.message.content !== 'Hello, this is the EDITED original message!') {
      return { name, passed: false, error: 'Author failed to edit recent text message' };
    }

    // 5b. Non-author cannot edit (Anti-IDOR)
    const unauthorizedEdit = msgService.editMessage(directConvId, msg1Id, user2Id, {
      content: 'Unauthorized tampering attempt',
    });
    if (unauthorizedEdit.success) {
      return { name, passed: false, error: 'Non-author was able to edit message (Anti-IDOR failure)' };
    }

    // 5c. Cannot edit expired message (> 15 minutes)
    const rawMsg = store.getMessage(msg1Id);
    if (rawMsg) {
      const sixteenMinutesAgo = new Date(Date.now() - 16 * 60 * 1000).toISOString();
      rawMsg.createdAt = sixteenMinutesAgo;
      store.saveMessage(rawMsg);
    }
    const expiredEdit = msgService.editMessage(directConvId, msg1Id, user1Id, {
      content: 'Attempting to edit after 15 minutes window',
    });
    if (expiredEdit.success) {
      return { name, passed: false, error: 'Should have rejected message edit past 15-minute window' };
    }

    // Restore createdAt for subsequent tests
    if (rawMsg) {
      rawMsg.createdAt = new Date().toISOString();
      store.saveMessage(rawMsg);
    }

    // 6. TEST: Message Deletion Lifecycle
    // 6a. Delete for self
    const msgForSelfRes = msgService.sendMessage(directConvId, user1Id, {
      content: 'Message to be deleted for self only',
      type: MessageType.TEXT,
    });
    const msgForSelfId = msgForSelfRes.message!.id;

    const deleteSelfRes = msgService.deleteMessage(directConvId, msgForSelfId, user1Id, 'self');
    if (!deleteSelfRes.success) {
      return { name, passed: false, error: 'Failed to delete message for self' };
    }

    // Verify user1 no longer sees it
    const u1Messages = msgService.getConversationMessages(directConvId, user1Id);
    if (u1Messages.data?.messages.some((m) => m.id === msgForSelfId)) {
      return { name, passed: false, error: 'Message deleted for self still appears in author message list' };
    }

    // Verify user2 still sees it
    const u2Messages = msgService.getConversationMessages(directConvId, user2Id);
    if (!u2Messages.data?.messages.some((m) => m.id === msgForSelfId)) {
      return { name, passed: false, error: 'Message deleted for self was erroneously hidden from recipient' };
    }

    // 6b. Delete for everyone by author
    const msgEveryoneRes = msgService.sendMessage(directConvId, user1Id, {
      content: 'Message to be deleted for everyone',
      type: MessageType.TEXT,
    });
    const msgEveryoneId = msgEveryoneRes.message!.id;

    const deleteEveryoneRes = msgService.deleteMessage(directConvId, msgEveryoneId, user1Id, 'everyone');
    if (!deleteEveryoneRes.success || !deleteEveryoneRes.message?.isDeleted) {
      return { name, passed: false, error: 'Failed to delete message for everyone' };
    }

    // Verify tombstone for recipient
    const u2MessagesAfterDelete = msgService.getConversationMessages(directConvId, user2Id);
    const tombstoneMsg = u2MessagesAfterDelete.data?.messages.find((m) => m.id === msgEveryoneId);
    if (!tombstoneMsg || !tombstoneMsg.isDeleted || tombstoneMsg.content !== 'This message was deleted') {
      return { name, passed: false, error: 'Recipient did not receive proper tombstone for deleted message' };
    }

    // 7. TEST: Group Admin Deletion Moderation
    const groupRes = convService.createGroupConversation(user1Id, {
      title: 'Moderation Test Group',
      memberUserIds: [user2Id],
    });
    const groupId = groupRes.conversation!.id;

    // user2 sends message in group
    const u2GroupMsg = msgService.sendMessage(groupId, user2Id, {
      content: 'Questionable content requiring moderation',
      type: MessageType.TEXT,
    });
    const u2GroupMsgId = u2GroupMsg.message!.id;

    // user1 (Admin/Owner) moderates and deletes user2's message for everyone
    const adminDeleteRes = msgService.deleteMessage(groupId, u2GroupMsgId, user1Id, 'everyone');
    if (!adminDeleteRes.success || !adminDeleteRes.message?.isDeleted) {
      return { name, passed: false, error: 'Group admin failed to delete member message for everyone' };
    }

    // 8. TEST: Message Forwarding
    const forwardRes = msgService.forwardMessage(directConvId, msg1Id, user1Id, {
      targetConversationIds: [groupId],
    });
    if (!forwardRes.success || !forwardRes.forwardedMessages || forwardRes.forwardedMessages.length === 0) {
      return { name, passed: false, error: 'Failed to forward message to group conversation' };
    }

    // Check group messages for forwarded flag
    const groupMessages = msgService.getConversationMessages(groupId, user1Id);
    const forwardedMsg = groupMessages.data?.messages.find((m) => m.isForwarded === true);
    if (!forwardedMsg) {
      return { name, passed: false, error: 'Forwarded message was not tagged with isForwarded: true' };
    }

    // 9. TEST: Message Details & Receipts Inspection
    const detailsRes = msgService.getMessageDetails(directConvId, msg1Id, user1Id);
    if (!detailsRes.success || !detailsRes.data || detailsRes.data.message.id !== msg1Id) {
      return { name, passed: false, error: 'Failed to retrieve message details and receipts' };
    }
    if (!Array.isArray(detailsRes.data.recipientStatuses)) {
      return { name, passed: false, error: 'Message details missing recipientStatuses structure' };
    }

    // 10. Security / IDOR: user3 (not a member of directConvId) cannot inspect message details
    const unauthorizedDetails = msgService.getMessageDetails(directConvId, msg1Id, user3Id);
    if (unauthorizedDetails.success) {
      return { name, passed: false, error: 'Non-member was able to retrieve message details (IDOR violation)' };
    }

    return { name, passed: true };
  } catch (err: any) {
    return { name, passed: false, error: err.message || String(err) };
  }
}
