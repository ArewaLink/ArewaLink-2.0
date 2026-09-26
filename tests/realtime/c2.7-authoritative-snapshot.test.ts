import { randomUUID } from 'node:crypto';
import { checkDatabaseConnection, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { CallsService } from '../../apps/api/src/modules/calls/calls.service.ts';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';
import type { PostgresVoiceRoomRepository } from '../../apps/api/src/modules/calls/voice-room.repository.ts';
import type { PostgresRealtimeEventJournalRepository } from '../../apps/api/src/modules/realtime/postgres-realtime-event-journal.repository.ts';
import { MAX_RECOVERY_BUFFERED_EVENTS, RealtimeGateway } from '../../apps/api/src/modules/realtime/realtime.gateway.ts';
import { RecoverySnapshotProvider } from '../../apps/api/src/modules/realtime/recovery-snapshot.provider.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { CanonicalRealtimeEvent, RealtimeEventHistory } from '../../apps/api/src/modules/realtime/realtime-event-history.ts';
import type { RealtimeStreamId } from '../../packages/shared-types/src/realtime-transport.ts';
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

async function waitForEvent(socket: FakeSocket, eventType: string, timeoutMs = 2000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const serialized = socket.sent.find((value) => JSON.parse(value).eventType === eventType);
    if (serialized !== undefined) return serialized;
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  throw new Error(`Timed out waiting for realtime event: ${eventType}`);
}

const fixtureUserIds = [
  'a1111111-1111-4111-8111-111111111111',
  'a2222222-2222-4222-8222-222222222222',
  'a3333333-3333-4333-8333-333333333333',
];
const fixtureCallIds: string[] = [];
const insertedGatewayUserIds: string[] = [];
const insertedGatewayProfileUserIds: string[] = [];

async function ensureDatabaseUsers(): Promise<void> {
  const pool = getDatabasePool();
  for (const [index, userId] of fixtureUserIds.entries()) {
    const suffix = randomUUID().replaceAll('-', '').slice(0, 16);
    const insertedAccount = await pool.query<{ id: string }>(
      `INSERT INTO accounts (id, phone_number, handle, password_hash, password_salt, status)
       VALUES ($1::uuid, $2, $3, 'test-hash', 'test-salt', 'active')
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [userId, `+1${suffix}`, `c27gateway_${suffix}`],
    );
    if (insertedAccount.rows[0]) insertedGatewayUserIds.push(insertedAccount.rows[0].id);
    const insertedProfile = await pool.query<{ user_id: string }>(
      `INSERT INTO profiles (user_id, full_name) VALUES ($1::uuid, $2)
       ON CONFLICT (user_id) DO NOTHING RETURNING user_id`,
      [userId, `C2.7 Gateway ${index + 1}`],
    );
    if (insertedProfile.rows[0]) insertedGatewayProfileUserIds.push(insertedProfile.rows[0].user_id);
  }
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
  assert(voiceEvent === undefined, 'Process-local room event was assigned a competing durable cursor sequence.');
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
  for (const [socket, correlationId] of [[deviceA, 'c27-a-ready'], [deviceB, 'c27-b-ready']] as const) {
    socket.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId, payload: { clientGeneration: 1, cursors: [], reason: 'transport_disconnect' } }), false);
    await waitForEvent(socket, 'recovery:snapshot');
  }

  const incoming = await calls.initiateCall('a2222222-2222-4222-8222-222222222222', { recipientId: 'a1111111-1111-4111-8111-111111111111', type: CallType.AUDIO });
  assert(incoming.success && incoming.call !== undefined, 'Replay call fixture could not be created');
  fixtureCallIds.push(incoming.call.id);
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
  const replayedSerialized = await waitForEvent(reconnected, 'call:ended');
  const replayed = JSON.parse(replayedSerialized);
  const snapshotSerialized = await waitForEvent(reconnected, 'recovery:snapshot');
  const snapshot = JSON.parse(snapshotSerialized);
  assert(replayed.eventId === endedA.eventId && replayed.sequence === endedA.sequence, 'Missed event was not replayed canonically');
  assert(snapshot.payload.transientEventsRestored === true, 'Successful replay did not report restored transient events');

  const unauthorized = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(unauthorized, { headers: { authorization: `Bearer ${createToken(store, 'c27-unauthorized-session', 'c27-unauthorized-device', 'a3333333-3333-4333-8333-333333333333')}` } });
  unauthorized.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId: 'c27-unauthorized', payload: { clientGeneration: 1, cursors: [{ streamId: firstA.streamId, sequence: firstA.sequence }], reason: 'transport_disconnect' } }), false);
  await flush();
  const unauthorizedReplay = unauthorized.sent.filter((value) => JSON.parse(value).eventType === 'call:ended');
  assert(unauthorizedReplay.length === 0, 'Unauthorized cursor replay leaked a call event');

  const failingSnapshots = new RecoverySnapshotProvider(
    { getSubscribedRooms: () => ['voice-room:database-failure'] } as unknown as RealtimeService,
    { getVoiceRoom: async () => ({ success: false, error: 'Database unavailable', statusCode: 500 }) } as unknown as CallsService,
  );
  const failingGateway = new RealtimeGateway(realtime, calls, failingSnapshots);
  const failingSocket = new FakeSocket();
  (failingGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(failingSocket, { headers: { authorization: `Bearer ${createToken(store, 'c27-recovery-failure-session', 'c27-recovery-failure-device')}` } });
  failingSocket.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId: 'c27-recovery-failure', payload: { clientGeneration: 9, cursors: [], reason: 'transport_disconnect' } }), false);
  await flush();
  const recoveryFailure = failingSocket.sent.map((value) => JSON.parse(value)).find((message) => message.success === false);
  assert(recoveryFailure?.correlationId === 'c27-recovery-failure' && recoveryFailure.error?.code === 'SERVER_UNAVAILABLE', 'Recovery database failure did not return the correlated protocol error');
  assert(failingSocket.closed.length === 0, 'Recovery query failure disconnected the authenticated client');
  failingSocket.emit('close');
  calls.clearAllTimeouts();
}

async function testRecoveryBoundaryAndDatabaseErrors(): Promise<void> {
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const userId = 'a1111111-1111-4111-8111-111111111111';
  const realtime = new RealtimeService(store);
  const streamId = `call:${randomUUID()}` as RealtimeStreamId;
  const replayEvent: CanonicalRealtimeEvent = {
    eventId: 'durable-before-boundary',
    eventType: 'call:incoming',
    occurredAt: new Date().toISOString(),
    streamId,
    sequence: 2,
    payload: { callId: streamId.slice('call:'.length) },
  };
  let replayStarted!: () => void;
  const replayHasStarted = new Promise<void>((resolve) => { replayStarted = resolve; });
  let releaseReplay!: () => void;
  const replayHold = new Promise<void>((resolve) => { releaseReplay = resolve; });
  const journal = {
    getStreamHighWaterMark: async (requestedStreamId: string) => {
      assert(requestedStreamId === streamId, 'Recovery captured a boundary for the wrong stream.');
      return 2n;
    },
    replayAfterCursor: async (requestedStreamId: string, cursor: bigint, boundary?: bigint) => {
      assert(requestedStreamId === streamId && cursor === 1n && boundary === 2n, 'Replay did not use the captured high-water boundary.');
      replayStarted();
      await replayHold;
      return {
        kind: 'replayed' as const,
        cursor: { streamId: requestedStreamId, sequence: cursor },
        events: [{
          id: 'journal-row',
          eventId: replayEvent.eventId,
          streamId: requestedStreamId,
          sequence: 2n,
          eventType: replayEvent.eventType,
          occurredAt: replayEvent.occurredAt,
          actorUserId: null,
          targetAccountId: null,
          scopeType: 'call' as const,
          scopeId: requestedStreamId.slice('call:'.length),
          payload: replayEvent.payload,
          retentionExpiresAt: null,
          createdAt: replayEvent.occurredAt,
        }],
      };
    },
  } as unknown as PostgresRealtimeEventJournalRepository;
  const calls = {
    getCallSession: async () => ({ success: true }),
  } as unknown as CallsService;
  const snapshots = {
    getSnapshot: async (user: { sessionId: string; deviceId: string }, connectionId: string, clientGeneration: number, correlationId: string) => ({
      snapshotVersion: 1,
      correlationId,
      clientGeneration,
      serverConnectionId: connectionId,
      sessionId: user.sessionId,
      deviceId: user.deviceId,
      connectionState: 'connected',
      rooms: { availability: 'available', roomIds: [] },
      presence: { availability: 'available' },
      callState: { availability: 'available' },
      transientEventsRestored: false,
    }),
  } as unknown as RecoverySnapshotProvider;
  const gateway = new RealtimeGateway(realtime, calls, snapshots, journal);
  const socket = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(socket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-boundary-session', 'c27-boundary-device', userId)}` },
  });
  socket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'recovery:resume',
    correlationId: 'c27-boundary',
    payload: { clientGeneration: 10, cursors: [{ streamId, sequence: 1 }], reason: 'transport_disconnect' },
  }), false);
  await replayHasStarted;

  const liveEvent: CanonicalRealtimeEvent = {
    eventId: 'durable-after-boundary',
    eventType: 'call:ended',
    occurredAt: new Date().toISOString(),
    streamId,
    sequence: 3,
    payload: { callId: streamId.slice('call:'.length) },
  };
  realtime.deliverCanonicalToUsers([userId], 'call:ended', liveEvent);
  assert(!socket.sent.some((value) => JSON.parse(value).eventId === liveEvent.eventId), 'Live event overtook an active recovery replay.');
  releaseReplay();
  await waitForEvent(socket, 'recovery:snapshot');
  const orderedEvents = socket.sent.map((value) => JSON.parse(value)).filter((event) => event.streamId === streamId);
  assert(orderedEvents.map((event) => event.sequence).join(',') === '2,3', 'Replay and buffered live delivery were not released in canonical sequence order.');
  assert(orderedEvents.map((event) => event.eventId).join(',') === `${replayEvent.eventId},${liveEvent.eventId}`, 'Recovery changed canonical event identities.');
  socket.emit('close');

  const failingRealtime = new RealtimeService(store);
  const failingCalls = {
    getCallSession: async () => ({ success: false, error: 'Database unavailable', statusCode: 500 }),
  } as unknown as CallsService;
  let snapshotRequested = false;
  const unusedSnapshot = {
    getSnapshot: async () => { snapshotRequested = true; throw new Error('Snapshot must not follow failed authorization query.'); },
  } as unknown as RecoverySnapshotProvider;
  const failingGateway = new RealtimeGateway(failingRealtime, failingCalls, unusedSnapshot);
  const failingSocket = new FakeSocket();
  (failingGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(failingSocket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-auth-db-session', 'c27-auth-db-device', userId)}` },
  });
  const failingCorrelationId = 'c27-call-auth-db-failure';
  failingSocket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'recovery:resume',
    correlationId: failingCorrelationId,
    payload: { clientGeneration: 11, cursors: [{ streamId, sequence: 1 }], reason: 'transport_disconnect' },
  }), false);
  await flush();
  const authorizationFailure = failingSocket.sent.map((value) => JSON.parse(value)).find((message) => message.correlationId === failingCorrelationId && message.success === false);
  assert(authorizationFailure?.error?.code === 'SERVER_UNAVAILABLE' && !snapshotRequested, 'Call authorization query failure was not surfaced as a recovery failure.');
  assert(failingSocket.closed.length === 0, 'Call authorization query failure disconnected the authenticated client.');
  failingSocket.emit('close');

  const roomStore = AuthStore.getInstance();
  roomStore.resetForTesting();
  const roomRepository = {
    get: async () => { throw new Error('Database unavailable'); },
  } as unknown as PostgresVoiceRoomRepository;
  const roomRealtime = new RealtimeService(roomStore, undefined, undefined, roomRepository);
  const roomGateway = new RealtimeGateway(roomRealtime, calls, snapshots);
  const roomSocket = new FakeSocket();
  (roomGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(roomSocket, {
    headers: { authorization: `Bearer ${createToken(roomStore, 'c27-room-db-session', 'c27-room-db-device', userId)}` },
  });
  const roomId = randomUUID();
  for (const command of [
    { commandType: 'room:subscribe', correlationId: 'c27-room-subscribe-db', payload: { roomType: 'voice-room', roomId } },
    { commandType: 'room:join', correlationId: 'c27-room-join-db', payload: { roomId } },
  ]) {
    roomSocket.emit('message', JSON.stringify({ version: 1, ...command }), false);
    await flush();
    const failure = roomSocket.sent.map((value) => JSON.parse(value)).find((message) => message.correlationId === command.correlationId && message.success === false);
    assert(failure?.error?.code === 'SERVER_UNAVAILABLE' && failure.error.retryable, `${command.commandType} database failure was not reported to the client.`);
    assert(roomSocket.closed.length === 0, `${command.commandType} database failure disconnected the authenticated client.`);
  }
  roomSocket.emit('close');
}

