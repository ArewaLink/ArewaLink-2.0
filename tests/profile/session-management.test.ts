import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { DevicePlatform } from '../../packages/shared-types/src/index.ts';

export async function testSessionManagementFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const service = new AuthService(store);

    // Login user on Device 1 (Web)
    const loginRes1 = await service.login({
      identifier: '+2348012345678',
      password: 'ArewaPass2026!',
      deviceId: 'dev_web_mac',
      deviceName: 'Chrome on macOS',
      platform: DevicePlatform.WEB,
    });

    if (!loginRes1.success || !('data' in loginRes1)) {
      return { name: 'Session Management Foundation', passed: false, error: 'Login on device 1 failed' };
    }

    const userId = loginRes1.data.user.userId;
    const session1Id = loginRes1.data.session.id;

    // Login user on Device 2 (Android)
    const loginRes2 = await service.login({
      identifier: '+2348012345678',
      password: 'ArewaPass2026!',
      deviceId: 'dev_pixel_android',
      deviceName: 'Pixel 8 Pro',
      platform: DevicePlatform.ANDROID,
    });

    if (!loginRes2.success || !('data' in loginRes2)) {
      return { name: 'Session Management Foundation', passed: false, error: 'Login on device 2 failed' };
    }

    const session2Id = loginRes2.data.session.id;

    // Login user on Device 3 (Desktop)
    const loginRes3 = await service.login({
      identifier: '+2348012345678',
      password: 'ArewaPass2026!',
      deviceId: 'dev_desktop_workstation',
      deviceName: 'Arewa Desktop Client',
      platform: DevicePlatform.DESKTOP,
    });

    if (!loginRes3.success || !('data' in loginRes3)) {
      return { name: 'Session Management Foundation', passed: false, error: 'Login on device 3 failed' };
    }

    const session3Id = loginRes3.data.session.id;

    // 1. Check Active Sessions Count (Should be at least 3)
    const sessionsRes = await service.getSessions(userId);
    if (!sessionsRes.success || !('data' in sessionsRes) || sessionsRes.data.length < 3) {
      return { name: 'Session Management Foundation', passed: false, error: 'Expected at least 3 active sessions' };
    }

    // 2. Revoke a single session (Session 2)
    const revokeRes = await service.revokeSession(userId, session2Id);
    if (!revokeRes.success) {
      return { name: 'Session Management Foundation', passed: false, error: 'Failed to revoke single session' };
    }

    // Check sessions count (Should decrease by 1)
    const sessionsResAfter1 = await service.getSessions(userId);
    if (sessionsResAfter1.data.some(s => s.id === session2Id)) {
      return { name: 'Session Management Foundation', passed: false, error: 'Revoked session 2 still present in active sessions' };
    }

    // 3. Revoke all other sessions keeping Session 3
    const revokeOthersRes = await service.revokeOtherSessions(userId, session3Id);
    if (!revokeOthersRes.success || !('data' in revokeOthersRes) || revokeOthersRes.data.revokedCount < 1) {
      return { name: 'Session Management Foundation', passed: false, error: 'Revoke other sessions did not revoke sessions' };
    }

    // Active sessions should now only contain Session 3
    const finalSessionsRes = await service.getSessions(userId);
    if (finalSessionsRes.data.length !== 1 || finalSessionsRes.data[0].id !== session3Id) {
      return { name: 'Session Management Foundation', passed: false, error: 'Only session 3 should remain active' };
    }

    return { name: 'Session Management Foundation', passed: true };
  } catch (err: any) {
    return { name: 'Session Management Foundation', passed: false, error: err.message };
  }
}
