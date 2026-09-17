import type {
  ConnectionAckPayload,
  ConnectionErrorPayload,
  HeartbeatAckPayload,
  RealtimeAcknowledgement,
  RealtimeCallSignalContract,
  RealtimeCommand,
  RealtimeCursor,
  RealtimeErrorCode,
  RealtimeEventEnvelopeUnion,
  RealtimeEventPayloadMap,
  RealtimeEventType,
  RealtimeStreamId,
  RecoveryResult,
  RoomParticipantUpdatedPayload,
  RoomStatePayload,
} from '../../packages/shared-types/src/realtime-transport.ts';
import { REALTIME_PROTOCOL_VERSION as PROTOCOL_VERSION } from '../../packages/shared-types/src/realtime-transport.ts';
import type { VoiceRoom, VoiceRoomParticipant } from '../../packages/shared-types/src/call.ts';
import { CallEndReason, CallType } from '../../packages/shared-types/src/enums.ts';

const now = '2026-09-15T12:00:00.000Z';
const connectionContext = {
  connectionId: 'conn_123',
  sessionId: 'session_123',
  deviceId: 'device_123',
};

const roomParticipant: VoiceRoomParticipant = {
  roomId: 'room_123',
  userId: 'user_123',
  role: 'host',
  state: 'active',
  deviceIds: ['device_123'],
  sessionIds: ['session_123'],
  isMuted: false,
  isVideoOff: true,
  joinedAt: now,
};

const room: VoiceRoom = {
  id: 'room_123',
  conversationId: 'conversation_123',
  ownerId: 'user_123',
  title: 'C2.3 room',
  type: 'voice',
  status: 'active',
  createdAt: now,
  startedAt: now,
  participants: [roomParticipant],
};

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createEnvelope<TEventType extends RealtimeEventType>(
  eventType: TEventType,
  streamId: RealtimeStreamId,
  sequence: number,
  payload: RealtimeEventPayloadMap[TEventType],
  options: { correlationId?: string; roomId?: string } = {},
): RealtimeEventEnvelopeUnion {
  return {
    version: PROTOCOL_VERSION,
    eventId: `evt_${eventType.replace(':', '_')}_${sequence}`,
    eventType,
    occurredAt: now,
    streamId,
    sequence,
    ...connectionContext,
    ...options,
    payload,
  } as RealtimeEventEnvelopeUnion;
}

const streamIds: RealtimeStreamId[] = [
  'user:user_123',
  'conversation:conversation_123',
  'voice-room:room_123',
  'call:call_123',
];

const cursors: RealtimeCursor[] = streamIds.map((streamId, index) => ({
  streamId,
  sequence: index + 1,
}));

const connectionAck: ConnectionAckPayload = {
  connectionId: connectionContext.connectionId,
  sessionId: connectionContext.sessionId,
  deviceId: connectionContext.deviceId,
  serverTime: now,
  heartbeatIntervalMs: 30000,
};

const connectionError: ConnectionErrorPayload = {
  code: 'AUTHENTICATION_FAILED',
  message: 'Authentication failed.',
  retryable: false,
};

const heartbeatAck: HeartbeatAckPayload = {
  serverTime: now,
  nextHeartbeatAfterMs: 30000,
};

const commands: RealtimeCommand[] = [
  {
    version: PROTOCOL_VERSION,
    commandType: 'heartbeat',
    correlationId: 'corr_heartbeat',
    payload: {},
  },
  {
    version: PROTOCOL_VERSION,
    commandType: 'room:join',
    correlationId: 'corr_join',
    idempotencyKey: 'idem_join',
    payload: { roomId: 'room_123' },
  },
  {
    version: PROTOCOL_VERSION,
    commandType: 'room:leave',
    correlationId: 'corr_leave',
    idempotencyKey: 'idem_leave',
    payload: { roomId: 'room_123' },
  },
  {
    version: PROTOCOL_VERSION,
    commandType: 'room:subscribe',
    correlationId: 'corr_subscribe',
    payload: { roomType: 'voice-room', roomId: 'room_123' },
  },
  {
    version: PROTOCOL_VERSION,
    commandType: 'call:signal',
    correlationId: 'corr_signal',
    idempotencyKey: 'idem_signal',
    payload: {
      callId: 'call_123',
      targetUserId: 'user_456',
      signalType: 'offer',
      payload: { description: { type: 'opaque', value: 'not interpreted by C2.3' } },
    },
  },
  {
    version: PROTOCOL_VERSION,
    commandType: 'recovery:resume',
    correlationId: 'corr_recovery',
    payload: {
      clientGeneration: 1,
      cursors,
      reason: 'app_resume',
    },
  },
  {
    version: PROTOCOL_VERSION,
    commandType: 'connection:reauthenticate',
    correlationId: 'corr_reauth',
    payload: { accessToken: 'short-lived-test-token' },
  },
];