async function testRecoveryBufferSemantics(): Promise<void> {
  const userId = 'a1111111-1111-4111-8111-111111111111';
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const calls = { getCallSession: async () => ({ success: true }) } as unknown as CallsService;
  const emptySnapshots = {
    getSnapshot: async (user: { sessionId: string; deviceId: string }, connectionId: string, clientGeneration: number, correlationId: string) => ({
      snapshotVersion: 1,
      correlationId,
      clientGeneration,
      serverConnectionId: connectionId,
      sessionId: user.sessionId,
      deviceId: user.deviceId,
      connectionState: 'connected',
      rooms: { availability: 'available', roomIds: [], roomStates: [] },
      presence: { availability: 'available' },
      callState: { availability: 'available' },
      transientEventsRestored: false,
    }),
  } as unknown as RecoverySnapshotProvider;

  const transientRealtime = new RealtimeService(store);
  const transientGateway = new RealtimeGateway(transientRealtime, calls, emptySnapshots);
  const transientSocket = new FakeSocket();
  (transientGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(transientSocket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-transient-first-session', 'c27-transient-first-device', userId)}` },
  });
  const transientConnectionId = [...(transientGateway as unknown as { connections: Map<string, unknown> }).connections.keys()][0];
  assert(transientConnectionId !== undefined, 'Transient event connection was not accepted.');
  const roomId = randomUUID();
  transientRealtime.emitToSocket(transientConnectionId, 'voice-room:state', { roomId, room: { id: roomId, state: 'first' } });
  transientRealtime.emitToSocket(transientConnectionId, 'voice-room:state', { roomId, room: { id: roomId, state: 'second' } });
  transientSocket.emit('message', JSON.stringify({ version: 1, commandType: 'heartbeat', correlationId: 'c27-transient-heartbeat', payload: {} }), false);
  const releasedTransient = transientSocket.sent.map((value) => JSON.parse(value)).filter((event) => event.eventType === 'room:state');
  assert(releasedTransient.length === 2, 'Heartbeat-first command did not release all buffered transient room events.');
  assert(releasedTransient.map((event) => event.payload.room.state).join(',') === 'first,second', 'Transient events did not preserve arrival order.');
  assert(releasedTransient.every((event) => event.streamId === `user:${userId}`), 'Transient room event was assigned a durable room cursor stream.');
  transientSocket.emit('close');

  const callId = randomUUID();
  const callStream = `call:${callId}` as RealtimeStreamId;
  const replayRow = {
    id: randomUUID(),
    eventId: 'replay-sequence-11',
    streamId: callStream,
    sequence: 11n,
    eventType: 'call:incoming',
    occurredAt: new Date().toISOString(),
    actorUserId: null,
    targetAccountId: null,
    scopeType: 'call' as const,
    scopeId: callId,
    payload: { callId },
    retentionExpiresAt: null,
    createdAt: new Date().toISOString(),
  };
  let markReplayStarted!: () => void;
  const replayStarted = new Promise<void>((resolve) => { markReplayStarted = resolve; });
  let releaseReplay!: () => void;
  const replayBarrier = new Promise<void>((resolve) => { releaseReplay = resolve; });
  const orderingJournal = {
    getStreamHighWaterMark: async () => 11n,
    replayAfterCursor: async () => {
      markReplayStarted();
      await replayBarrier;
      return { kind: 'replayed' as const, cursor: { streamId: callStream, sequence: 10n }, events: [replayRow] };
    },
  } as unknown as PostgresRealtimeEventJournalRepository;
  const orderingRealtime = new RealtimeService(store);
  const orderingGateway = new RealtimeGateway(orderingRealtime, calls, emptySnapshots, orderingJournal);
  const orderingSocket = new FakeSocket();
  (orderingGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(orderingSocket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-mixed-order-session', 'c27-mixed-order-device', userId)}` },
  });
  orderingSocket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'recovery:resume',
    correlationId: 'c27-mixed-order',
    payload: { clientGeneration: 20, cursors: [{ streamId: callStream, sequence: 10 }], reason: 'transport_disconnect' },
  }), false);
  await replayStarted;
  const durableEvent = (sequence: number): CanonicalRealtimeEvent => ({
    eventId: `live-sequence-${sequence}`,
    eventType: 'call:ended',
    occurredAt: new Date().toISOString(),
    streamId: callStream,
    sequence,
    payload: { callId },
  });
  orderingRealtime.deliverCanonicalToUsers([userId], 'call:ended', durableEvent(13));
  orderingRealtime.emitToUser(userId, 'call:signal', { callId, signalType: 'offer', payload: { sdp: 'transient' } });
  orderingRealtime.deliverCanonicalToUsers([userId], 'call:ended', durableEvent(12));
  releaseReplay();
  await waitForEvent(orderingSocket, 'recovery:snapshot');
  const mixedEvents = orderingSocket.sent.map((value) => JSON.parse(value));
  const canonicalSequences = mixedEvents.filter((event) => event.streamId === callStream).map((event) => event.sequence);
  assert(canonicalSequences.join(',') === '11,12,13', 'A transient event allowed durable call events to be released out of sequence.');
  assert(mixedEvents.filter((event) => event.eventType === 'call:signal').length === 1, 'Transient call signal was dropped or duplicated during recovery.');
  assert(new Set(mixedEvents.filter((event) => event.streamId === callStream).map((event) => event.eventId)).size === 3, 'Canonical recovery events were duplicated.');
  orderingSocket.emit('close');

  const roomStore = AuthStore.getInstance();
  roomStore.resetForTesting();
  const roomIdForSnapshot = randomUUID();
  const roomStream = `voice-room:${roomIdForSnapshot}` as RealtimeStreamId;
  const room = {
    id: roomIdForSnapshot,
    conversationId: randomUUID(),
    ownerId: userId,
    type: 'voice',
    status: 'active',
    createdAt: new Date().toISOString(),
    participants: [],
  };
  const roomRepository = {
    get: async () => room,
    canReplay: async () => true,
  } as unknown as PostgresVoiceRoomRepository;
  const roomRealtime = new RealtimeService(roomStore, undefined, undefined, roomRepository);
  let markRoomReplayStarted!: () => void;
  const roomReplayStarted = new Promise<void>((resolve) => { markRoomReplayStarted = resolve; });
  let releaseRoomReplay!: () => void;
  const roomReplayBarrier = new Promise<void>((resolve) => { releaseRoomReplay = resolve; });
  const roomJournal = {
    getStreamHighWaterMark: async () => 1n,
    replayAfterCursor: async () => {
      markRoomReplayStarted();
      await roomReplayBarrier;
      return {
        kind: 'replayed' as const,
        cursor: { streamId: roomStream, sequence: 0n },
        events: [{ ...replayRow, id: randomUUID(), eventId: 'room-durable-event', streamId: roomStream, sequence: 1n, eventType: 'room:state', scopeType: 'voice_room' as const, scopeId: roomIdForSnapshot, payload: { roomId: roomIdForSnapshot } }],
      };
    },
  } as unknown as PostgresRealtimeEventJournalRepository;
  let markRoomSnapshotStarted!: () => void;
  const roomSnapshotStarted = new Promise<void>((resolve) => { markRoomSnapshotStarted = resolve; });
  let releaseRoomSnapshot!: () => void;
  const roomSnapshotBarrier = new Promise<void>((resolve) => { releaseRoomSnapshot = resolve; });
  const roomSnapshots = {
    getSnapshot: async (user: { sessionId: string; deviceId: string }, connectionId: string, clientGeneration: number, correlationId: string) => {
      markRoomSnapshotStarted();
      await roomSnapshotBarrier;
      return {
        snapshotVersion: 2,
        correlationId,
        clientGeneration,
        serverConnectionId: connectionId,
        sessionId: user.sessionId,
        deviceId: user.deviceId,
        connectionState: 'connected',
        rooms: { availability: 'available', roomIds: [roomStream], roomStates: [{ roomId: roomStream, roomType: 'voice-room', room: { ...room, state: 'authoritative' } }] },
        presence: { availability: 'available' },
        callState: { availability: 'available' },
        transientEventsRestored: false,
      };
    },
  } as unknown as RecoverySnapshotProvider;
  const roomGateway = new RealtimeGateway(roomRealtime, calls, roomSnapshots, roomJournal);
  const roomSocket = new FakeSocket();
  (roomGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(roomSocket, {
    headers: { authorization: `Bearer ${createToken(roomStore, 'c27-snapshot-reconcile-session', 'c27-snapshot-reconcile-device', userId)}` },
  });
  const roomConnectionId = [...(roomGateway as unknown as { connections: Map<string, unknown> }).connections.keys()][0];
  assert(roomConnectionId !== undefined, 'Room snapshot connection was not accepted.');
  await roomRealtime.subscribeToVoiceRoom(roomConnectionId, roomIdForSnapshot);
  roomSocket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'recovery:resume',
    correlationId: 'c27-room-snapshot-reconcile',
    payload: { clientGeneration: 21, cursors: [{ streamId: roomStream, sequence: 1 }], reason: 'transport_disconnect' },
  }), false);
  await roomReplayStarted;
  roomRealtime.emitToSocket(roomConnectionId, 'voice-room:state', { roomId: roomIdForSnapshot, room: { ...room, state: 'stale-buffered' } });
  releaseRoomReplay();
  await roomSnapshotStarted;
  roomRealtime.emitToSocket(roomConnectionId, 'voice-room:state', { roomId: roomIdForSnapshot, room: { ...room, state: 'newer-during-snapshot' } });
  releaseRoomSnapshot();
  await waitForEvent(roomSocket, 'recovery:snapshot');
  const snapshotIndex = roomSocket.sent.findIndex((value) => JSON.parse(value).eventType === 'recovery:snapshot');
  const afterSnapshotState = { roomId: roomIdForSnapshot, room: { ...room, state: 'newer-live' } };
  roomRealtime.emitToSocket(roomConnectionId, 'voice-room:state', afterSnapshotState);
  const roomStateMessages = roomSocket.sent.map((value, index) => ({ event: JSON.parse(value), index }))
    .filter(({ event }) => event.eventType === 'room:state');
  assert(roomSocket.sent[snapshotIndex] !== undefined, 'Authoritative snapshot was not sent.');
  assert(roomStateMessages.filter(({ event }) => event.payload.room?.state === 'stale-buffered').length === 0, 'Stale buffered room state was released after the authoritative snapshot.');
  const newerDuringSnapshot = roomStateMessages.find(({ event }) => event.payload.room?.state === 'newer-during-snapshot');
  assert(newerDuringSnapshot !== undefined && newerDuringSnapshot.index > snapshotIndex, 'Post-boundary room state buffered during snapshot retrieval was dropped.');
  const newerState = roomStateMessages.find(({ event }) => event.payload.room?.state === 'newer-live');
  assert(newerState !== undefined && newerState.index > snapshotIndex, 'Genuinely newer live room state was not delivered after the authoritative snapshot.');
  assert(JSON.parse(roomSocket.sent[snapshotIndex]).payload.rooms.roomStates[0].room.state === 'authoritative', 'Transient room state overrode the authoritative snapshot.');
  roomSocket.emit('close');
}

