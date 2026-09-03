import { AuthGuard } from '../../apps/api/src/modules/auth/auth.guard.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { UserRole, DevicePlatform } from '../../packages/shared-types/src/index.ts';

export function testAuthGuard(): { name: string; passed: boolean; error?: string } {
  try {
    const store = AuthStore.getInstance();

    // 1. Missing header rejection
    const noHeader = AuthGuard.authenticate(undefined);
    if (noHeader.authenticated) {
      throw new Error('Unauthenticated request without header was allowed');
    }

    // 2. Malformed header rejection
    const malformed = AuthGuard.authenticate('Basic 12345');
    if (malformed.authenticated) {
      throw new Error('Non-Bearer header was allowed');
    }

    // 3. Valid Token with active session
    const sessionId = 'test-guard-session-uuid';
    const userId = 'a1111111-1111-4111-8111-111111111111'; // Amina
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

    store.createSession({
      id: sessionId,
      userId,
      deviceId: 'dev_test_guard',
      deviceName: 'Test Guard Device',
      platform: DevicePlatform.WEB,
      ipAddress: '127.0.0.1',
      refreshTokenHash: 'dummy_hash',
      isRevoked: false,
      isActive: true,
      lastActiveAt: now,
      createdAt: now,
      expiresAt,
    });

    const validToken = CryptoService.generateToken({
      sub: userId,
      sessionId,
      role: UserRole.USER,
      deviceId: 'dev_test_guard',
    });

    const authenticated = AuthGuard.authenticate(`Bearer ${validToken}`);
    if (!authenticated.authenticated || !authenticated.user) {
      throw new Error(`Valid token was rejected: ${JSON.stringify(authenticated.error)}`);
    }

    if (authenticated.user.userId !== userId || authenticated.user.sessionId !== sessionId) {
      throw new Error('Authenticated user context mismatch');
    }

    // 4. Session Revocation Enforcement
    store.revokeSession(sessionId);
    const revokedCheck = AuthGuard.authenticate(`Bearer ${validToken}`);
    if (revokedCheck.authenticated) {
      throw new Error('Revoked session token was falsely accepted by guard');
    }

    // 5. Role Authorization
    const canUserAccessUser = AuthGuard.authorizeRoles(UserRole.USER, [UserRole.USER, UserRole.ADMIN]);
    const canUserAccessAdmin = AuthGuard.authorizeRoles(UserRole.USER, [UserRole.ADMIN]);
    const canAdminAccessAdmin = AuthGuard.authorizeRoles(UserRole.ADMIN, [UserRole.ADMIN]);

    if (!canUserAccessUser || canUserAccessAdmin || !canAdminAccessAdmin) {
      throw new Error('RBAC role authorization failed');
    }

    return { name: 'Auth Guard & RBAC Authorization Suite (Bearer, Revocation, Roles)', passed: true };
  } catch (err: any) {
    return { name: 'Auth Guard & RBAC Authorization Suite', passed: false, error: err.message };
  }
}
