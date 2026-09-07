import { PresenceStatus } from './enums.ts';

export interface PresenceState {
  userId: string;
  status: PresenceStatus;
  lastSeenAt: string | null;
  authoritativeAt: string;
}

export interface PresenceHeartbeatPayload {
  sessionId: string;
  deviceId: string;
}

export interface PresenceHeartbeatResult {
  accepted: boolean;
  serverTime: string;
  nextHeartbeatAfterMs: number;
  staleAfterMs: number;
  reason?: 'rate_limited' | 'session_invalid' | 'not_connected';
}

export interface PresenceSubscriptionPayload {
  userId: string;
}

export interface PresenceSubscriptionResult {
  success: boolean;
  statusCode?: number;
  error?: string;
  presence?: PresenceState;
}

export interface PresenceActivityRecord {
  socketId: string;
  userId: string;
  sessionId: string;
  deviceId: string;
  lastActivityAt: string;
  expiresAt: string;
}
