import { CallType, CallStatus, CallEndReason } from './enums.ts';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface CallParticipant {
  userId: string;
  role: 'caller' | 'callee';
  isMuted: boolean;
  isVideoOff: boolean;
  joinedAt?: string;
  leftAt?: string;
}

export interface CallSession {
  id: string;
  conversationId: string;
  callerId: string;
  recipientId: string;
  caller?: {
    id: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
  };
  recipient?: {
    id: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
  };
  type: CallType;
  status: CallStatus;
  startedAt?: string;
  answeredAt?: string;
  endedAt?: string;
  durationSeconds: number;
  endedReason?: CallEndReason;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CallIceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface CallRtcConfiguration {
  iceServers: CallIceServerConfig[];
  iceTransportPolicy?: 'all' | 'relay';
}

export interface InitiateCallDTO {
  conversationId?: string;
  recipientId: string;
  type: CallType;
}

export interface AnswerCallDTO {
  callId: string;
}

export interface DeclineCallDTO {
  callId: string;
  reason?: CallEndReason;
}

export interface EndCallDTO {
  callId: string;
  reason?: CallEndReason;
}

export interface SignalCallDTO {
  callId: string;
  targetUserId: string;
  signalType: 'offer' | 'answer' | 'ice-candidate';
  payload: JsonValue;
  correlationId?: string;
  idempotencyKey?: string;
}

export interface UpdateCallMediaDTO {
  callId: string;
  isMuted?: boolean;
  isVideoOff?: boolean;
}

export interface CallHistoryQueryDTO {
  limit?: number;
  offset?: number;
  type?: CallType;
  status?: CallStatus;
}

export interface CallHistoryItem {
  id: string;
  conversationId: string;
  direction: 'incoming' | 'outgoing';
  type: CallType;
  status: CallStatus;
  durationSeconds: number;
  peer: {
    id: string;
    handle: string;
    displayName: string;
    avatarUrl?: string;
  };
  startedAt?: string;
  answeredAt?: string;
  endedAt?: string;
  createdAt: string;
  endedReason?: CallEndReason;
}

export type VoiceRoomType = 'voice' | 'video';
export type VoiceRoomStatus = 'created' | 'active' | 'ended';
export type VoiceRoomParticipantRole = 'host' | 'moderator' | 'participant';
export type VoiceRoomParticipantState = 'active' | 'left' | 'removed';

export interface VoiceRoomParticipant {
  roomId: string;
  userId: string;
  role: VoiceRoomParticipantRole;
  state: VoiceRoomParticipantState;
  deviceIds: string[];
  sessionIds: string[];
  isMuted: boolean;
  isVideoOff: boolean;
  joinedAt: string;
  leftAt?: string;
}

export interface VoiceRoom {
  id: string;
  conversationId: string;
  ownerId: string;
  title?: string;
  type: VoiceRoomType;
  status: VoiceRoomStatus;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  participants: VoiceRoomParticipant[];
}

export interface CreateVoiceRoomDTO {
  conversationId: string;
  type: VoiceRoomType;
  title?: string;
}

export interface JoinVoiceRoomDTO {
  deviceId: string;
  sessionId?: string;
}

export interface VoiceRoomParticipantCommandDTO {
  roomId: string;
  targetUserId: string;
}

export interface VoiceRoomMediaDTO {
  roomId: string;
  isMuted?: boolean;
  isVideoOff?: boolean;
}
