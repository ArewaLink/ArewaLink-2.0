import {
  DeviceSecurityRecord,
  DeviceTrustState,
  RecoveryRequest,
  RecoveryStartResult,
  SecurityEvent,
  SecurityEventType,
} from '../../../../../packages/shared-types/src/security.ts';
import { ApiErrorEnvelope, ApiResponseEnvelope } from '../../../../../packages/shared-types/src/index.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { InMemorySecurityRepository, SecurityRepository } from './security.repository.ts';
import { PostgresSecurityRepository } from './postgres-security.repository.ts';
import { AbuseControlService, ABUSE_POLICIES } from '../abuse/abuse.service.ts';

export interface RecoveryTokenDeliveryPort { deliver(request: RecoveryRequest, token: string): Promise<boolean>; }
export class NullRecoveryTokenDelivery implements RecoveryTokenDeliveryPort { async deliver(): Promise<boolean> { return true; } }

export class SecurityService {
  private static instance: SecurityService;
  private constructor(private store: AuthStore, private repository: SecurityRepository, private delivery: RecoveryTokenDeliveryPort) {}
  private abuse = new AbuseControlService();

  public static getInstance(store = AuthStore.getInstance()): SecurityService {
    if (!this.instance) {
      const repository = process.env.SECURITY_REPOSITORY === 'postgres' ? new PostgresSecurityRepository() : new InMemorySecurityRepository();
      this.instance = new SecurityService(store, repository, new NullRecoveryTokenDelivery());
    }
    return this.instance;
  }

  constructorForTesting(store: AuthStore, repository: SecurityRepository, delivery: RecoveryTokenDeliveryPort): SecurityService {
    return new SecurityService(store, repository, delivery);
  }

  public async registerDevice(userId: string, deviceId: string, deviceName: string, platform: string, sessionId: string): Promise<DeviceSecurityRecord> {
    const now = new Date().toISOString();
    const existing = await this.repository.getDevice(userId, deviceId);
    const record = await this.repository.upsertDevice({
      id: existing?.id || CryptoService.randomUUID(), userId, deviceId, deviceName, platform,
      trustState: existing?.trustState || 'pending', firstSeenAt: existing?.firstSeenAt || now, lastSeenAt: now,
      revokedAt: existing?.trustState === 'revoked' ? existing.revokedAt : undefined,
      lastSecurityEvent: 'DEVICE_REGISTERED', activeSessionCount: this.store.getActiveDeviceSessionCount(userId, deviceId),
    });
    await this.event(userId, 'DEVICE_REGISTERED', deviceId, sessionId, { platform });
    return record;
  }

  public async isDeviceUsable(userId: string, deviceId: string): Promise<boolean> {
    const device = await this.repository.getDevice(userId, deviceId);
    return !device || device.trustState !== 'revoked';
  }

  public async listDevices(userId: string): Promise<ApiResponseEnvelope<DeviceSecurityRecord[]>> { return this.success(await this.repository.listDevices(userId)); }

  public authorizationError(message: string): ApiErrorEnvelope { return this.error(403, 'FORBIDDEN', message); }

  public async setTrust(userId: string, deviceId: string, state: DeviceTrustState, sessionId: string): Promise<ApiResponseEnvelope<DeviceSecurityRecord> | ApiErrorEnvelope> {
    if (!['trusted', 'pending'].includes(state)) return this.error(400, 'INVALID_TRUST_STATE', 'Only trusted or pending transitions are allowed.');
    const updated = await this.repository.setDeviceTrust(userId, deviceId, state, state === 'trusted' ? 'DEVICE_TRUSTED' : 'SECURITY_POLICY_CHANGED', new Date().toISOString());
    if (!updated) return this.error(404, 'DEVICE_NOT_FOUND', 'Device security record not found.');
    await this.event(userId, updated.lastSecurityEvent!, deviceId, sessionId, { trustState: state });
    return this.success(updated);
  }

  public async revokeDevice(userId: string, deviceId: string, sessionId: string): Promise<ApiResponseEnvelope<{ revokedSessions: number }> | ApiErrorEnvelope> {
    const revokedAt = new Date().toISOString();
    const updated = await this.repository.setDeviceTrust(userId, deviceId, 'revoked', 'DEVICE_REVOKED', revokedAt);
    if (!updated) return this.error(404, 'DEVICE_NOT_FOUND', 'Device security record not found.');
    this.store.markDeviceRevoked(userId, deviceId);
    const revokedSessions = this.store.revokeAllDeviceSessions(userId, deviceId);
    this.store.revokeDeviceKeyBundles(userId, deviceId, revokedAt);
    await this.event(userId, 'DEVICE_REVOKED', deviceId, sessionId, { revokedSessions });
    return this.success({ revokedSessions });
  }

