import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { UsersService } from '../../apps/api/src/modules/users/users.service.ts';
import { ContactsService } from '../../apps/api/src/modules/contacts/contacts.service.ts';
import { RelationshipStatus } from '../../packages/shared-types/src/index.ts';

export async function testUsernameDiscovery(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const usersService = new UsersService(store);
    const contactsService = new ContactsService(store);
    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const adminId = 'a2222222-2222-4222-8222-222222222222';

    const normalized = store.normalizeUsername('  @Amina_Yusuf  ');
    if (normalized !== 'amina_yusuf') {
      throw new Error(`Username normalization failed: ${normalized}`);
    }

    const availability = usersService.checkUsernameAvailability('Amina_Yusuf');
    if (availability.available !== false || availability.reason !== 'USERNAME_TAKEN') {
      throw new Error(`Username collision check failed: ${JSON.stringify(availability)}`);
    }

    const reserved = usersService.checkUsernameAvailability('support');
    if (reserved.available !== false || reserved.reason !== 'RESERVED_USERNAME') {
      throw new Error(`Reserved username check failed: ${JSON.stringify(reserved)}`);
    }

    const claimed = usersService.claimUsername(aminaId, 'amina_new_alias');
    if (!claimed.success || claimed.data?.normalized !== 'amina_new_alias') {
      throw new Error(`Authorized username claim failed: ${JSON.stringify(claimed)}`);
    }

    const unauthorized = usersService.claimUsername(adminId, 'amina_new_alias');
    if (unauthorized.success !== false || unauthorized.errorCode !== 'USERNAME_TAKEN') {
      throw new Error(`Unauthorized or duplicate claim was not rejected: ${JSON.stringify(unauthorized)}`);
    }

    const lookup = usersService.getPublicUsernameProfile('amina_new_alias');
    if (!lookup || lookup.userId !== aminaId || lookup.username !== 'amina_new_alias') {
      throw new Error(`Public username profile lookup failed: ${JSON.stringify(lookup)}`);
    }

    const discoverable = contactsService.searchUsers(adminId, '@amina_new_alias');
    if (discoverable.users.length !== 1 || discoverable.users[0].handle !== 'amina_new_alias') {
      throw new Error(`Username discovery failed: ${JSON.stringify(discoverable)}`);
    }

    const qr = usersService.generateQrDiscoveryPayload('amina_new_alias');
    if (!qr.startsWith('arewalink://user/')) {
      throw new Error(`QR payload generation failed: ${qr}`);
    }

    const qrValidation = usersService.validateQrDiscoveryPayload(qr);
    if (!qrValidation.valid || qrValidation.username !== 'amina_new_alias') {
      throw new Error(`QR validation failed: ${JSON.stringify(qrValidation)}`);
    }

    const badQr = usersService.validateQrDiscoveryPayload('https://evil.example/attack');
    if (badQr.valid !== false) {
      throw new Error(`Malformed QR payload should be rejected: ${JSON.stringify(badQr)}`);
    }

    const match = contactsService.matchContactCandidates(aminaId, [
      { phoneNumber: '+2348012345678', fullName: 'Amina Yusuf' },
      { phoneNumber: '+2348023456789', fullName: 'Abubakar Sadiq' },
    ]);
    if (!match.matches.some((user) => user.userId === adminId && user.username === 'abubakar_sadiq')) {
      throw new Error(`Contact matching did not return the non-self safe match: ${JSON.stringify(match)}`);
    }

    const blocked = contactsService.matchContactCandidates(aminaId, [{ phoneNumber: '+2348066666666', fullName: 'Ibrahim Musa' }]);
    if (blocked.matches.length > 0) {
      throw new Error(`Blocked or absent contact should not match: ${JSON.stringify(blocked)}`);
    }

    return {
      name: 'Username normalization, reservation, discovery, QR validation, and privacy-safe matching',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Username normalization, reservation, discovery, QR validation, and privacy-safe matching',
      passed: false,
      error: err.message,
    };
  }
}