const signalContracts: RealtimeCallSignalContract[] = [
  { callId: 'call_123', targetUserId: 'user_456', signalType: 'offer', payload: { sdp: 'opaque-offer' } },
  { callId: 'call_123', targetUserId: 'user_456', signalType: 'answer', payload: { sdp: 'opaque-answer' } },
  { callId: 'call_123', targetUserId: 'user_456', signalType: 'ice-candidate', payload: { candidate: 'opaque-candidate', index: 0 } },
];

const roomStatePayload: RoomStatePayload = { room };
const participantUpdatePayload: RoomParticipantUpdatedPayload = {
  roomId: room.id,
  participant: roomParticipant,
};

const eventEnvelopes: RealtimeEventEnvelopeUnion[] = [
  createEnvelope('connection:ack', 'user:user_123', 1, connectionAck),
  createEnvelope('connection:error', 'user:user_123', 2, connectionError),
  createEnvelope('heartbeat:ack', 'user:user_123', 3, heartbeatAck),
  createEnvelope('room:joined', 'voice-room:room_123', 1, { roomId: room.id }, { roomId: room.id }),
  createEnvelope('room:left', 'voice-room:room_123', 2, { roomId: room.id }, { roomId: room.id }),
  createEnvelope('room:state', 'voice-room:room_123', 3, roomStatePayload, { roomId: room.id }),
  createEnvelope('room:participant-updated', 'voice-room:room_123', 4, participantUpdatePayload, { roomId: room.id }),
  createEnvelope('room:terminated', 'voice-room:room_123', 5, { roomId: room.id, endedAt: now }, { roomId: room.id }),
  createEnvelope('call:incoming', 'call:call_123', 1, {
    callId: 'call_123',
    conversationId: 'conversation_123',
    caller: { id: 'user_123', handle: 'amina', displayName: 'Amina' },
    type: CallType.AUDIO,
    createdAt: now,
  }),
  createEnvelope('call:ringing', 'call:call_123', 2, { callId: 'call_123', conversationId: 'conversation_123', calleeId: 'user_456' }),
  createEnvelope('call:accepted', 'call:call_123', 3, { callId: 'call_123', conversationId: 'conversation_123', calleeId: 'user_456' }),
  createEnvelope('call:connecting', 'call:call_123', 4, { callId: 'call_123', conversationId: 'conversation_123' }),
  createEnvelope('call:connected', 'call:call_123', 5, { callId: 'call_123', conversationId: 'conversation_123', answeredAt: now }),
  createEnvelope('call:ended', 'call:call_123', 6, { callId: 'call_123', conversationId: 'conversation_123', endedBy: 'user_123', reason: CallEndReason.NORMAL, durationSeconds: 10 }),
  createEnvelope('call:busy', 'call:call_123', 7, { callId: 'call_123', calleeId: 'user_456', reason: 'busy' }),
  createEnvelope('call:timeout', 'call:call_123', 8, { callId: 'call_123', conversationId: 'conversation_123' }),
  createEnvelope('call:signal', 'call:call_123', 9, {
    callId: 'call_123',
    conversationId: 'conversation_123',
    senderId: 'user_123',
    targetUserId: 'user_456',
    signalType: 'ice-candidate',
    payload: { candidate: ['opaque', { value: true }] },
  }, { correlationId: 'corr_signal' }),
];

const success: RealtimeAcknowledgement = {
  version: PROTOCOL_VERSION,
  correlationId: 'corr_success',
  success: true,
};