  public async revokeSession(userId: string, sessionIdToRevoke: string, actorSessionId: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> {
    const session = this.store.findSessionById(sessionIdToRevoke);
    if (!session || session.userId !== userId) return this.error(404, 'SESSION_NOT_FOUND', 'Session not found.');
    const revoked = this.store.revokeSession(sessionIdToRevoke);
    if (revoked) await this.event(userId, 'SESSION_REVOKED', session.deviceId, actorSessionId, { targetSessionId: sessionIdToRevoke });
    return this.success({ revoked });
  }

  public async startRecovery(identifier: string): Promise<ApiResponseEnvelope<RecoveryStartResult> | ApiErrorEnvelope> {
    const account = this.store.findAccountByIdentifier(identifier);
    if (!account) return this.error(404, 'ACCOUNT_NOT_FOUND', 'Account not found.');
    const limit = this.abuse.check(ABUSE_POLICIES.recoveryStart, { accountId: account.id });
    if (!limit.allowed) return this.error(429, 'RATE_LIMIT_EXCEEDED', 'Too many recovery requests. Please retry later.');
    const now = new Date();
    const request: RecoveryRequest = { id: CryptoService.randomUUID(), userId: account.id, state: 'verification_pending', createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 15 * 60 * 1000).toISOString() };
    const token = CryptoService.randomBytesHex(32);
    await this.repository.createRecovery(request, CryptoService.hashToken(token));
    await this.event(account.id, 'RECOVERY_STARTED', undefined, undefined, { requestId: request.id });
    const deliveryAccepted = await this.delivery.deliver(request, token);
    return this.success({ request, deliveryAccepted }, 201);
  }

  public async completeRecovery(requestId: string, token: string): Promise<ApiResponseEnvelope<RecoveryRequest> | ApiErrorEnvelope> {
    const limit = this.abuse.check(ABUSE_POLICIES.recoveryComplete, { resourceId: requestId });
    if (!limit.allowed) return this.error(429, 'RATE_LIMIT_EXCEEDED', 'Too many recovery attempts. Please retry later.');
    const completed = await this.repository.completeRecovery(requestId, CryptoService.hashToken(token), new Date().toISOString());
    if (!completed) return this.error(409, 'RECOVERY_INVALID', 'Recovery request is invalid, expired, revoked, or already completed.');
    this.store.revokeAllUserSessions(completed.userId);
    await this.event(completed.userId, 'RECOVERY_COMPLETED', undefined, undefined, { requestId: completed.id, sessionsRevoked: true });
    return this.success(completed);
  }

  public async revokeRecovery(userId: string, requestId: string): Promise<ApiResponseEnvelope<{ revoked: boolean }> | ApiErrorEnvelope> {
    const revoked = await this.repository.revokeRecovery(requestId, new Date().toISOString());
    if (!revoked) return this.error(404, 'RECOVERY_NOT_FOUND', 'Recovery request not found or no longer active.');
    await this.event(userId, 'RECOVERY_REVOKED', undefined, undefined, { requestId });
    return this.success({ revoked });
  }

  public async listEvents(userId: string) { return this.success(await this.repository.listEvents(userId)); }
  public async expireRecoveries() { return this.repository.expireRecoveries(new Date().toISOString()); }
  public async recordEvent(userId: string, type: SecurityEventType, deviceId?: string, sessionId?: string, metadata: Record<string, string | number | boolean | undefined> = {}) { return this.event(userId, type, deviceId, sessionId, metadata); }

  private async event(userId: string, type: SecurityEventType, deviceId?: string, sessionId?: string, metadata: Record<string, string | number | boolean | undefined> = {}) {
    const event: SecurityEvent = { id: CryptoService.randomUUID(), userId, deviceId, sessionId, type, occurredAt: new Date().toISOString(), metadata };
    return this.repository.addEvent(event);
  }
  private success<T>(data: T, statusCode = 200): ApiResponseEnvelope<T> { return { success: true, statusCode, data, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } }; }
  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope { return { success: false, statusCode, error: { code, message }, meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` } }; }
}