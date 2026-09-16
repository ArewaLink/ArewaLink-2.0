import {
  JsonValue,
  VoiceRoom,
  VoiceRoomParticipant,
} from './call.ts';
import { CallEndReason, CallType } from './enums.ts';
import {
  RealtimeCallAcceptedEvent,
  RealtimeCallBusyEvent,
  RealtimeCallConnectedEvent,
  RealtimeCallConnectingEvent,
  RealtimeCallEndedEvent,
  RealtimeCallIncomingEvent,
  RealtimeCallRingingEvent,
  RealtimeCallSignalEvent,
  RealtimeCallTimeoutEvent,
} from './realtime.ts';

export const REALTIME_PROTOCOL_VERSION = 1 as const;

export type JsonSerializable<T> =
  T extends string | number | boolean | null ? T :
  T extends readonly (infer TItem)[] ? JsonSerializable<TItem>[] :
  T extends object ? { [TKey in keyof T]: JsonSerializable<Exclude<T[TKey], undefined>> | Extract<T[TKey], undefined> } :
  never;

export type RealtimeUserId = string;
export type RealtimeSessionId = string;
export type RealtimeDeviceId = string;
export type RealtimeConnectionId = string;
export type RealtimeEventId = string;
export type RealtimeCorrelationId = string;
export type RealtimeIdempotencyKey = string;
export type RealtimeSequence = number;

export type RealtimeStreamId =
  | `user:${RealtimeUserId}`
  | `conversation:${string}`
  | `voice-room:${string}`
  | `call:${string}`;

export interface RealtimeCursor {
  streamId: RealtimeStreamId;
  sequence: RealtimeSequence;
}

export interface RealtimeEventEnvelope<TEventType extends string, TPayload> {
  version: typeof REALTIME_PROTOCOL_VERSION;
  eventId: RealtimeEventId;
  eventType: TEventType;
  occurredAt: string;
  streamId: RealtimeStreamId;
  sequence: RealtimeSequence;
  correlationId?: RealtimeCorrelationId;
  connectionId: RealtimeConnectionId;
  sessionId: RealtimeSessionId;
  deviceId: RealtimeDeviceId;
  roomId?: string;
  payload: JsonSerializable<TPayload>;
}

export interface ConnectionAckPayload {
  connectionId: RealtimeConnectionId;
  sessionId: RealtimeSessionId;
  deviceId: RealtimeDeviceId;
  serverTime: string;
  heartbeatIntervalMs: number;
}

export interface ConnectionErrorPayload {
  code: RealtimeErrorCode;
  message: string;
  retryable: boolean;
}

export interface ConnectionReauthenticatePayload {
  reason: 'token_expired' | 'session_expiring';
}

export interface HeartbeatAckPayload {
  serverTime: string;
  nextHeartbeatAfterMs: number;
}

export interface RoomJoinCommandPayload {
  roomId: string;
}

export interface RoomLeaveCommandPayload {
  roomId: string;
}

export interface RoomSubscribeCommandPayload {
  roomType: 'conversation' | 'voice-room';
  roomId: string;
}

export interface CallSignalCommandPayload {
  callId: string;
  targetUserId: RealtimeUserId;
  signalType: 'offer' | 'answer' | 'ice-candidate';
  payload: JsonValue;
}

export interface RecoveryResumeCommandPayload {
  clientGeneration: number;
  previousConnectionId?: RealtimeConnectionId;
  lastAcceptedEventId?: RealtimeEventId;
  cursors: RealtimeCursor[];
  reason: 'transport_disconnect' | 'app_resume' | 'session_reauthentication';
}

export type RecoveryAvailability = 'available' | 'unavailable';

export interface RecoveryStateAvailability {
  availability: RecoveryAvailability;
  reason?: 'not_authoritative' | 'not_supported';
}

export interface RealtimeRecoverySnapshot {
  snapshotVersion: RealtimeSequence;
  correlationId: RealtimeCorrelationId;
  clientGeneration: number;
  serverConnectionId: RealtimeConnectionId;
  sessionId: RealtimeSessionId;
  deviceId: RealtimeDeviceId;
  connectionState: 'connected';
  rooms: RecoveryStateAvailability & { roomIds: string[] };
  presence: RecoveryStateAvailability;
  callState: RecoveryStateAvailability;
  transientEventsRestored: false;
}

export interface ReauthenticateCommandPayload {
  accessToken: string;
}

export interface RealtimeCommandBase<TCommandType extends string, TPayload> {
  version: typeof REALTIME_PROTOCOL_VERSION;
  commandType: TCommandType;
  correlationId: RealtimeCorrelationId;
  idempotencyKey?: RealtimeIdempotencyKey;
  payload: JsonSerializable<TPayload>;
}

