import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { PrivacyVisibility, RelationshipStatus } from '../../packages/shared-types/src/index.ts';

export async function testUserDiscovery(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const service = new ContactsService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111'; // Amina Yusuf

    // 1. Search by handle with and without '@'
    const res1 = service.searchUsers(aminaId, '@sanusi_lamido');
    if (res1.users.length !== 1 || res1.users[0].handle !== 'sanusi_lamido') {
      throw new Error(`Handle search with '@' failed: ${JSON.stringify(res1)}`);
    }

    const res2 = service.searchUsers(aminaId, 'sanusi');
    if (res2.users.length !== 1 || res2.users[0].fullName !== 'Dr. Sanusi Lamido') {
      throw new Error(`Partial handle search failed: ${JSON.stringify(res2)}`);
    }

    // 2. Search by full name (case insensitive)
    const res3 = service.searchUsers(aminaId, 'zainab al-hassan');
    if (res3.users.length !== 1 || res3.users[0].handle !== 'zainab_alhassan') {
      throw new Error(`Full name search failed: ${JSON.stringify(res3)}`);
    }

    // 3. Search self should return empty (cannot discover oneself)
    const resSelf = service.searchUsers(aminaId, 'amina_yusuf');
    if (resSelf.users.length !== 0) {
      throw new Error('Search unexpectedly returned caller user account');
    }

    // 4. Privacy Check: Phone number masking
    // Dr. Sanusi Lamido has phoneNumberVisibility = CONTACTS, and Amina is not yet accepted contact
    const sanusiInSearch = res1.users[0];
    if (sanusiInSearch.phoneNumber !== undefined) {
      throw new Error(`Phone number was leaked for non-contact with CONTACTS privacy: ${sanusiInSearch.phoneNumber}`);
    }

    // Abubakar Sadiq is accepted contact with CONTACTS privacy -> Phone number should be visible
    const resAbubakar = service.searchUsers(aminaId, 'abubakar_sadiq');
    if (resAbubakar.users.length !== 1) {
      throw new Error('Failed to find accepted contact in search');
    }
    if (!resAbubakar.users[0].phoneNumber) {
      throw new Error('Phone number hidden for accepted contact with CONTACTS privacy setting');
    }

    // 5. Blocked user exclusion in search
    const ibrahimId = 'a6666666-6666-4666-8666-666666666666';
    store.blockUser(aminaId, ibrahimId, 'Test block');

    const resBlocked = service.searchUsers(aminaId, 'ibrahim_musa');
    if (resBlocked.users.length !== 0) {
      throw new Error('Blocked user was returned in search results');
    }

    // Reverse check: Ibrahim searching for Amina should also be shielded
    const resReverseBlocked = service.searchUsers(ibrahimId, 'amina');
    if (resReverseBlocked.users.length !== 0) {
      throw new Error('Bidirectional shielding failed: blocker was returned in search for blocked user');
    }

    // 6. Pagination test
    const allSearch = service.searchUsers(aminaId, 'a', 2, 1);
    if (allSearch.users.length > 2) {
      throw new Error(`Pagination limit exceeded: expected <=2, got ${allSearch.users.length}`);
    }

    return {
      name: 'User Discovery, Search & Privacy Masking Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'User Discovery, Search & Privacy Masking Verification',
      passed: false,
      error: err.message,
    };
  }
}
