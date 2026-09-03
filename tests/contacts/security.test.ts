import { ContactsController } from '../../apps/api/src/modules/contacts/contacts.controller.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { DevicePlatform, ReportCategory } from '../../packages/shared-types/src/index.ts';

export async function testContactsSecurity(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const authService = new AuthService(store);
    const controller = new ContactsController();

    // 1. Authenticate Amina
    const aminaLogin = await authService.login(
      {
        identifier: '+234 801 234 5678',
        password: 'ArewaPass2026!',
        platform: DevicePlatform.WEB,
      },
      '127.0.0.1'
    );
    if (!aminaLogin.success || !aminaLogin.data) {
      throw new Error('Amina login failed during test setup');
    }
    const aminaToken = `Bearer ${aminaLogin.data.tokens.accessToken}`;

    // 2. Authenticate Abubakar
    const abubakarLogin = await authService.login(
      {
        identifier: '+234 802 345 6789',
        password: 'AdminSecure2026#',
        platform: DevicePlatform.WEB,
      },
      '127.0.0.1'
    );
    if (!abubakarLogin.success || !abubakarLogin.data) {
      throw new Error('Abubakar login failed during test setup');
    }
    const abubakarToken = `Bearer ${abubakarLogin.data.tokens.accessToken}`;

    // 3. Unauthenticated requests must fail
    const unauthSearch = await controller.searchUsers(undefined, 'sanusi');
    if (unauthSearch.success) {
      throw new Error('Unauthenticated search request succeeded');
    }

    const unauthContacts = await controller.getContacts(undefined);
    if (unauthContacts.success) {
      throw new Error('Unauthenticated contacts request succeeded');
    }

    // 4. IDOR Prevention: Fatima sent a request to Amina (rel_fatima_amina_002).
    // Abubakar attempting to accept Amina's request should be rejected!
    const idorAccept = await controller.acceptRequest(abubakarToken, 'rel_fatima_amina_002');
    if (idorAccept.success) {
      throw new Error('IDOR vulnerability: Third party was able to accept another user connection request');
    }

    // Amina accepting should succeed
    const legitimateAccept = await controller.acceptRequest(aminaToken, 'rel_fatima_amina_002');
    if (!legitimateAccept.success) {
      throw new Error('Legitimate recipient accept failed');
    }

    // 5. Rate limiting / abuse checks (e.g. reporting with empty fields)
    const badReport = await controller.reportUser(aminaToken, {
      reportedUserId: '',
      category: ReportCategory.SPAM,
    });
    if (badReport.success) {
      throw new Error('Invalid report with missing user ID was accepted');
    }

    return {
      name: 'Contacts & Discovery Security, IDOR Shield & Authorization Verification',
      passed: true,
    };
  } catch (err: any) {
    return {
      name: 'Contacts & Discovery Security, IDOR Shield & Authorization Verification',
      passed: false,
      error: err.message,
    };
  }
}
