export type LiveLocationState = 'active' | 'ended' | 'expired';

export interface LiveLocationUpdate {
  latitude: number;
  longitude: number;
  accuracy?: number;
  recordedAt: string;
}

export interface LiveLocationSession {
  id: string;
  conversationId: string;
  ownerId: string;
  state: LiveLocationState;
  startedAt: string;
  expiresAt: string;
  endedAt?: string;
  createdAt: string;
  updatedAt: string;
  latestLocation?: LiveLocationUpdate;
}

export interface StartLiveLocationDTO {
  conversationId: string;
  durationMinutes?: number;
  initialLocation: Omit<LiveLocationUpdate, 'recordedAt'>;
}

export interface UpdateLiveLocationDTO {
  sessionId: string;
  location: Omit<LiveLocationUpdate, 'recordedAt'>;
}