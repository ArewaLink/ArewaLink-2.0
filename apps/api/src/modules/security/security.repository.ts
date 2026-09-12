import { DeviceSecurityRecord, DeviceTrustState, RecoveryRequest, RecoveryState, SecurityEvent, SecurityEventType } from '../../../../../packages/shared-types/src/security.ts';

export interface SecurityRepository {
  upsertDevice(record: DeviceSecurityRecord): Promise<DeviceSecurityRecord>;
  getDevice(userId: string, deviceId: string): Promise<DeviceSecurityRecord | undefined>;
  listDevices(userId: string): Promise<DeviceSecurityRecord[]>;
  setDeviceTrust(userId: string, deviceId: string, state: DeviceTrustState, event: SecurityEventType, at: string): Promise<DeviceSecurityRecord | undefined>;
  addEvent(event: SecurityEvent): Promise<SecurityEvent>;
  listEvents(userId: string): Promise<SecurityEvent[]>;
  createRecovery(request: RecoveryRequest, tokenHash: string): Promise<RecoveryRequest>;
  completeRecovery(requestId: string, tokenHash: string, at: string): Promise<RecoveryRequest | undefined>;
  revokeRecovery(requestId: string, at: string): Promise<boolean>;
  expireRecoveries(now: string): Promise<number>;
}

export interface StoredRecoveryRequest extends RecoveryRequest {
  tokenHash: string;
}

export class InMemorySecurityRepository implements SecurityRepository {
  private devices = new Map<string, DeviceSecurityRecord>();
  private events = new Map<string, SecurityEvent>();
  private recoveries = new Map<string, StoredRecoveryRequest>();

  async upsertDevice(record: DeviceSecurityRecord): Promise<DeviceSecurityRecord> {
    const existing = this.devices.get(`${record.userId}:${record.deviceId}`);
    const merged = { ...existing, ...record, firstSeenAt: existing?.firstSeenAt || record.firstSeenAt };
    this.devices.set(`${record.userId}:${record.deviceId}`, merged);
    return structuredClone(merged);
  }

  async getDevice(userId: string, deviceId: string) { const record = this.devices.get(`${userId}:${deviceId}`); return record ? structuredClone(record) : undefined; }
  async listDevices(userId: string) { return [...this.devices.values()].filter(record => record.userId === userId).map(record => structuredClone(record)); }

  async setDeviceTrust(userId: string, deviceId: string, state: DeviceTrustState, event: SecurityEventType, at: string) {
    const record = this.devices.get(`${userId}:${deviceId}`);
    if (!record) return undefined;
    record.trustState = state;
    record.lastSecurityEvent = event;
    record.lastSeenAt = at;
    if (state === 'revoked') record.revokedAt = at;
    this.devices.set(`${userId}:${deviceId}`, record);
    return structuredClone(record);
  }

  async addEvent(event: SecurityEvent) { this.events.set(event.id, structuredClone(event)); return structuredClone(event); }
  async listEvents(userId: string) { return [...this.events.values()].filter(event => event.userId === userId).map(event => structuredClone(event)); }

  async createRecovery(request: RecoveryRequest, tokenHash: string) {
    for (const existing of this.recoveries.values()) {
      if (existing.userId === request.userId && ['requested', 'verification_pending'].includes(existing.state)) { existing.state = 'revoked'; existing.revokedAt = request.createdAt; }
    }
    this.recoveries.set(request.id, { ...structuredClone(request), tokenHash });
    return structuredClone(request);
  }

  async completeRecovery(requestId: string, tokenHash: string, at: string) {
    const request = this.recoveries.get(requestId);
    if (!request || request.tokenHash !== tokenHash || !['requested', 'verification_pending'].includes(request.state) || request.expiresAt <= at) return undefined;
    request.state = 'completed'; request.completedAt = at; this.recoveries.set(requestId, request);
    return structuredClone(request);
  }

  async revokeRecovery(requestId: string, at: string) {
    const request = this.recoveries.get(requestId);
    if (!request || ['completed', 'expired', 'revoked'].includes(request.state)) return false;
    request.state = 'revoked'; request.revokedAt = at; this.recoveries.set(requestId, request); return true;
  }

  async expireRecoveries(now: string) {
    let count = 0;
    for (const request of this.recoveries.values()) if (['requested', 'verification_pending'].includes(request.state) && request.expiresAt <= now) { request.state = 'expired'; count++; }
    return count;
  }
}