async function testRecoveryGateLifecycle(): Promise<void> {
  const userId = 'a1111111-1111-4111-8111-111111111111';
  const store = AuthStore.getInstance();
  store.resetForTesting();
  const calls = { getCallSession: async () => ({ success: true }) } as unknown as CallsService;
  const snapshots = {
    getSnapshot: async (user: { sessionId: string; deviceId: string }, connectionId: string, clientGeneration: number, correlationId: string) => ({
      snapshotVersion: clientGeneration,
      correlationId,
      clientGeneration,
      serverConnectionId: connectionId,
      sessionId: user.sessionId,
      deviceId: user.deviceId,
      connectionState: 'connected',
      rooms: { availability: 'available', roomIds: [], roomStates: [] },
      presence: { availability: 'available' },
      callState: { availability: 'available' },
      transientEventsRestored: false,
    }),
  } as unknown as RecoverySnapshotProvider;

  const overflowRealtime = new RealtimeService(store);
  const overflowGateway = new RealtimeGateway(overflowRealtime, calls, snapshots);
  const overflowSocket = new FakeSocket();
  (overflowGateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(overflowSocket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-overflow-session', 'c27-overflow-device', userId)}` },
  });
  const overflowConnectionId = [...(overflowGateway as unknown as { connections: Map<string, unknown> }).connections.keys()][0];
  assert(overflowConnectionId !== undefined, 'Overflow connection was not accepted.');
  const overflowConnection = (overflowGateway as unknown as { connections: Map<string, { active: boolean; nextBufferedEventOrder: number; recoveryGate?: { active: boolean; buffered: unknown[] } }> }).connections.get(overflowConnectionId);
  assert(overflowConnection?.recoveryGate?.active === true, 'Accept-time recovery gate was not armed.');
  const overflowStream = `call:${randomUUID()}` as RealtimeStreamId;
  for (let sequence = 1; sequence <= MAX_RECOVERY_BUFFERED_EVENTS + 1; sequence += 1) {
    const event: CanonicalRealtimeEvent = {
      eventId: `overflow-event-${sequence}`,
      eventType: 'call:incoming',
      occurredAt: new Date().toISOString(),
      streamId: overflowStream,
      sequence,
      payload: { callId: overflowStream.slice('call:'.length) },
    };
    overflowRealtime.deliverCanonicalToUsers([userId], 'call:incoming', event);
  }
  const overflowMessages = overflowSocket.sent.map((value) => JSON.parse(value));
  assert(overflowConnection.nextBufferedEventOrder === MAX_RECOVERY_BUFFERED_EVENTS, 'Accept buffer exceeded its configured capacity.');
  assert(overflowConnection.active === false && overflowConnection.recoveryGate === undefined, 'Overflow did not invalidate and clear the connection gate.');
  assert(overflowSocket.closed.some((entry) => entry.code === 1013), 'Overflow did not close with retryable overload semantics.');
  assert(overflowMessages.some((message) => message.success === false && message.error?.code === 'SERVER_UNAVAILABLE'), 'Overflow did not report an explicit protocol failure.');
  assert(!overflowMessages.some((message) => message.eventType === 'call:incoming'), 'Overflow released a partial recovery event batch.');

  const realtime = new RealtimeService(store);
  let replayStartedResolve!: () => void;
  const replayStarted = new Promise<void>((resolve) => { replayStartedResolve = resolve; });
  let releaseReplay!: () => void;
  const replayBarrier = new Promise<void>((resolve) => { releaseReplay = resolve; });
  const journal = {
    getStreamHighWaterMark: async () => 1n,
    replayAfterCursor: async (streamId: string, cursor: bigint) => {
      replayStartedResolve();
      await replayBarrier;
      return { kind: 'replayed' as const, cursor: { streamId, sequence: cursor }, events: [] };
    },
  } as unknown as PostgresRealtimeEventJournalRepository;
  let snapshotCount = 0;
  const lifecycleSnapshots = {
    getSnapshot: async (user: { sessionId: string; deviceId: string }, connectionId: string, clientGeneration: number, correlationId: string) => {
      snapshotCount += 1;
      return {
        snapshotVersion: snapshotCount,
        correlationId,
        clientGeneration,
        serverConnectionId: connectionId,
        sessionId: user.sessionId,
        deviceId: user.deviceId,
        connectionState: 'connected',
        rooms: { availability: 'available', roomIds: [], roomStates: [] },
        presence: { availability: 'available' },
        callState: { availability: 'available' },
        transientEventsRestored: false,
      };
    },
  } as unknown as RecoverySnapshotProvider;
  const gateway = new RealtimeGateway(realtime, calls, lifecycleSnapshots, journal);
  const oldSocket = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(oldSocket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-close-old-session', 'c27-close-old-device', userId)}` },
  });
  const connectionMap = gateway as unknown as { connections: Map<string, { active: boolean; recoveryInProgress: boolean; recoveryGate?: { active: boolean; buffered: unknown[] } }> };
  const oldConnectionId = [...connectionMap.connections.keys()][0];
  const oldConnection = connectionMap.connections.get(oldConnectionId);
  assert(oldConnection?.recoveryGate?.active === true, 'Old connection did not receive a fresh gate.');
  const oldGate = oldConnection.recoveryGate;
  const closeStream = `call:${randomUUID()}` as RealtimeStreamId;
  oldSocket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'recovery:resume',
    correlationId: 'c27-close-pending',
    payload: { clientGeneration: 30, cursors: [{ streamId: closeStream, sequence: 1 }], reason: 'transport_disconnect' },
  }), false);
  await replayStarted;
  realtime.deliverCanonicalToUsers([userId], 'call:incoming', {
    eventId: 'buffered-before-close',
    eventType: 'call:incoming',
    occurredAt: new Date().toISOString(),
    streamId: closeStream,
    sequence: 2,
    payload: { callId: closeStream.slice('call:'.length) },
  });
  assert(oldGate.buffered.length === 1, 'Pending recovery event was not buffered before close.');
  const oldSocketMessageCount = oldSocket.sent.length;
  oldSocket.emit('close');
  assert(oldConnection.active === false && oldGate.active === false && oldGate.buffered.slice().length === 0, 'Close did not invalidate and clear the pending recovery gate.');
  assert(!connectionMap.connections.has(oldConnectionId), 'Closed connection remained registered.');

  const newSocket = new FakeSocket();
  (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(newSocket, {
    headers: { authorization: `Bearer ${createToken(store, 'c27-close-new-session', 'c27-close-new-device', userId)}` },
  });
  const newConnectionId = [...connectionMap.connections.keys()][0];
  const newConnection = connectionMap.connections.get(newConnectionId);
  assert(newConnection !== oldConnection && newConnection?.active, 'Reconnect reused the closed connection state.');
  assert(newConnection?.recoveryGate?.active === true && newConnection.recoveryGate.buffered.length === 0, 'Reconnect did not receive a clean accept-time gate.');
  newSocket.emit('message', JSON.stringify({
    version: 1,
    commandType: 'recovery:resume',
    correlationId: 'c27-close-new-recovery',
    payload: { clientGeneration: 31, cursors: [], reason: 'transport_disconnect' },
  }), false);
  await waitForEvent(newSocket, 'recovery:snapshot');
  const newSocketMessagesAfterRecovery = [...newSocket.sent];

  releaseReplay();
  await flush();
  assert(oldSocket.sent.length === oldSocketMessageCount, 'Stale recovery continuation wrote to the closed socket.');
  assert(snapshotCount === 1, 'Stale recovery continuation ran snapshot construction after close.');
  assert(newSocket.sent.join('\n') === newSocketMessagesAfterRecovery.join('\n'), 'Stale recovery continuation changed the new connection.');
  assert(!newSocket.sent.some((value) => JSON.parse(value).eventId === 'buffered-before-close'), 'Old buffered event leaked to the reconnected socket.');
  newSocket.emit('close');
}

