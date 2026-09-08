export type DeviceTrustState = 'pending' | 'trusted' | 'revoked';
export type RecoveryState = 'requested' | 'verification_pending' | 'completed' | 'expired' | 'revoked';
export type SecurityEventType =
  | 'DEVICE_REGISTERED'
  | 'DEVICE_TRUSTED'
  | 'DEVICE_REVOKED'
  | 'SESSION_CREATED'
  | 'SESSION_REVOKED'
  | 'SESSION_EXPIRED'
  | 'RECOVERY_STARTED'
  | 'RECOVERY_COMPLETED'
  | 'RECOVERY_REVOKED'
  | 'SECURITY_POLICY_CHANGED';

export interface DeviceSecurityRecord {
  id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  trustState: DeviceTrustState;
  firstSeenAt: string;
  lastSeenAt: string;
  revokedAt?: string;
  lastSecurityEvent?: SecurityEventType;
  activeSessionCount: number;
}

export interface SecurityEvent {
  id: string;
  userId: string;
  deviceId?: string;
  sessionId?: string;
  type: SecurityEventType;
  occurredAt: string;
  metadata: Record<string, string | number | boolean | undefined>;
}

export interface RecoveryRequest {
  id: string;
  userId: string;
  state: RecoveryState;
  createdAt: string;
  expiresAt: string;
  completedAt?: string;
  revokedAt?: string;
}

export interface RecoveryStartResult {
  request: RecoveryRequest;
  deliveryAccepted: boolean;
}