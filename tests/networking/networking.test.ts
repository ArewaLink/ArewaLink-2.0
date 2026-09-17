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
    if (!req2.success || !req2.data) throw new Error('Failed to create wrong-recipient request');
    const wrongAccept = await service.acceptRequest(alice, req2.data.id);
    if (wrongAccept.success) throw new Error('Wrong recipient accepted request');

    // Test 12: Reject request
    const req3 = await service.sendRequest(alice, dave);
    if (!req3.success || !req3.data) throw new Error('Failed to create reject request');
    const rejected = await service.rejectRequest(dave, req3.data.id);
    if (!rejected.success || rejected.data?.state !== 'rejected') throw new Error('Failed to reject request');

    // Test 13: Cancel outgoing request
    const req4 = await service.sendRequest(alice, dave);
    if (!req4.success || !req4.data) throw new Error('Failed to create cancel request');
    const cancelled = await service.cancelRequest(alice, req4.data.id);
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
    if (!testReq.success || !testReq.data) throw new Error('Failed to create transition request');
    const rejectThenAccept = await service.acceptRequest(dave, testReq.data.id);
    const rejectedAgain = await service.rejectRequest(dave, testReq.data.id);
    if (rejectedAgain.success) throw new Error('Invalid state transition allowed');

    return { name: 'Step 37 Business Networking & Professional Discovery', passed: true };
  } catch (err: any) {
    return { name: 'Step 37 Business Networking & Professional Discovery', passed: false, error: err.message };
  }
}