async function main(): Promise<void> {
  const health = await checkDatabaseConnection();
  if (!health.connected || health.database !== 'arewalink_v2_db') {
    throw new Error(health.error || `Expected PostgreSQL database arewalink_v2_db; connected=${health.database || 'none'}`);
  }
  let calls: CallsService | undefined;
  let preexistingDirectConversationId: string | undefined;
  const directKey = `direct:${fixtureUserIds[0]}:${fixtureUserIds[1]}`;
  try {
    await ensureDatabaseUsers();
    preexistingDirectConversationId = (await getDatabasePool().query<{ id: string }>(
      "SELECT id FROM conversations WHERE direct_key = $1 AND type = 'direct'",
      [directKey],
    )).rows[0]?.id;
    await testHistoryBoundaries();
    await testGatewayReplay();
    await testRecoveryBoundaryAndDatabaseErrors();
    await testRecoveryBufferSemantics();
    await testRecoveryGateLifecycle();

    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = new RealtimeService(store);
    realtime.resetForTesting();
    calls = new CallsService(store, realtime, NotificationsService.getInstance());
    calls.clearAllTimeouts();
    const gateway = new RealtimeGateway(realtime, calls);
    const socket = new FakeSocket();
    const token = createToken(store);
    (gateway as unknown as { accept(socket: FakeSocket, request: unknown): void }).accept(socket, { headers: { authorization: `Bearer ${token}` } });
    const connectionId = [...(gateway as unknown as { connections: Map<string, unknown> }).connections.keys()][0];
    assert(connectionId !== undefined, 'Authenticated connection was not registered');

    const activeCall = await calls.initiateCall('a1111111-1111-4111-8111-111111111111', { recipientId: 'a2222222-2222-4222-8222-222222222222', type: CallType.AUDIO });
    assert(activeCall.success && !!activeCall.call, 'Active call fixture could not be created');
    if (activeCall.call) fixtureCallIds.push(activeCall.call.id);

    socket.emit('message', JSON.stringify({ version: 1, commandType: 'recovery:resume', correlationId: 'c27-recovery', payload: { clientGeneration: 7, cursors: [], reason: 'transport_disconnect' } }), false);
    const snapshotSerialized = await waitForEvent(socket, 'recovery:snapshot');
    const snapshotEnvelope = JSON.parse(snapshotSerialized);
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
  } finally {
    calls?.clearAllTimeouts();
    const pool = getDatabasePool();
    if (fixtureCallIds.length > 0) {
      const streams = fixtureCallIds.map((id) => `call:${id}`);
      await pool.query('DELETE FROM realtime_event_journal WHERE stream_id = ANY($1::text[])', [streams]).catch(() => undefined);
      await pool.query('DELETE FROM realtime_event_stream_counters WHERE stream_id = ANY($1::text[])', [streams]).catch(() => undefined);
      await pool.query('DELETE FROM call_sessions WHERE id = ANY($1::uuid[])', [fixtureCallIds]).catch(() => undefined);
    }
    if (insertedGatewayProfileUserIds.length > 0) await pool.query('DELETE FROM profiles WHERE user_id = ANY($1::uuid[])', [insertedGatewayProfileUserIds]).catch(() => undefined);
    if (insertedGatewayUserIds.length > 0) await pool.query('DELETE FROM accounts WHERE id = ANY($1::uuid[])', [insertedGatewayUserIds]).catch(() => undefined);
    if (!preexistingDirectConversationId) {
      await pool.query("DELETE FROM conversations WHERE direct_key = $1 AND type = 'direct'", [directKey]).catch(() => undefined);
    }
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});