import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { RelationshipStatus } from '../../packages/shared-types/src/index.ts';

export async function testRelationshipStateMachine(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const service = new ContactsService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const sanusiId = 'a4444444-4444-4444-8444-444444444444';
    const ibrahimId = 'a6666666-6666-4666-8666-666666666666';

    // 1. Initial State: NONE
    const initialStatus = store.getRelationshipStatusForUser(aminaId, sanusiId);
    if (initialStatus !== RelationshipStatus.NONE) {
      throw new Error(`Expected initial status to be NONE, got ${initialStatus}`);
    }

    // 2. Prevent Self-Relationship
    const selfRes = service.sendConnectionRequest(aminaId, aminaId);
    if (selfRes.success) {
      throw new Error('Self-connection request was unexpectedly allowed');
    }

    // 3. Send Connection Request: NONE -> PENDING_OUTGOING / PENDING_INCOMING
    const sendRes = service.sendConnectionRequest(aminaId, sanusiId);
    if (!sendRes.success || !sendRes.relationship) {
      throw new Error(`Failed to send connection request: ${sendRes.error}`);
    }

    const aminaPerspective = store.getRelationshipStatusForUser(aminaId, sanusiId);
    const sanusiPerspective = store.getRelationshipStatusForUser(sanusiId, aminaId);

    if (aminaPerspective !== RelationshipStatus.PENDING_OUTGOING) {
      throw new Error(`Sender perspective expected PENDING_OUTGOING, got ${aminaPerspective}`);
    }
    if (sanusiPerspective !== RelationshipStatus.PENDING_INCOMING) {
      throw new Error(`Recipient perspective expected PENDING_INCOMING, got ${sanusiPerspective}`);
    }

    // 4. Duplicate Request Prevention
    const dupRes = service.sendConnectionRequest(aminaId, sanusiId);
    if (dupRes.success) {
      throw new Error('Duplicate connection request was unexpectedly allowed');
    }

    // 5. Accept Request: PENDING -> ACCEPTED
    const acceptRes = service.acceptConnectionRequest(sanusiId, sendRes.relationship.id);
    if (!acceptRes.success) {
      throw new Error(`Failed to accept request: ${acceptRes.error}`);
    }

    const aminaAfterAccept = store.getRelationshipStatusForUser(aminaId, sanusiId);
    const sanusiAfterAccept = store.getRelationshipStatusForUser(sanusiId, aminaId);
    if (aminaAfterAccept !== RelationshipStatus.ACCEPTED || sanusiAfterAccept !== RelationshipStatus.ACCEPTED) {
      throw new Error('Accepted relationship did not reflect ACCEPTED on both user perspectives');
    }

    // Check contact list contains new contact
    const aminaContacts = service.getContacts(aminaId);
    if (!aminaContacts.some((c) => c.userId === sanusiId)) {
      throw new Error('Accepted contact not present in user contact book');
    }

    // 6. Remove Contact: ACCEPTED -> NONE
    const removeRes = service.removeContact(aminaId, sanusiId);
    if (!removeRes.success) {
      throw new Error(`Failed to remove contact: ${removeRes.error}`);
    }

    const statusAfterRemove = store.getRelationshipStatusForUser(aminaId, sanusiId);
    if (statusAfterRemove !== RelationshipStatus.NONE) {
      throw new Error(`Expected status NONE after contact removal, got ${statusAfterRemove}`);
    }

    // 7. Test Cancel Outgoing Request Flow
    const req2 = service.sendConnectionRequest(aminaId, ibrahimId);
    if (!req2.success || !req2.relationship) {
      throw new Error('Failed to send second request');
    }

    // Recipient trying to cancel should fail (must decline, not cancel)
    const badCancel = service.cancelConnectionRequest(ibrahimId, req2.relationship.id);
    if (badCancel.success) {
      throw new Error('Non-requester was able to cancel outgoing request');
    }

    // Requester cancels
    const cancelRes = service.cancelConnectionRequest(aminaId, req2.relationship.id);
    if (!cancelRes.success) {
      throw new Error(`Failed to cancel request: ${cancelRes.error}`);
    }

    if (store.getRelationshipStatusForUser(aminaId, ibrahimId) !== RelationshipStatus.NONE) {
      throw new Error('Status not reset to NONE after request cancellation');
    }

    // 8. Test Decline Incoming Request Flow
    const req3 = service.sendConnectionRequest(ibrahimId, aminaId);
    if (!req3.success || !req3.relationship) {
      throw new Error('Failed to send incoming test request');
    }

    const declineRes = service.declineConnectionRequest(aminaId, req3.relationship.id);
    if (!declineRes.success) {
      throw new Error(`Failed to decline request: ${declineRes.error}`);
    }

    if (store.getRelationshipStatusForUser(aminaId, ibrahimId) !== RelationshipStatus.NONE) {
      throw new Error('Status not reset to NONE after request decline');
    }

    return {
      name: 'Relationship State Machine & Lifecycle Transitions Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Relationship State Machine & Lifecycle Transitions Verification',
      passed: false,
      error: err.message,
    };
  }
}