export type HeartbeatCommand = RealtimeCommandBase<'heartbeat', Record<string, never>>;
export type RoomJoinCommand = RealtimeCommandBase<'room:join', RoomJoinCommandPayload>;
export type RoomLeaveCommand = RealtimeCommandBase<'room:leave', RoomLeaveCommandPayload>;
export type RoomSubscribeCommand = RealtimeCommandBase<'room:subscribe', RoomSubscribeCommandPayload>;
export type CallSignalCommand = RealtimeCommandBase<'call:signal', CallSignalCommandPayload>;
export type RecoveryResumeCommand = RealtimeCommandBase<'recovery:resume', RecoveryResumeCommandPayload>;
export type ReauthenticateCommand = RealtimeCommandBase<'connection:reauthenticate', ReauthenticateCommandPayload>;

export type RealtimeCommand =
  | HeartbeatCommand
  | RoomJoinCommand
  | RoomLeaveCommand
  | RoomSubscribeCommand
  | CallSignalCommand
  | RecoveryResumeCommand
  | ReauthenticateCommand;

export type RealtimeEventType =
  | 'connection:ack'
  | 'connection:error'
  | 'connection:reauthenticate'
  | 'heartbeat:ack'
  | 'room:joined'
  | 'room:left'
  | 'room:state'
  | 'room:participant-updated'
  | 'room:terminated'
  | 'recovery:snapshot'
  | 'call:incoming'
  | 'call:ringing'
  | 'call:accepted'
  | 'call:connecting'
  | 'call:connected'
  | 'call:ended'
  | 'call:busy'
  | 'call:timeout'
  | 'call:signal';

export interface RoomJoinedPayload {
  roomId: string;
}

export interface RoomLeftPayload {
  roomId: string;
}

export interface RoomStatePayload {
  room: VoiceRoom;
}

export interface RoomParticipantUpdatedPayload {
  roomId: string;
  participant: VoiceRoomParticipant;
}

export interface RoomTerminatedPayload {
  roomId: string;
  endedAt: string;
}

export interface RealtimeEventPayloadMap {
  'connection:ack': ConnectionAckPayload;
  'connection:error': ConnectionErrorPayload;
  'connection:reauthenticate': ConnectionReauthenticatePayload;
  'heartbeat:ack': HeartbeatAckPayload;
  'room:joined': RoomJoinedPayload;
  'room:left': RoomLeftPayload;
  'room:state': RoomStatePayload;
  'room:participant-updated': RoomParticipantUpdatedPayload;
  'room:terminated': RoomTerminatedPayload;
  'recovery:snapshot': RealtimeRecoverySnapshot;
  'call:incoming': RealtimeCallIncomingEvent;
  'call:ringing': RealtimeCallRingingEvent;
  'call:accepted': RealtimeCallAcceptedEvent;
  'call:connecting': RealtimeCallConnectingEvent;
  'call:connected': RealtimeCallConnectedEvent;
  'call:ended': RealtimeCallEndedEvent;
  'call:busy': RealtimeCallBusyEvent;
  'call:timeout': RealtimeCallTimeoutEvent;
  'call:signal': RealtimeCallSignalEvent;
}

export type RealtimeEventEnvelopeUnion = {
  [TEventType in RealtimeEventType]: RealtimeEventEnvelope<
    TEventType,
    RealtimeEventPayloadMap[TEventType]
  >;
}[RealtimeEventType];

export type RealtimeErrorCode =
  | 'AUTHENTICATION_FAILED'
  | 'SESSION_REVOKED'
  | 'DEVICE_REVOKED'
  | 'INVALID_FRAME'
  | 'INVALID_COMMAND'
  | 'INVALID_PAYLOAD'
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'CURSOR_EXPIRED'
  | 'SEQUENCE_GAP'
  | 'SERVER_UNAVAILABLE';

export interface RealtimeAckSuccess {
  version: typeof REALTIME_PROTOCOL_VERSION;
  correlationId: RealtimeCorrelationId;
  success: true;
}

export interface RealtimeAckFailure {
  version: typeof REALTIME_PROTOCOL_VERSION;
  correlationId: RealtimeCorrelationId;
  success: false;
  error: {
    code: RealtimeErrorCode;
    message: string;
    retryable: boolean;
  };
}

export type RealtimeAcknowledgement = RealtimeAckSuccess | RealtimeAckFailure;

export interface RecoveryResumeResult {
  kind: 'replayed';
  cursor: RealtimeCursor;
  events: RealtimeEventEnvelopeUnion[];
}

export interface RecoveryExpiredResult {
  kind: 'cursor_expired';
  cursor: RealtimeCursor;
  reconciliationRequired: true;
}

export interface RecoveryGapResult {
  kind: 'sequence_gap';
  cursor: RealtimeCursor;
  reconciliationRequired: true;
}

export type RecoveryResult = RecoveryResumeResult | RecoveryExpiredResult | RecoveryGapResult;

export type TransportJsonValue = JsonValue;

export type RealtimeCallSignalContract = Pick<
  CallSignalCommandPayload,
  'callId' | 'targetUserId' | 'signalType' | 'payload'
> & {
  correlationId?: RealtimeCorrelationId;
  idempotencyKey?: RealtimeIdempotencyKey;
};

export type RealtimeCallEndReason = CallEndReason;
export type RealtimeCallType = CallType;