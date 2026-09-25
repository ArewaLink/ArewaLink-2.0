import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { RealtimeGateway } from '../../apps/api/src/modules/realtime/realtime.gateway.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { RealtimeEventHistory } from '../../apps/api/src/modules/realtime/realtime-event-history.ts';
import { CallType, DevicePlatform, UserRole } from '../../packages/shared-types/src/index.ts';

type Listener = (...args: unknown[]) => void;

class FakeSocket {
  readonly sent: string[] = [];
  readonly closed: Array<{ code?: number; reason?: string }> = [];
  private readonly listeners = new Map<string, Listener[]>();

  send(data: string): void { this.sent.push(data); }
  close(code?: number, reason?: string): void { this.closed.push({ code, reason }); }
  ping(): void {}
  on(event: string, listener: Listener): void { this.listeners.set(event, [...(this.listeners.get(event) || []), listener]); }
  emit(event: string, ...args: unknown[]): void { for (const listener of this.listeners.get(event) || []) listener(...args); }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function createToken(store: AuthStore, sessionId = 'c27-session', deviceId = 'c27-device', userId = 'a1111111-1111-4111-8111-111111111111'): string {
  const now = new Date().toISOString();
  store.createSession({ id: sessionId, userId, deviceId, deviceName: 'C2.7 test device', platform: DevicePlatform.WEB, ipAddress: '127.0.0.1', refreshTokenHash: 'c27-refresh', isRevoked: false, isActive: true, lastActiveAt: now, createdAt: now, expiresAt: new Date(Date.now() + 3600000).toISOString() });
  return CryptoService.generateToken({ sub: userId, sessionId, role: UserRole.USER, deviceId });
}

function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

async function testHistoryBoundaries(): Promise<void> {
  const history = new RealtimeEventHistory(2);
  history.record('call:ringing', { callId: 'call-history' });
  history.record('call:accepted', { callId: 'call-history' });
  history.record('call:connected', { callId: 'call-history' });
  const retained = history.replay({ streamId: 'call:call-history', sequence: 1 });
  assert(retained.kind === 'replayed' && retained.events.map((event) => event.sequence).join(',') === '2,3', 'Retained replay was not contiguous');
  const expired = history.replay({ streamId: 'call:call-history', sequence: 0 } as never);
  assert(expired.kind === 'cursor_expired', 'Expired cursor was not detected');
  const gapHistory = new RealtimeEventHistory(3);
  gapHistory.record('call:ringing', { callId: 'call-gap' });
  gapHistory.record('call:accepted', { callId: 'call-gap' });
  gapHistory.record('call:connected', { callId: 'call-gap' });
  gapHistory.removeForTesting('call:call-gap', 2);
  const gap = gapHistory.replay({ streamId: 'call:call-gap', sequence: 1 });
  assert(gap.kind === 'sequence_gap', 'Missing sequence was not detected');
  const voiceEvent = history.record('voice-room:participant_joined', { participant: { roomId: 'room-history', userId: 'user-history' } });
  assert(voiceEvent?.streamId === 'voice-room:room-history', 'Voice-room participant stream was not assigned');
}

async function testGatewayReplay(): Promise<void> {
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const realtime = new RealtimeService(store);
  realtime.resetForTesting();
  const calls = new CallsService(store, realtime, NotificationsService.getInstance());
  calls.clearAllTimeouts();
  const gateway = new RealtimeGateway(realtime, calls);
  const deviceA = new FakeSocket();
  const deviceB = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(deviceA, { headers: { authorization: `Bearer ${createToken(store, 'c27-a-session', 'c27-a-device')}` } });
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(deviceB, { headers: { authorization: `Bearer ${createToken(store, 'c27-b-session', 'c27-b-device')}` } });

  const incoming = await calls.initiateCall('a2222222-2222-4222-8222-222222222222', { recipientId: 'a1111111-1111-4111-8111-111111111111', type: CallType.AUDIO });
  assert(incoming.success && incoming.call !== undefined, 'Replay call fixture could not be created');
  const firstA = JSON.parse(deviceA.sent.find((value) => JSON.parse(value).eventType === 'call:incoming')!);
  const firstB = JSON.parse(deviceB.sent.find((value) => JSON.parse(value).eventType === 'call:incoming')!);
  assert(firstA.eventId === firstB.eventId && firstA.sequence === firstB.sequence && firstA.occurredAt === firstB.occurredAt, 'Fan-out did not preserve canonical event identity');
  deviceB.emit('close');
  const ended = await calls.endCall('a2222222-2222-4222-8222-222222222222', incoming.call.id);
  assert(ended.success, 'Replay call fixture could not be ended');
  const endedA = JSON.parse(deviceA.sent.find((value) => JSON.parse(value).eventType === 'call:ended')!);

  const reconnected = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(reconnected, { headers: { authorization: `Bearer ${createToken(store, 'c27-reconnect-session', 'c27-reconnect-device')}` } });
  reconnected.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId: 'c27-replay', payload: { clientGeneration: 8, cursors: [{ streamId: firstA.streamId, sequence: firstA.sequence }], reason: 'transport_disconnect' } }), false);
  await flush();
  const replayed = JSON.parse(reconnected.sent.find((value) => JSON.parse(value).eventType === 'call:ended')!);
  const snapshot = JSON.parse(reconnected.sent.find((value) => JSON.parse(value).eventType === 'recovery:snapshot')!);
  assert(replayed.eventId === endedA.eventId && replayed.sequence === endedA.sequence, 'Missed event was not replayed canonically');
  assert(snapshot.payload.transientEventsRestored === true, 'Successful replay did not report restored transient events');

  const unauthorized = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(unauthorized, { headers: { authorization: `Bearer ${createToken(store, 'c27-unauthorized-session', 'c27-unauthorized-device', 'a3333333-3333-4333-8333-333333333333')}` } });
  unauthorized.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId: 'c27-unauthorized', payload: { clientGeneration: 1, cursors: [{ streamId: firstA.streamId, sequence: firstA.sequence }], reason: 'transport_disconnect' } }), false);
  await flush();
  const unauthorizedReplay = unauthorized.sent.filter((value) => JSON.parse(value).eventType === 'call:ended');
  assert(unauthorizedReplay.length === 0, 'Unauthorized cursor replay leaked a call event');
  calls.clearAllTimeouts();
}

