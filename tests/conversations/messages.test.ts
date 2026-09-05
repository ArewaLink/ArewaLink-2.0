import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import { MessagesService } from '../../apps/api/src/modules/messages/messages.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { MessageType } from '../../packages/shared-types/src/index.ts';

export async function testMessagesFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const convService = new ConversationsService(store);
    const msgService = new MessagesService(store);
    const contactsService = new ContactsService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const abubakarId = 'a2222222-2222-4222-8222-222222222222';
    const intruderId = 'a3333333-3333-4333-8333-333333333333';

    // 1. Establish direct conversation
    const convRes = convService.getOrCreateDirectConversation(aminaId, abubakarId);
    if (!convRes.success || !convRes.conversation) {
      throw new Error(`Failed to create conv: ${convRes.error}`);
    }
    const convId = convRes.conversation.id;

    // 2. Empty Content Validation
    const emptyRes = msgService.sendMessage(convId, aminaId, {
      content: '   ',
      type: MessageType.TEXT,
    });
    if (emptyRes.success) {
      throw new Error('Whitespace/empty message was unexpectedly permitted');
    }

    // 3. Oversized Message Validation (> 4000 chars)
    const longContent = 'A'.repeat(4001);
    const longRes = msgService.sendMessage(convId, aminaId, {
      content: longContent,
      type: MessageType.TEXT,
    });
    if (longRes.success) {
      throw new Error('Oversized message (>4000 chars) was unexpectedly permitted');
    }

    // 4. Non-Participant Intrusion Check
    const intruderRes = msgService.sendMessage(convId, intruderId, {
      content: 'Hello unauthorized!',
      type: MessageType.TEXT,
    });
    if (intruderRes.success) {
      throw new Error('Non-participant was able to send a message into a private conversation');
    }

    // 5. Successful Text Message Sending & Idempotency
    const clientMessageId = 'client-uuid-999-abc';
    const sendRes1 = msgService.sendMessage(convId, aminaId, {
      content: 'Salama aleikum, Abubakar!',
      type: MessageType.TEXT,
      clientMessageId,
    });
    if (!sendRes1.success || !sendRes1.message) {
      throw new Error(`Failed to send message: ${sendRes1.error}`);
    }
    const msg1 = sendRes1.message;
    if (msg1.senderId !== aminaId) {
      throw new Error(`Sender ID mismatch: expected ${aminaId}, got ${msg1.senderId}`);
    }

    // Retry sending with same clientMessageId (idempotency check)
    const sendRes2 = msgService.sendMessage(convId, aminaId, {
      content: 'Salama aleikum, Abubakar!',
      type: MessageType.TEXT,
      clientMessageId,
    });
    if (!sendRes2.success || !sendRes2.message) {
      throw new Error(`Idempotent retry failed: ${sendRes2.error}`);
    }
    if (sendRes2.message.id !== msg1.id) {
      throw new Error('Idempotency failed: duplicated message was created for same clientMessageId');
    }

    // 6. Abubakar replies to conversation
    const replyRes = msgService.sendMessage(convId, abubakarId, {
      content: 'Wa aleikum salam Amina, how are the Kano blueprints?',
      type: MessageType.TEXT,
    });
    if (!replyRes.success || !replyRes.message) {
      throw new Error(`Failed to send reply: ${replyRes.error}`);
    }

    // 7. Message Retrieval & Pagination
    const historyRes = msgService.getConversationMessages(convId, aminaId, undefined, 10);
    if (!historyRes.success || !historyRes.data) {
      throw new Error(`Failed to get messages: ${historyRes.error}`);
    }
    if (historyRes.data.messages.length !== 2) {
      throw new Error(`Expected 2 messages in timeline, found ${historyRes.data.messages.length}`);
    }

    // 8. Non-participant cannot read messages
    const intruderReadRes = msgService.getConversationMessages(convId, intruderId, undefined, 10);
    if (intruderReadRes.success) {
      throw new Error('Non-participant was able to retrieve conversation message history');
    }

    // 9. Verify Block Restrictions on Existing Conversation
    contactsService.blockUser(aminaId, abubakarId, 'Temp block');
    const blockedSend = msgService.sendMessage(convId, abubakarId, {
      content: 'Can you hear me?',
      type: MessageType.TEXT,
    });
    if (blockedSend.success) {
      throw new Error('Blocked user was able to send message through existing conversation');
    }

    return {
      name: 'Message Lifecycle, Idempotency, Access Control & History Pagination Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Message Lifecycle, Idempotency, Access Control & History Pagination Verification',
      passed: false,
      error: err.message,
    };
  }
}
