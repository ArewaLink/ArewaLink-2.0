import {
  REALTIME_PROTOCOL_VERSION,
  RealtimeCommand,
  RealtimeErrorCode,
} from '../../../../../packages/shared-types/src/realtime-transport.ts';

export const REALTIME_MAX_FRAME_BYTES = 64 * 1024;
export const REALTIME_MAX_PAYLOAD_BYTES = 48 * 1024;
export const REALTIME_MAX_EVENT_TYPE_LENGTH = 96;
export const REALTIME_MAX_IDENTIFIER_LENGTH = 128;

export interface RealtimeConnectionIdentity {
  connectionId: string;
  sessionId: string;
  deviceId: string;
}

export interface ProtocolValidationSuccess {
  valid: true;
  command: RealtimeCommand;
}

export interface ProtocolValidationFailure {
  valid: false;
  code: RealtimeErrorCode;
  message: string;
}

export type ProtocolValidationResult = ProtocolValidationSuccess | ProtocolValidationFailure;

const commandTypes = new Set([
  'heartbeat',
  'room:join',
  'room:leave',
  'room:subscribe',
  'call:signal',
  'recovery:resume',
  'connection:reauthenticate',
]);

const signalTypes = new Set(['offer', 'answer', 'ice-candidate']);

export function validateRealtimeFrame(
  raw: unknown,
  isBinary: boolean,
  identity: RealtimeConnectionIdentity,
): ProtocolValidationResult {
  if (isBinary) return failure('INVALID_FRAME', 'Binary frames are not supported.');

  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : typeof raw === 'string' ? raw : undefined;
  if (text === undefined) return failure('INVALID_FRAME', 'Text frames must contain JSON.');
  if (Buffer.byteLength(text, 'utf8') > REALTIME_MAX_FRAME_BYTES) return failure('PAYLOAD_TOO_LARGE', 'Frame exceeds the maximum size.');

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return failure('INVALID_FRAME', 'Frame must contain valid JSON.');
  }

  if (!isRecord(value) || Array.isArray(value)) return failure('INVALID_FRAME', 'Frame root must be a JSON object.');
  if (value.version !== REALTIME_PROTOCOL_VERSION) return failure('INVALID_COMMAND', 'Unsupported protocol version.');
  if (typeof value.commandType !== 'string' || !commandTypes.has(value.commandType)) return failure('INVALID_COMMAND', 'Unknown command type.');
  if (!boundedString(value.correlationId, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Correlation ID is invalid.');
  if (value.idempotencyKey !== undefined && !boundedString(value.idempotencyKey, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Idempotency key is invalid.');

  for (const field of ['connectionId', 'sessionId', 'deviceId']) {
    if (value[field] !== undefined && value[field] !== identity[field as keyof RealtimeConnectionIdentity]) {
      return failure('UNAUTHORIZED', `${field} does not match the authenticated connection.`);
    }
  }

  if (!isRecord(value.payload)) return failure('INVALID_PAYLOAD', 'Command payload must be an object.');
  const payloadBytes = Buffer.byteLength(JSON.stringify(value.payload), 'utf8');
  if (payloadBytes > REALTIME_MAX_PAYLOAD_BYTES) return failure('PAYLOAD_TOO_LARGE', 'Command payload exceeds the maximum size.');

  const payload = value.payload;
  switch (value.commandType) {
    case 'heartbeat':
      if (Object.keys(payload).length !== 0) return failure('INVALID_PAYLOAD', 'Heartbeat payload must be empty.');
      break;
    case 'room:join':
    case 'room:leave':
      if (!boundedString(payload.roomId, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Room ID is invalid.');
      break;
    case 'room:subscribe':
      if (payload.roomType !== 'conversation' && payload.roomType !== 'voice-room') return failure('INVALID_PAYLOAD', 'Room type is invalid.');
      if (!boundedString(payload.roomId, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Room ID is invalid.');
      break;
    case 'call:signal':
      if (!boundedString(payload.callId, REALTIME_MAX_IDENTIFIER_LENGTH) || !boundedString(payload.targetUserId, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Call identity is invalid.');
      if (typeof payload.signalType !== 'string' || !signalTypes.has(payload.signalType)) return failure('INVALID_PAYLOAD', 'Signal type is invalid.');
      if (!isJsonValue(payload.payload)) return failure('INVALID_PAYLOAD', 'Signal payload must be JSON-safe.');
      break;
    case 'recovery:resume':
      if (typeof payload.clientGeneration !== 'number' || !Number.isSafeInteger(payload.clientGeneration) || payload.clientGeneration < 0) return failure('INVALID_PAYLOAD', 'Recovery generation is invalid.');
      if (payload.previousConnectionId !== undefined && !boundedString(payload.previousConnectionId, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Previous connection ID is invalid.');
      if (payload.lastAcceptedEventId !== undefined && !boundedString(payload.lastAcceptedEventId, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Last event ID is invalid.');
      if (payload.reason !== 'transport_disconnect' && payload.reason !== 'app_resume' && payload.reason !== 'session_reauthentication') return failure('INVALID_PAYLOAD', 'Recovery reason is invalid.');
      if (!Array.isArray(payload.cursors) || payload.cursors.some((cursor) => !isCursor(cursor))) return failure('INVALID_PAYLOAD', 'Recovery cursors are invalid.');
      break;
    case 'connection:reauthenticate':
      if (!boundedString(payload.accessToken, REALTIME_MAX_IDENTIFIER_LENGTH)) return failure('INVALID_PAYLOAD', 'Access token is invalid.');
      break;
  }

  return { valid: true, command: value as unknown as RealtimeCommand };
}

function failure(code: RealtimeErrorCode, message: string): ProtocolValidationFailure {
  return { valid: false, code, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isCursor(value: unknown): boolean {
  if (!isRecord(value) || !boundedString(value.streamId, REALTIME_MAX_IDENTIFIER_LENGTH) || typeof value.sequence !== 'number' || !Number.isSafeInteger(value.sequence) || value.sequence < 1) return false;
  return /^(user|conversation|voice-room|call):[^:]+$/.test(value.streamId) as boolean;
}

function isJsonValue(value: unknown): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (isRecord(value)) return Object.values(value).every(isJsonValue);
  return false;
}
