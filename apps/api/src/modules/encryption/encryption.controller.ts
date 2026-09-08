import { ApiErrorEnvelope, ApiResponseEnvelope, DeviceKeyBundle, DeviceKeyBundleSummary, OneTimePreKey, PublishDeviceKeyBundleDto } from '../../../../../packages/shared-types/src/index.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { EncryptionService } from './encryption.service.ts';

export class EncryptionController {
  constructor(private service = new EncryptionService()) {}
  async publish(authHeader: string | undefined, dto: PublishDeviceKeyBundleDto): Promise<ApiResponseEnvelope<DeviceKeyBundle> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.service.publishBundle(auth.user.userId, auth.user.sessionId, auth.user.deviceId, dto);
  }
  async getCurrent(authHeader: string | undefined): Promise<ApiResponseEnvelope<DeviceKeyBundle> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.service.getBundle(auth.user.userId, auth.user.deviceId);
  }
  async list(authHeader: string | undefined): Promise<ApiResponseEnvelope<DeviceKeyBundleSummary[]> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.service.listBundleSummaries(auth.user.userId);
  }
  async consumeOneTimePreKey(authHeader: string | undefined, preKeyId: string): Promise<ApiResponseEnvelope<OneTimePreKey> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.service.consumeOneTimePreKey(auth.user.userId, auth.user.deviceId, preKeyId, auth.user.sessionId);
  }
  async revokeOneTimePreKey(authHeader: string | undefined, preKeyId: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.service.revokeOneTimePreKey(auth.user.userId, auth.user.deviceId, preKeyId, auth.user.sessionId);
  }
  async revoke(authHeader: string | undefined, bundleId: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> {
    const auth = AuthGuard.authenticate(authHeader); if (!auth.authenticated || !auth.user) return auth.error!;
    return this.service.revokeBundle(auth.user.userId, bundleId);
  }
}