import { ApiErrorEnvelope, ApiResponseEnvelope } from '../../../../../packages/shared-types/src/index.ts';
import { DeviceSecurityRecord, DeviceTrustState, RecoveryRequest, RecoveryStartResult, SecurityEvent } from '../../../../../packages/shared-types/src/security.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { SecurityService } from './security.service.ts';

export class SecurityController {
  constructor(private service = SecurityService.getInstance()) {}
  async listDevices(authHeader?: string): Promise<ApiResponseEnvelope<DeviceSecurityRecord[]> | ApiErrorEnvelope> { const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!; return this.service.listDevices(auth.user.userId); }
  async trustDevice(authHeader: string | undefined, deviceId: string, state: DeviceTrustState): Promise<ApiResponseEnvelope<DeviceSecurityRecord> | ApiErrorEnvelope> { const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!; if (auth.user.deviceId !== deviceId) return this.service.authorizationError('Only the authenticated device can change its trust state.'); return this.service.setTrust(auth.user.userId, deviceId, state, auth.user.sessionId); }
  async revokeDevice(authHeader: string | undefined, deviceId: string): Promise<ApiResponseEnvelope<{ revokedSessions: number }> | ApiErrorEnvelope> { const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!; return this.service.revokeDevice(auth.user.userId, deviceId, auth.user.sessionId); }
  async revokeSession(authHeader: string | undefined, sessionId: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> { const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!; return this.service.revokeSession(auth.user.userId, sessionId, auth.user.sessionId); }
  async startRecovery(identifier: string): Promise<ApiResponseEnvelope<RecoveryStartResult> | ApiErrorEnvelope> { return this.service.startRecovery(identifier); }
  async completeRecovery(requestId: string, token: string): Promise<ApiResponseEnvelope<RecoveryRequest> | ApiErrorEnvelope> { return this.service.completeRecovery(requestId, token); }
  async revokeRecovery(authHeader: string | undefined, requestId: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> { const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!; return this.service.revokeRecovery(auth.user.userId, requestId); }
  async listEvents(authHeader?: string): Promise<ApiResponseEnvelope<SecurityEvent[]> | ApiErrorEnvelope> { const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!; return this.service.listEvents(auth.user.userId); }
}