const failure: RealtimeAcknowledgement = {
  version: PROTOCOL_VERSION,
  correlationId: 'corr_failure',
  success: false,
  error: {
    code: 'CURSOR_EXPIRED',
    message: 'Recovery requires reconciliation.',
    retryable: false,
  },
};

const recoveryResults: RecoveryResult[] = [
  {
    kind: 'replayed',
    cursor: cursors[3],
    events: [eventEnvelopes[eventEnvelopes.length - 1]],
  },
  {
    kind: 'cursor_expired',
    cursor: cursors[0],
    reconciliationRequired: true,
  },
  {
    kind: 'sequence_gap',
    cursor: cursors[2],
    reconciliationRequired: true,
  },
];

const errorCodes: RealtimeErrorCode[] = [
  'AUTHENTICATION_FAILED',
  'SESSION_REVOKED',
  'DEVICE_REVOKED',
  'INVALID_FRAME',
  'INVALID_COMMAND',
  'INVALID_PAYLOAD',
  'UNAUTHORIZED',
  'RATE_LIMITED',
  'PAYLOAD_TOO_LARGE',
  'CURSOR_EXPIRED',
  'SEQUENCE_GAP',
  'SERVER_UNAVAILABLE',
];

assert(PROTOCOL_VERSION === 1, 'Expected v1 protocol version');
assert(eventEnvelopes.every((event) => event.version === 1), 'Expected v1 event envelopes');
assert(eventEnvelopes.every((event) => event.eventId && event.eventType && event.occurredAt && event.streamId && event.sequence > 0), 'Expected required envelope fields');
assert(eventEnvelopes.every((event) => event.connectionId && event.sessionId && event.deviceId && event.payload !== undefined), 'Expected server context and payload');
assert(eventEnvelopes.some((event) => event.correlationId === 'corr_signal'), 'Expected optional correlation ID');
assert(eventEnvelopes.some((event) => event.roomId === room.id), 'Expected optional room ID');
assert(streamIds.length === 4 && streamIds.every((streamId) => /^(user|conversation|voice-room|call):.+$/.test(streamId)), 'Expected supported stream ID forms');
assert(cursors.every((cursor) => cursor.streamId && Number.isInteger(cursor.sequence) && cursor.sequence > 0), 'Expected valid cursors');
assert(commands.length === 7 && commands.every((item) => item.version === 1 && item.commandType && item.correlationId), 'Expected discriminated commands');
assert(commands.some((item) => item.commandType === 'heartbeat'), 'Expected heartbeat command');
assert(commands.some((item) => item.commandType === 'call:signal'), 'Expected call signaling command');
assert(commands.some((item) => item.commandType === 'recovery:resume'), 'Expected recovery command');
assert(eventEnvelopes.some((event) => event.eventType === 'connection:ack') && eventEnvelopes.some((event) => event.eventType === 'connection:error'), 'Expected connection events');
assert(eventEnvelopes.some((event) => event.eventType === 'heartbeat:ack'), 'Expected heartbeat event');
assert(eventEnvelopes.filter((event) => event.eventType.startsWith('room:')).length === 5, 'Expected representative room events');
assert(eventEnvelopes.filter((event) => event.eventType.startsWith('call:')).length === 9, 'Expected representative call events');
assert(signalContracts.length === 3 && signalContracts.every((signal) => JSON.stringify(signal.payload).length > 0), 'Expected opaque JSON-safe signaling payloads');
assert(success.success === true, 'Expected acknowledgement success union');
assert(failure.success === false && failure.error.code === 'CURSOR_EXPIRED' && failure.error.retryable === false, 'Expected acknowledgement failure union');
assert(recoveryResults.map((result) => result.kind).join(',') === 'replayed,cursor_expired,sequence_gap', 'Expected all recovery result variants');
assert(errorCodes.length === 12 && errorCodes.includes('UNAUTHORIZED') && errorCodes.includes('SERVER_UNAVAILABLE'), 'Expected bounded error vocabulary');
assert(JSON.stringify({ eventEnvelopes, commands, success, failure, recoveryResults }).length < 65536, 'Expected serializable examples; runtime size limits belong to C2.5');

console.log('PASS: C2.3 realtime transport contracts');
