import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import {
  REALTIME_MAX_FRAME_BYTES,
  REALTIME_MAX_IDENTIFIER_LENGTH,
  REALTIME_MAX_PAYLOAD_BYTES,
  validateRealtimeFrame,
  ProtocolValidationFailure,
} from '../../apps/api/src/modules/realtime/realtime.protocol.ts';

const identity = {
  connectionId: 'conn_123',
  sessionId: 'session_123',
  deviceId: 'device_123',
};

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function frame(command: Record<string, unknown>): string {
  return JSON.stringify({
    version: 1,
    correlationId: 'corr_123',
    payload: {},
    ...command,
  });
}

function expectFailure(raw: unknown, code: string, isBinary = false): void {
  const result = validateRealtimeFrame(raw, isBinary, identity);
  if (result.valid === true) throw new Error(`Expected ${code}, got valid`);
  const failure: ProtocolValidationFailure = result;
  assert(failure.code === code, `Expected ${code}, got ${failure.code}`);
}

function expectValid(raw: string): void {
  const result = validateRealtimeFrame(raw, false, identity);
  if (result.valid === false) {
    const failure: ProtocolValidationFailure = result;
    throw new Error(`Expected valid command, got ${failure.code}`);
  }
}

function main(): void {
  expectValid(frame({ commandType: 'heartbeat', payload: {} }));
  expectValid(frame({ commandType: 'room:join', payload: { roomId: 'room_123' } }));
  expectValid(frame({ commandType: 'call:signal', payload: {
    callId: 'call_123',
    targetUserId: 'user_456',
    signalType: 'offer',
    payload: { opaque: ['json', { value: true }] },
  } }));

  expectFailure('{invalid-json}', 'INVALID_FRAME');
  expectFailure('null', 'INVALID_FRAME');
  expectFailure('[]', 'INVALID_FRAME');
  expectFailure(frame({ commandType: 'unknown', payload: {} }), 'INVALID_COMMAND');
  expectFailure(JSON.stringify({ version: 99, commandType: 'heartbeat', correlationId: 'corr', payload: {} }), 'INVALID_COMMAND');
  expectFailure('x'.repeat(REALTIME_MAX_FRAME_BYTES + 1), 'PAYLOAD_TOO_LARGE');
  expectFailure(frame({ commandType: 'heartbeat', payload: { value: 'x'.repeat(REALTIME_MAX_PAYLOAD_BYTES) } }), 'PAYLOAD_TOO_LARGE');
  expectFailure(frame({ commandType: 'x'.repeat(97), payload: {} }), 'INVALID_COMMAND');
  expectFailure(JSON.stringify({ version: 1, commandType: 'heartbeat', correlationId: 'x'.repeat(REALTIME_MAX_IDENTIFIER_LENGTH + 1), payload: {} }), 'INVALID_PAYLOAD');
  expectFailure(JSON.stringify({ version: 1, commandType: 'heartbeat', correlationId: 'corr', connectionId: 'other', payload: {} }), 'UNAUTHORIZED');
  expectFailure(JSON.stringify({ version: 1, commandType: 'heartbeat', correlationId: 'corr', sessionId: 'other', payload: {} }), 'UNAUTHORIZED');
  expectFailure(JSON.stringify({ version: 1, commandType: 'heartbeat', correlationId: 'corr', deviceId: 'other', payload: {} }), 'UNAUTHORIZED');
  expectFailure(frame({ commandType: 'room:join', payload: {} }), 'INVALID_PAYLOAD');
  expectFailure(frame({ commandType: 'call:signal', payload: { callId: 'call_123', targetUserId: 'user_456', signalType: 'offer' } }), 'INVALID_PAYLOAD');
  expectFailure(frame({ commandType: 'call:signal', payload: { callId: 'call_123', targetUserId: 'user_456', signalType: 'sdp', payload: {} } }), 'INVALID_PAYLOAD');
  expectFailure(frame({ commandType: 'recovery:resume', payload: { cursors: [] } }), 'INVALID_PAYLOAD');
  expectFailure(frame({ commandType: 'heartbeat', payload: { unexpected: true } }), 'INVALID_PAYLOAD');
  expectValid(frame({ commandType: 'heartbeat', payload: {} }));
  expectValid(frame({ commandType: 'room:subscribe', payload: { roomType: 'conversation', roomId: 'conversation_123' } }));
  expectValid(frame({ commandType: 'call:signal', payload: {
    callId: 'call_123',
    targetUserId: 'user_456',
    signalType: 'ice-candidate',
    payload: { candidate: { opaque: true } },
  } }));

  const store = AuthStore.getInstance();
  store.resetForTesting();
  const realtime = new RealtimeService(store);
  const beforeConnections = realtime.getUserSocketCount('user_123');
  expectFailure(frame({ commandType: 'room:join', payload: {} }), 'INVALID_PAYLOAD');
  expectFailure(frame({ commandType: 'call:signal', payload: { callId: 'call_123', targetUserId: 'user_456', signalType: 'answer' } }), 'INVALID_PAYLOAD');
  assert(realtime.getUserSocketCount('user_123') === beforeConnections, 'Validation mutated realtime state');

  let didThrow = false;
  try {
    validateRealtimeFrame({ unexpected: Symbol('not-json') }, false, identity);
  } catch {
    didThrow = true;
  }
  assert(!didThrow, 'Validator leaked an internal exception');
  console.log('PASS: C2.5 realtime runtime validation');
}

main();
