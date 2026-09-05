import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { DevicePlatform } from '../../packages/shared-types/src/index.ts';

export async function testAuthService(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const authService = new AuthService(store);

    // 1. Test Demo Account Login (Amina Yusuf)
    const loginRes = await authService.login(
      {
        identifier: '+234 801 234 5678',
        password: 'ArewaPass2026!',
        deviceName: 'Test Workstation',
        platform: DevicePlatform.WEB,
      },
      '127.0.0.1',
      'TestAgent'
    );

    if (!loginRes.success || !loginRes.data) {
      throw new Error(`Demo login failed: ${JSON.stringify(loginRes)}`);
    }

    if (!loginRes.data.tokens.accessToken || !loginRes.data.tokens.refreshToken) {
      throw new Error('Tokens missing from login response');
    }

    if (loginRes.data.user.phoneNumber !== '+2348012345678') {
      throw new Error(`Unexpected user phone in response: ${loginRes.data.user.phoneNumber}`);
    }

    // 2. Test Invalid Password Rejection
    const badLoginRes = await authService.login(
      {
        identifier: '+234 801 234 5678',
        password: 'WrongPassword999!',
      },
      '127.0.0.1'
    );

    if (badLoginRes.success) {
      throw new Error('Login with incorrect password succeeded');
    }

    // 3. Test New User Registration Flow
    const testPhone = `+234809${Math.floor(1000000 + Math.random() * 9000000)}`;
    const testHandle = `testuser_${Math.floor(1000 + Math.random() * 9000)}`;

    const regRes = await authService.register(
      {
        fullName: 'Test Automated User',
        phoneNumber: testPhone,
        handle: testHandle,
        password: 'TestPassSecure2026!',
        deviceName: 'Automated Device',
        platform: DevicePlatform.ANDROID,
      },
      '127.0.0.1'
    );

    if (!regRes.success || !regRes.data) {
      throw new Error(`User registration failed: ${JSON.stringify(regRes)}`);
    }

    if (regRes.data.user.fullName !== 'Test Automated User') {
      throw new Error('Registered user profile mismatch');
    }

    // 4. Test Duplicate Phone Registration Prevention
    const duplicateRes = await authService.register(
      {
        fullName: 'Duplicate User',
        phoneNumber: testPhone,
        password: 'TestPassSecure2026!',
      },
      '127.0.0.1'
    );

    if (duplicateRes.success) {
      throw new Error('Duplicate phone registration succeeded');
    }

    // 5. Test Token Refresh & Rotation Flow
    const refreshRes = await authService.refreshToken(
      {
        refreshToken: regRes.data.tokens.refreshToken,
        deviceId: regRes.data.session.deviceId,
      },
      '127.0.0.1'
    );

    if (!refreshRes.success || !refreshRes.data) {
      throw new Error(`Token refresh failed: ${JSON.stringify(refreshRes)}`);
    }

    if (!refreshRes.data.tokens.accessToken || !refreshRes.data.tokens.refreshToken) {
      throw new Error('Refreshed tokens missing from response');
    }

    // Previous refresh token must now be rotated & invalid
    const reusedRefreshRes = await authService.refreshToken(
      {
        refreshToken: regRes.data.tokens.refreshToken,
        deviceId: regRes.data.session.deviceId,
      },
      '127.0.0.1'
    );

    if (reusedRefreshRes.success) {
      throw new Error('Replayed/rotated refresh token was accepted');
    }

    // 6. Test Active Sessions & Logout
    const sessionsRes = await authService.getSessions(regRes.data.user.userId);
    if (!sessionsRes.success || !sessionsRes.data || sessionsRes.data.length === 0) {
      throw new Error('Active sessions list was empty');
    }

    // Logout
    const logoutRes = await authService.logout(regRes.data.user.userId, regRes.data.session.id);
    if (!logoutRes.success) {
      throw new Error('Session logout failed');
    }

    return {
      name: 'Auth Service End-to-End Suite (Register, Login, Token Rotation, Sessions, Logout)',
      passed: true,
    };
  } catch (err: any) {
    return { name: 'Auth Service End-to-End Suite', passed: false, error: err.message };
  }
}