export async function testStep38NetworkingRecommendations(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const profileRepo = new InMemoryProfileIdentityRepository();
    const networkingRepo = new InMemoryNetworkingRepository();
    const service = new NetworkingService(store, networkingRepo, profileRepo);

    const alice = 'd1111111-1111-4111-8111-111111111111';
    const bob = 'd2222222-2222-4222-8222-222222222222';
    const charlie = 'd3333333-3333-4333-8333-333333333333';
    const ivan = 'd3344444-3344-4334-8334-333333333333';
    const dora = 'd4444444-4444-4444-8444-444444444444';
    const eve = 'd5555555-5555-4555-8555-555555555555';
    const frank = 'd6666666-6666-4666-8666-666666666666';
    const grace = 'd7777777-7777-4777-8777-777777777777';

    const basePrivacy = {
      phoneNumberVisibility: 'everyone',
      lastSeenVisibility: 'everyone',
      onlineStatusVisibility: 'everyone',
      profilePhotoVisibility: 'everyone',
      whoCanAddToGroups: 'everyone',
      whoCanCallMe: 'everyone',
      readReceiptsEnabled: true,
    } as const;

    const baseSettings = {
      themePreference: 'dark',
      languagePreference: 'en',
      notificationsEnabled: true,
      notificationSounds: true,
      messagePreviews: true,
      callNotifications: true,
      autoDownloadMedia: true,
    } as const;

    const seed = (id: string, handle: string, fullName: string, role = 'user' as const) => {
      store.createAccountWithProfile({
        id,
        phoneNumber: `+23480${Math.random().toString().slice(2, 10)}`,
        email: `${handle}@arewalink.ng`,
        handle,
        passwordHash: 'hash',
        passwordSalt: 'salt',
        status: 'active' as any,
        role: role as any,
        isVerified: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        profile: {
          id: `prof_${handle}`,
          userId: id,
          phoneNumber: `+23480${Math.random().toString().slice(2, 10)}`,
          email: `${handle}@arewalink.ng`,
          handle,
          fullName,
          avatarUrl: '',
          bio: 'Professional network member',
          statusMessage: 'Ready to connect',
          role: role as any,
          isVerified: true,
          privacy: basePrivacy as any,
          settings: baseSettings as any,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }
      });
    };

    seed(alice, 'alice_reco', 'Alice Reco');
    seed(bob, 'bob_reco', 'Bob Reco');
    seed(charlie, 'charlie_reco', 'Charlie Reco');
    seed(ivan, 'ivan_reco', 'Ivan Reco');
    seed(dora, 'dora_reco', 'Dora Reco');
    seed(eve, 'eve_reco', 'Eve Reco');
    seed(frank, 'frank_reco', 'Frank Reco');
    seed(grace, 'grace_reco', 'Grace Reco');

    await profileRepo.saveProfessional({ id: 'p1', accountId: alice, headline: 'Product Engineer', occupation: 'Engineer', industry: 'technology', skills: ['typescript', 'architecture'], visibility: 'public', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveProfessional({ id: 'p2', accountId: bob, headline: 'Senior Engineer', occupation: 'Engineer', industry: 'technology', skills: ['typescript', 'payments'], visibility: 'public', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveVendor({ id: 'v1', accountId: charlie, displayName: 'Connected Digital', category: 'technology', serviceArea: 'Kaduna', description: 'Connected technology support', visibility: 'public', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveVendor({ id: 'v2', accountId: ivan, displayName: 'Northwind Digital', category: 'technology', serviceArea: 'Kaduna', description: 'Technology support', visibility: 'public', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveBusiness({ id: 'b1', accountId: dora, businessName: 'Aso Labs', industry: 'technology', location: 'Abuja', description: 'Software company', visibility: 'public', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveBusiness({ id: 'b2', accountId: eve, businessName: 'Private Ventures', industry: 'healthcare', location: 'Lagos', visibility: 'private', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveProfessional({ id: 'p3', accountId: frank, headline: 'Finance Analyst', occupation: 'Analyst', industry: 'finance', skills: ['risk'], visibility: 'public', verificationState: 'verified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await profileRepo.saveProfessional({ id: 'p4', accountId: grace, headline: 'Researcher', occupation: 'Engineer', industry: 'technology', skills: ['typescript'], visibility: 'contacts', verificationState: 'unverified', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });

    const pending = store.createRelationshipRequest(alice, grace);
    if (!pending.success || !pending.relationship?.id) throw new Error('Failed to create pending relationship');

    store.blockUser(alice, frank);

    const connected = store.createRelationshipRequest(alice, charlie);
    if (!connected.success || !connected.relationship?.id) throw new Error('Failed to create outgoing relationship');
    store.acceptRelationship(connected.relationship.id, charlie);

    const result = await service.getRecommendations(alice, { limit: 20 });
    if (!result.success) throw new Error('Recommendation generation failed');

    const ids = result.data!.results.map(r => r.accountId);
    if (!ids.includes(bob)) throw new Error('Public professional recommendation missing');
    if (!ids.includes(ivan)) throw new Error('Public vendor recommendation missing');
    if (!ids.includes(dora)) throw new Error('Public business recommendation missing');
    if (ids.includes(eve)) throw new Error('Private candidate leaked into recommendations');
    if (ids.includes(frank)) throw new Error('Blocked candidate leaked into recommendations');
    if (ids.includes(alice)) throw new Error('Self candidate leaked into recommendations');
    if (ids.includes(charlie)) throw new Error('Connected user leaked into recommendations');
    if (ids.includes(grace)) throw new Error('Pending/contacts candidate leaked into recommendations');

    const bobRec = result.data!.results.find(r => r.accountId === bob)!;
    if (!bobRec.reasons.includes('SAME_INDUSTRY') && !bobRec.reasons.includes('SHARED_SKILL') && !bobRec.reasons.includes('SAME_OCCUPATION')) {
      throw new Error('Same-industry/occupation/skill reason missing');
    }

    const aliceScore = bobRec.score;
    const sorted = [...result.data!.results].sort((a, b) => b.score - a.score || a.accountId.localeCompare(b.accountId));
    if (result.data!.results[0].score !== sorted[0].score || result.data!.results[0].accountId !== sorted[0].accountId) {
      throw new Error('Deterministic recommendation ordering failed');
    }

    if (aliceScore < 0 || aliceScore > 100) throw new Error('Recommendation score out of bound');

    const filtered = await service.getRecommendations(alice, { limit: 10, identityType: 'vendor' });
    if (!filtered.success || filtered.data!.results.some(r => r.profileType !== 'vendor') || !filtered.data!.results.some(r => r.accountId === ivan)) {
      throw new Error('Identity-type filter failed');
    }

    const paged = await service.getRecommendations(alice, { limit: 1, cursor: bob });
    if (!paged.success || paged.data!.results.length !== 1 || paged.data!.results[0].accountId === bob) {
      throw new Error('Cursor pagination failed');
    }

    const stableA = await service.getRecommendations(alice, { limit: 20 });
    const stableB = await service.getRecommendations(alice, { limit: 20 });
    if (!stableA.success || !stableB.success || JSON.stringify(stableA.data.results) !== JSON.stringify(stableB.data.results)) {
      throw new Error('Recommendation ranking is not stable');
    }

    return { name: 'Step 38 Networking Recommendations', passed: true };
  } catch (err: any) {
    return { name: 'Step 38 Networking Recommendations', passed: false, error: err.message };
  }
}
