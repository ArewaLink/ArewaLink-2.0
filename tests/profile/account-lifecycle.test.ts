import { UsersService } from '../../apps/api/src/modules/users/users.service.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AccountStatus } from '../../packages/shared-types/src/index.ts';

export async function testAccountLifecycleAndSecurity(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const usersService = new UsersService(store);
    const authService = new AuthService(store);

    const aminaId = 'a1111111-1111-4111-8111-111111111111';

    // 1. Change Password Test
    // Incorrect current password should fail
    const badPassRes = await usersService.changePassword(aminaId, {
      currentPassword: 'WrongPassword123!',
      newPassword: 'BrandNewSecurePass2026#',
    });
    if (badPassRes.success) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Password change with incorrect old password should fail' };
    }

    // Correct current password succeeds and updates password
    const goodPassRes = await usersService.changePassword(aminaId, {
      currentPassword: 'ArewaPass2026!',
      newPassword: 'BrandNewSecurePass2026#',
    });
    if (!goodPassRes.success) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Password change failed with valid credentials' };
    }

    // Login with new password succeeds
    const loginWithNew = await authService.login({
      identifier: '+2348012345678',
      password: 'BrandNewSecurePass2026#',
    });
    if (!loginWithNew.success) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Login with updated password failed' };
    }

    // 2. Account Deactivation Test
    // Incorrect password for deactivation fails
    const badDeactRes = await usersService.deactivateAccount(aminaId, {
      password: 'WrongPassword!',
      reason: 'Taking a break from social messaging',
    });
    if (badDeactRes.success) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Account deactivation with wrong password should fail' };
    }

    // Valid deactivation succeeds
    const goodDeactRes = await usersService.deactivateAccount(aminaId, {
      password: 'BrandNewSecurePass2026#',
      reason: 'Taking a temporary study break in Zaria',
    });
    if (!goodDeactRes.success || !('data' in goodDeactRes)) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Account deactivation failed with correct password' };
    }

    if (goodDeactRes.data.status !== AccountStatus.DEACTIVATED) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Account status should be DEACTIVATED' };
    }

    // 3. Account Deletion Request Test (On a separate account)
    const adminId = 'a2222222-2222-4222-8222-222222222222';

    // Bad confirmation phrase fails
    const badPhraseRes = await usersService.requestAccountDeletion(adminId, {
      password: 'AdminSecure2026#',
      confirmationPhrase: 'DELETE PLEASE',
    });
    if (badPhraseRes.success) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Deletion request should require exact "DELETE MY ACCOUNT" phrase' };
    }

    // Correct phrase and password succeeds with 30-day scheduled date
    const goodDeleteRes = await usersService.requestAccountDeletion(adminId, {
      password: 'AdminSecure2026#',
      confirmationPhrase: 'DELETE MY ACCOUNT',
      reason: 'Closing test account',
    });
    if (!goodDeleteRes.success || !('data' in goodDeleteRes)) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Deletion request failed with valid inputs' };
    }

    if (!goodDeleteRes.data.scheduledDeletionDate) {
      return { name: 'Account Lifecycle & Security', passed: false, error: 'Scheduled deletion date must be computed (30-day grace period)' };
    }

    return { name: 'Account Lifecycle & Security', passed: true };
  } catch (err: any) {
    return { name: 'Account Lifecycle & Security', passed: false, error: err.message };
  }
}
