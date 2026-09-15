import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { RealtimeGateway } from '../../apps/api/src/modules/realtime/realtime.gateway.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { DevicePlatform, UserRole } from '../../packages/shared-types/src/index.ts';

type Listener = (...args: unknown[]) => void;

class FakeSocket {
  readonly sent: string[] = [];
  readonly closed: Array<{ code?: number; reason?: string }> = [];
  private readonly listeners = new Map<string, Listener[]>();

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.closed.push({ code, reason });
  }

  ping(): void {}

  on(event: string, listener: Listener): void {
    this.listeners.set(event, [...(this.listeners.get(event) || []), listener]);
  }

  emit(event: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(event) || []) listener(...args);
  }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function requestWithToken(token?: string): { headers: { authorization?: string } } {
  return { headers: token ? { authorization: `Bearer ${token}` } : {} };
}

function createToken(store: AuthStore, sessionId: string, deviceId: string): string {
  const userId = 'a1111111-1111-4111-8111-111111111111';
  const now = new Date().toISOString();
  store.createSession({
    id: sessionId,
    userId,
    deviceId,
    deviceName: 'C2.4 test device',
    platform: DevicePlatform.WEB,
    ipAddress: '127.0.0.1',
    refreshTokenHash: `hash-${sessionId}`,
    isRevoked: false,
    isActive: true,
    lastActiveAt: now,
    createdAt: now,
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
  });
  return CryptoService.generateToken({ sub: userId, sessionId, role: UserRole.USER, deviceId });
}

function main(): void {
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const realtime = new RealtimeService(store);
  const gateway = new RealtimeGateway(realtime);

  const unauthenticated = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(unauthenticated, requestWithToken());
  assert(unauthenticated.closed.length === 1, 'Unauthenticated connection was not rejected');

  const token = createToken(store, 'c24-session', 'c24-device');
  const socket = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(socket, requestWithToken(token));
  const connectionAck = JSON.parse(socket.sent[0]);
  assert(connectionAck.eventType === 'connection:ack', 'Authenticated connection acknowledgement missing');
  assert(typeof connectionAck.connectionId === 'string' || typeof connectionAck.payload?.connectionId === 'string', 'Server connection identity missing');
  const connectionId = [...(gateway as unknown as { connections: Map<string, unknown> }).connections.keys()][0];
  assert(connectionId && realtime.getUserSocketCount('a1111111-1111-4111-8111-111111111111') === 1, 'Connection was not registered');

  socket.emit('message', '{invalid-json}', false);
  assert(JSON.parse(socket.sent.at(-1)!).error.code === 'INVALID_FRAME', 'Malformed JSON was not rejected safely');
  socket.emit('message', JSON.stringify({ version: 1, commandType: 'unknown', correlationId: 'corr', payload: {} }), false);
  assert(JSON.parse(socket.sent.at(-1)!).error.code === 'INVALID_COMMAND', 'Unknown command was not rejected safely');

  socket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'heartbeat',
    correlationId: 'heartbeat-correlation',
    payload: {},
    userId: 'attacker',
    sessionId: 'attacker-session',
    deviceId: 'attacker-device',
  }), false);
  const heartbeatResponse = JSON.parse(socket.sent.at(-1)!);
  assert(heartbeatResponse.eventType === 'heartbeat:ack' || heartbeatResponse.error?.code === 'RATE_LIMITED', 'Heartbeat command was not routed');
  assert(heartbeatResponse.userId === undefined, 'Client identity leaked into server envelope');

  socket.emit('message', Buffer.from('binary'), true);
  assert(JSON.parse(socket.sent.at(-1)!).error.code === 'INVALID_FRAME', 'Binary frame was not rejected');

  socket.emit('close');
  assert(realtime.getUserSocketCount('a1111111-1111-4111-8111-111111111111') === 0, 'Disconnect did not unregister connection');
  assert(connectionId !== undefined, 'Connection ID should be observable for this test');
  console.log('PASS: C2.4 backend gateway boundary');
}

main();