import {
  ApiErrorEnvelope,
  ApiResponseEnvelope,
  DeviceKeyBundle,
  DeviceKeyBundleSummary,
  DeviceKeyAlgorithm,
  PublishDeviceKeyBundleDto,
  OneTimePreKey,
} from '../../../../../packages/shared-types/src/index.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { CryptoService } from '../auth/crypto.service.ts';

const MAX_ONE_TIME_PRE_KEYS = 100;
const PUBLIC_KEY_FIELDS = new Set(['id', 'algorithm', 'publicKey', 'fingerprint', 'signature', 'expiresAt']);

export class EncryptionService {
  constructor(private store: AuthStore = AuthStore.getInstance()) {}

  public publishBundle(userId: string, sessionId: string, deviceId: string, dto: PublishDeviceKeyBundleDto): ApiResponseEnvelope<DeviceKeyBundle> | ApiErrorEnvelope {
    const session = this.store.findSessionById(sessionId);
    if (!session || session.userId !== userId || session.deviceId !== deviceId || session.isRevoked) return this.error(403, 'DEVICE_SESSION_MISMATCH', 'The authenticated device session does not match the key bundle.');
    const validation = this.validateBundle(dto);
    if (validation) return this.error(400, 'INVALID_DEVICE_KEY_BUNDLE', validation);
    const previous = this.store.getActiveDeviceKeyBundle(userId, deviceId);
    if (previous) this.store.revokeDeviceKeyBundle(previous.id, new Date().toISOString());
    const now = new Date().toISOString();
    const bundle: DeviceKeyBundle = {
      id: CryptoService.randomUUID(), userId, deviceId, sessionId,
      identityKey: structuredClone(dto.identityKey), signedPreKey: structuredClone(dto.signedPreKey),
      oneTimePreKeys: dto.oneTimePreKeys.map(key => ({ ...structuredClone(key), status: 'active' as const })),
      version: (previous?.version || 0) + 1, status: 'active', createdAt: now, updatedAt: now,
    };
    return this.success(this.store.saveDeviceKeyBundle(bundle), 201);
  }

  public getBundle(userId: string, deviceId: string): ApiResponseEnvelope<DeviceKeyBundle> | ApiErrorEnvelope {
    const bundle = this.store.getActiveDeviceKeyBundle(userId, deviceId);
    return bundle ? this.success(bundle) : this.error(404, 'DEVICE_KEY_BUNDLE_NOT_FOUND', 'No active key bundle exists for this device.');
  }

  public listBundleSummaries(userId: string): ApiResponseEnvelope<DeviceKeyBundleSummary[]> {
    return this.success(this.store.listDeviceKeyBundleSummaries(userId));
  }

  public consumeOneTimePreKey(userId: string, deviceId: string, preKeyId: string, sessionId: string): ApiResponseEnvelope<OneTimePreKey> | ApiErrorEnvelope {
    const session = this.store.findSessionById(sessionId);
    if (!session || session.isRevoked || new Date(session.expiresAt) <= new Date()) return this.error(401, 'SESSION_INVALID', 'The authenticated session is invalid or expired.');
    if (session.userId !== userId || session.deviceId !== deviceId) return this.error(403, 'DEVICE_SESSION_MISMATCH', 'The authenticated device session does not match the requested key.');
    const bundle = this.store.getDeviceKeyBundleForDevice(userId, deviceId);
    if (!bundle || bundle.status !== 'active') return this.error(404, 'DEVICE_KEY_BUNDLE_NOT_FOUND', 'No active key bundle exists for this device.');
    const consumed = this.store.consumeOneTimePreKey(userId, deviceId, bundle.id, preKeyId, new Date().toISOString());
    return consumed ? this.success(consumed) : this.error(409, 'ONE_TIME_PRE_KEY_UNAVAILABLE', 'The one-time pre-key is unknown, consumed, or revoked.');
  }

  public revokeOneTimePreKey(userId: string, deviceId: string, preKeyId: string, sessionId: string): ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope {
    const session = this.store.findSessionById(sessionId);
    if (!session || session.isRevoked || new Date(session.expiresAt) <= new Date()) return this.error(401, 'SESSION_INVALID', 'The authenticated session is invalid or expired.');
    if (session.userId !== userId || session.deviceId !== deviceId) return this.error(403, 'DEVICE_SESSION_MISMATCH', 'The authenticated device session does not match the requested key.');
    const bundle = this.store.getDeviceKeyBundleForDevice(userId, deviceId);
    if (!bundle) return this.error(404, 'DEVICE_KEY_BUNDLE_NOT_FOUND', 'No active key bundle exists for this device.');
    return this.store.revokeOneTimePreKey(bundle.id, preKeyId, new Date().toISOString())
      ? this.success({ revoked: true })
      : this.error(409, 'ONE_TIME_PRE_KEY_UNAVAILABLE', 'The one-time pre-key is unknown, consumed, or revoked.');
  }

  public revokeBundle(userId: string, bundleId: string): ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope {
    const bundle = this.store.getDeviceKeyBundle(bundleId);
    if (!bundle || bundle.userId !== userId) return this.error(404, 'DEVICE_KEY_BUNDLE_NOT_FOUND', 'Device key bundle not found.');
    if (bundle.status === 'revoked') return this.success({ revoked: false });
    this.store.revokeDeviceKeyBundle(bundleId, new Date().toISOString());
    return this.success({ revoked: true });
  }

  private validateBundle(dto: PublishDeviceKeyBundleDto): string | undefined {
    if (!dto || !dto.identityKey || !dto.signedPreKey || !Array.isArray(dto.oneTimePreKeys)) return 'Identity, signed pre-key, and one-time pre-key list are required.';
    if (dto.oneTimePreKeys.length > MAX_ONE_TIME_PRE_KEYS) return `A bundle may contain at most ${MAX_ONE_TIME_PRE_KEYS} one-time pre-keys.`;
    if (!this.validPublicKey(dto.identityKey, false) || !this.validPublicKey(dto.signedPreKey, true)) return 'Key material must contain valid public keys and fingerprints.';
    if (dto.oneTimePreKeys.some(key => !this.validPublicKey(key, false))) return 'Each one-time pre-key must contain valid public material.';
    return undefined;
  }

  private validPublicKey(key: any, signed: boolean): boolean {
    if (!key || Object.keys(key).some(field => !PUBLIC_KEY_FIELDS.has(field))) return false;
    if (!key.id || !key.publicKey || !key.fingerprint || !this.isAlgorithm(key.algorithm)) return false;
    return !signed || Boolean(key.signature);
  }

  private isAlgorithm(value: unknown): value is DeviceKeyAlgorithm { return value === 'x25519' || value === 'ed25519'; }

  private success<T>(data: T, statusCode = 200): ApiResponseEnvelope<T> {
    return { success: true, statusCode, data, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } };
  }

  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope {
    return { success: false, statusCode, error: { code, message }, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } };
  }
}