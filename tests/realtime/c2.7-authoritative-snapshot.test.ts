import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import { RealtimeGateway } from '../../apps/api/src/modules/realtime/realtime.gateway.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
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

function createToken(store: AuthStore): string {
  const userId = 'a1111111-1111-4111-8111-111111111111';
  const sessionId = 'c27-session';
  const deviceId = 'c27-device';
  const now = new Date().toISOString();
  store.createSession({ id: sessionId, userId, deviceId, deviceName: 'C2.7 test device', platform: DevicePlatform.WEB, ipAddress: '127.0.0.1', refreshTokenHash: 'c27-refresh', isRevoked: false, isActive: true, lastActiveAt: now, createdAt: now, expiresAt: new Date(Date.now() + 3600000).toISOString() });
  return CryptoService.generateToken({ sub: userId, sessionId, role: UserRole.USER, deviceId });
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
  console.log('PASS: C2.7 authoritative recovery snapshot');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});