async function main(): Promise<void> {
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const realtime = new RealtimeService(store);
  realtime.resetForTesting();
  const calls = new CallsService(store, realtime, NotificationsService.getInstance());
  calls.clearAllTimeouts();
  const gateway = new RealtimeGateway(realtime, calls);
  const socket = new FakeSocket();
  const token = createToken(store);
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(socket, { headers: { authorization: `Bearer ${token}` } });
  const connectionId = [...(gateway as unknown as { connections: Map<string, unknown> }).connections.keys()][0];
  assert(connectionId !== undefined, 'Authenticated connection was not registered');

  const activeCall = await calls.initiateCall('a1111111-1111-4111-8111-111111111111', { recipientId: 'a2222222-2222-4222-8222-222222222222', type: CallType.AUDIO });
  assert(activeCall.success, 'Active call fixture could not be created');

  socket.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId: 'c27-recovery', payload: { clientGeneration: 7, cursors: [], reason: 'transport_disconnect' } }), false);
  await flush();
  const snapshotEnvelope = JSON.parse(socket.sent.at(-1)!);
  const snapshot = snapshotEnvelope.payload;
  assert(snapshotEnvelope.eventType === 'recovery:snapshot', 'Recovery did not return a snapshot event');
  assert(snapshot.rooms.availability === 'available', 'Room recovery remained unavailable');
  assert(snapshot.rooms.roomIds.includes('user:a1111111-1111-4111-8111-111111111111'), 'Authenticated personal room was not recovered');
  assert(snapshot.presence.availability === 'available' && snapshot.presence.state.status === 'online', 'Authoritative presence was not recovered');
  assert(snapshot.callState.availability === 'available' && snapshot.callState.activeCall.id === activeCall.call?.id, 'Active call state was not recovered');
  assert(snapshot.transientEventsRestored === false, 'Transient replay was incorrectly claimed');
  assert(snapshot.correlationId === 'c27-recovery' && snapshot.clientGeneration === 7, 'Recovery correlation was not preserved');
  socket.emit('close');
  calls.clearAllTimeouts();
  await testHistoryBoundaries();
  await testGatewayReplay();
  console.log('PASS: C2.7 authoritative recovery snapshot');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});