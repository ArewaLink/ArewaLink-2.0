import { CallType, CallStatus, CallEndReason } from './enums.ts';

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
  payload: any;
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
