import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { InMemoryNetworkingRepository } from '../../apps/api/src/modules/networking/networking.repository.ts';
import { NetworkingService } from '../../apps/api/src/modules/networking/networking.service.ts';
import { InMemoryProfileIdentityRepository } from '../../apps/api/src/modules/profiles/profile.repository.ts';
import { UserRole } from '../../packages/shared-types/src/index.ts';

export async function testNetworkingFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const profileRepo = new InMemoryProfileIdentityRepository();
    const networkingRepo = new InMemoryNetworkingRepository();
    const service = new NetworkingService(store, networkingRepo, profileRepo);

    const alice = 'a1111111-1111-4111-8111-111111111111';
    const bob = 'a2222222-2222-4222-8222-222222222222';
    const charlie = 'a3333333-3333-4333-8333-333333333333';
    const dave = 'a4444444-4444-4444-8444-444444444444';

    // Setup: Create profiles for testing
    await profileRepo.saveProfessional({ id: '1', accountId: bob, headline: 'Software Engineer', occupation: 'Developer', skills: [], visibility: 'public', verificationState: 'unverified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveVendor({ id: '2', accountId: charlie, displayName: 'Tech Services', category: 'technology', visibility: 'public', verificationState: 'unverified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveProfessional({ id: '3', accountId: dave, headline: 'Team Lead', skills: [], visibility: 'contacts', verificationState: 'unverified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });

    // Test 1: Discover public professional profile
    const discovery = await service.discoverProfiles(alice, { identityType: 'professional' });
    if (!discovery.success || !discovery.data?.results.find(r => r.accountId === bob)) throw new Error('Failed to discover public profile');

    // Test 2: Discover vendor profile with category filter
    const vendorDiscovery = await service.discoverProfiles(alice, { identityType: 'vendor', category: 'technology' });
    if (!vendorDiscovery.success || !vendorDiscovery.data?.results.find(r => r.accountId === charlie)) throw new Error('Vendor discovery failed');

    // Test 3: Private profile protection is tested via discoverProfiles logic
    const contactsNotVisible = await service.discoverProfiles(alice, { identityType: 'professional' });
    const daveFound = contactsNotVisible.success && contactsNotVisible.data?.results.some(r => r.accountId === dave);
    if (daveFound) throw new Error('Contacts-only profile shown to non-contact');

    // Test 4: Blocked profile protection
    store.blockUser(bob, charlie);
    const blockedDiscovery = await service.discoverProfiles(bob, { identityType: 'vendor' });
    const hasBlocked = blockedDiscovery.success && blockedDiscovery.data?.results.some(r => r.accountId === charlie);
    if (hasBlocked) throw new Error('Blocked profile discoverable');

    // Test 5: Contacts-only becomes visible after relationship acceptance
    const relReq = store.createRelationshipRequest(alice, dave);
    if (!relReq.success || !relReq.relationship?.id) throw new Error('Failed to create relationship request');
    store.acceptRelationship(relReq.relationship.id, dave);
    const afterAccept = await service.discoverProfiles(alice, { identityType: 'professional' });
    const nowVisible = afterAccept.success && afterAccept.data?.results.some(r => r.accountId === dave);
    if (!nowVisible) throw new Error('Contacts-only profile not shown after relationship accepted');

    // Test 6: Self-connection rejection
    const selfReq = await service.sendRequest(alice, alice);
    if (selfReq.success) throw new Error('Self-connection allowed');

    // Test 7: Send request
    const request = await service.sendRequest(alice, bob);
    if (!request.success || !request.data?.id) throw new Error('Failed to send request');

    // Test 8: Duplicate request prevention
    const dup = await service.sendRequest(alice, bob);
    if (dup.success) throw new Error('Duplicate request allowed');

    // Test 9: Blocked user cannot receive requests
    store.blockUser(bob, dave);
    const blockedReq = await service.sendRequest(bob, dave);
    if (blockedReq.success) throw new Error('Request to blocked user allowed');

    // Test 10: Accept request
    const accepted = await service.acceptRequest(bob, request.data!.id);
    if (!accepted.success || accepted.data?.state !== 'connected') throw new Error('Failed to accept request');

    // Test 11: Cannot accept from wrong recipient
    const req2 = await service.sendRequest(alice, charlie);
    const wrongAccept = await service.acceptRequest(alice, req2.data!.id);
    if (wrongAccept.success) throw new Error('Wrong recipient accepted request');

    // Test 12: Reject request
    const req3 = await service.sendRequest(alice, dave);
    const rejected = await service.rejectRequest(dave, req3.data!.id);
    if (!rejected.success || rejected.data?.state !== 'rejected') throw new Error('Failed to reject request');

    // Test 13: Cancel outgoing request
    const req4 = await service.sendRequest(alice, dave);
    const cancelled = await service.cancelRequest(alice, req4.data!.id);
    if (!cancelled.success || cancelled.data?.state !== 'cancelled') throw new Error('Failed to cancel request');

    // Test 14: Remove connection
    const connRemoved = await service.removeConnection(alice, request.data!.id);
    if (!connRemoved.success) throw new Error('Failed to remove connection');

    // Test 15: Get incoming requests
    const req5 = await service.sendRequest(dave, alice);
    const incoming = await service.getIncomingRequests(alice);
    if (!incoming.success || incoming.data?.total === 0) throw new Error('Incoming requests not retrieved');

    // Test 16: Get outgoing requests
    const req6 = await service.sendRequest(alice, dave);
    const outgoing = await service.getOutgoingRequests(alice);
    if (!outgoing.success || outgoing.data?.total === 0) throw new Error('Outgoing requests not retrieved');

    // Test 17: Get connections
    const connList = await service.getConnections(alice);
    if (!connList.success) throw new Error('Failed to get connections');

    // Test 18: Pagination works
    const paginated = await service.discoverProfiles(alice, { limit: 1, offset: 0 });
    if (!paginated.success || paginated.data?.limit !== 1) throw new Error('Pagination failed');

    // Test 19: Text search filter
    const textSearch = await service.discoverProfiles(alice, { query: 'Engineer' });
    if (!textSearch.success) throw new Error('Text search failed');

    // Test 20: Invalid state transitions
    const testReq = await service.sendRequest(alice, dave);
    const rejectThenAccept = await service.acceptRequest(dave, testReq.data!.id);
    const rejectedAgain = await service.rejectRequest(dave, testReq.data!.id);
    if (rejectedAgain.success) throw new Error('Invalid state transition allowed');

    return { name: 'Step 37 Business Networking & Professional Discovery', passed: true };
  } catch (err: any) {
    return { name: 'Step 37 Business Networking & Professional Discovery', passed: false, error: err.message };
  }
}
