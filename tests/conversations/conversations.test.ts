import { ConversationsService } from '../../apps/api/src/modules/conversations/conversations.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { ConversationType } from '../../packages/shared-types/src/index.ts';

export async function testConversationsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const convService = new ConversationsService(store);
    const contactsService = new ContactsService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const abubakarId = 'a2222222-2222-4222-8222-222222222222';
    const zainabId = 'a3333333-3333-4333-8333-333333333333';

    // 1. Prevent Self-Conversation
    const selfRes = convService.getOrCreateDirectConversation(aminaId, aminaId);
    if (selfRes.success) {
      throw new Error('Self-conversation was unexpectedly permitted');
    }

    // 2. Create Direct Conversation between Amina and Abubakar
    const createRes1 = convService.getOrCreateDirectConversation(aminaId, abubakarId);
    if (!createRes1.success || !createRes1.conversation) {
      throw new Error(`Failed to create direct conversation: ${createRes1.error}`);
    }
    const conv1 = createRes1.conversation;
    if (conv1.type !== ConversationType.DIRECT) {
      throw new Error(`Expected DIRECT conversation type, got ${conv1.type}`);
    }

    // 3. One-to-One Conversation Rule: Calling with reversed order must return the EXACT same conversation ID
    const createRes2 = convService.getOrCreateDirectConversation(abubakarId, aminaId);
    if (!createRes2.success || !createRes2.conversation) {
      throw new Error(`Failed to get existing direct conversation: ${createRes2.error}`);
    }
    if (createRes2.conversation.id !== conv1.id) {
      throw new Error(`Duplicate conversation created! ID1: ${conv1.id}, ID2: ${createRes2.conversation.id}`);
    }

    // 4. Access Control / IDOR Protection: Non-participant (Zainab) cannot retrieve this conversation
    const idorCheck = convService.getConversationById(conv1.id, zainabId);
    if (idorCheck.success) {
      throw new Error('Non-participant was able to access private direct conversation');
    }

    // 5. Participant can retrieve conversation details
    const aminaGet = convService.getConversationById(conv1.id, aminaId);
    if (!aminaGet.success || !aminaGet.conversation) {
      throw new Error(`Participant could not get conversation: ${aminaGet.error}`);
    }

    // 6. Blocked User conversation prevention
    contactsService.blockUser(aminaId, zainabId, 'Harassment');
    const blockedRes = convService.getOrCreateDirectConversation(aminaId, zainabId);
    if (blockedRes.success) {
      throw new Error('Direct conversation permitted between blocked users');
    }
    const reverseBlockedRes = convService.getOrCreateDirectConversation(zainabId, aminaId);
    if (reverseBlockedRes.success) {
      throw new Error('Direct conversation permitted from blocked user target');
    }

    // 7. List user conversations
    const userConvs = convService.getUserConversations(aminaId);
    if (userConvs.length === 0) {
      throw new Error('User conversation list should contain at least 1 conversation');
    }
    const listed = userConvs.find((c) => c.id === conv1.id);
    if (!listed || !listed.otherParticipant || listed.otherParticipant.userId !== abubakarId) {
      throw new Error('Listed conversation did not properly resolve otherParticipant');
    }

    return {
      name: 'Conversation Lifecycle, One-to-One Uniqueness & Access Control Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Conversation Lifecycle, One-to-One Uniqueness & Access Control Verification',
      passed: false,
      error: err.message,
    };
  }
}
