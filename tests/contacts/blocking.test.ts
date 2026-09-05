import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { RelationshipStatus } from '../../packages/shared-types/src/index.ts';

export async function testBlockingFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const service = new ContactsService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const abubakarId = 'a2222222-2222-4222-8222-222222222222'; // initially accepted contact

    // 1. Initial State: Amina & Abubakar are accepted contacts
    if (store.getRelationshipStatusForUser(aminaId, abubakarId) !== RelationshipStatus.ACCEPTED) {
      throw new Error('Precondition failed: Amina & Abubakar should be initial contacts');
    }

    // 2. Prevent Self-Blocking
    const selfBlock = service.blockUser(aminaId, aminaId);
    if (selfBlock.success) {
      throw new Error('Self-blocking was unexpectedly permitted');
    }

    // 3. Block Contact: Should immediately sever relationship and store block record
    const blockRes = service.blockUser(aminaId, abubakarId, 'Unsolicited messages');
    if (!blockRes.success || !blockRes.blockRecord) {
      throw new Error(`Failed to block user: ${blockRes.error}`);
    }

    // Relationship status should now be BLOCKED
    if (store.getRelationshipStatusForUser(aminaId, abubakarId) !== RelationshipStatus.BLOCKED) {
      throw new Error('Status did not transition to BLOCKED after block');
    }
    if (store.getRelationshipStatusForUser(abubakarId, aminaId) !== RelationshipStatus.BLOCKED) {
      throw new Error('Blocked user perspective did not reflect BLOCKED state');
    }

    // Contact book should no longer contain blocked user
    const aminaContacts = service.getContacts(aminaId);
    if (aminaContacts.some((c) => c.userId === abubakarId)) {
      throw new Error('Blocked user still present in contacts list');
    }

    // 4. Blocked list retrieval
    const blockedList = service.getBlockedUsers(aminaId);
    if (blockedList.length !== 1 || blockedList[0].blockedId !== abubakarId) {
      throw new Error(`Blocked list mismatch: ${JSON.stringify(blockedList)}`);
    }

    // 5. Blocked User cannot send connection request
    const badReq = service.sendConnectionRequest(abubakarId, aminaId);
    if (badReq.success) {
      throw new Error('Blocked user was able to send connection request');
    }

    // 6. Unblock User: Restores neutral state (NONE)
    const unblockRes = service.unblockUser(aminaId, abubakarId);
    if (!unblockRes.success) {
      throw new Error(`Failed to unblock user: ${unblockRes.error}`);
    }

    if (store.getRelationshipStatusForUser(aminaId, abubakarId) !== RelationshipStatus.NONE) {
      throw new Error('Relationship status did not revert to NONE after unblock');
    }

    return {
      name: 'User Blocking, Bidirectional Shielding & Severing Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'User Blocking, Bidirectional Shielding & Severing Verification',
      passed: false,
      error: err.message,
    };
  }
}
