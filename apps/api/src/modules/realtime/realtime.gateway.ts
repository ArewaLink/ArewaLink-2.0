import { createRequire } from 'node:module';
import type { IncomingMessage, Server } from 'node:http';
import { randomUUID } from 'node:crypto';

import { CallsService } from '../calls/calls.service.ts';
import { AuthGuard, AuthenticatedUserContext } from '../auth/auth.guard.ts';
import { RealtimeService } from './realtime.service.ts';
import { RecoverySnapshotProvider } from './recovery-snapshot.provider.ts';
import {
  REALTIME_PROTOCOL_VERSION,
  RealtimeAcknowledgement,
  RealtimeCommand,
  RealtimeErrorCode,
  RealtimeEventEnvelopeUnion,
  RecoveryResumeCommandPayload,
  RealtimeStreamId,
} from '../../../../../packages/shared-types/src/realtime-transport.ts';
import { validateRealtimeFrame } from './realtime.protocol.ts';
import { CanonicalRealtimeEvent } from './realtime-event-history.ts';
import { PostgresRealtimeEventJournalRepository } from './postgres-realtime-event-journal.repository.ts';

const require = createRequire(import.meta.url);
const { WebSocketServer } = require('ws') as {
  WebSocketServer: new (options: { noServer: boolean }) => WebSocketServerLike;
};

interface WebSocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  ping(): void;
  on(event: string, listener: (...args: unknown[]) => void): void;
}

interface WebSocketServerLike {
  on(event: string, listener: (...args: unknown[]) => void): void;
  handleUpgrade(request: IncomingMessage, socket: { destroy(): void }, head: Buffer, callback: (client: WebSocketLike) => void): void;
  emit(event: string, client: WebSocketLike, request: IncomingMessage): void;
  close(callback?: (error?: Error) => void): void;
}

interface GatewayConnection {
  socket: WebSocketLike;
  connectionId: string;
  user: AuthenticatedUserContext;
  active: boolean;
  sequences: Map<RealtimeStreamId, number>;
  durableSequences: Map<RealtimeStreamId, number>;
  listeners: Array<{ event: string; listener: (payload: unknown) => void }>;
  recoveryGate?: RecoveryGate;
  recoveryInProgress: boolean;
  nextBufferedEventOrder: number;
}

interface BufferedRecoveryEvent {
  streamId: RealtimeStreamId;
  eventType: string;
  payload: Record<string, unknown>;
  canonical?: CanonicalRealtimeEvent;
  order: number;
}

interface RecoveryGate {
  active: boolean;
  awaitingCommand: boolean;
  snapshotBoundaryOrder?: number;
  correlationId?: string;
  cursors: Map<RealtimeStreamId, number>;
  boundaries: Map<RealtimeStreamId, bigint>;
  authorizedStreams: Set<RealtimeStreamId>;
  buffered: BufferedRecoveryEvent[];
}

// Overflow fails the connection so durable events can be recovered from cursors; never evict silently.
export const MAX_RECOVERY_BUFFERED_EVENTS = 256;

const eventMap: Record<string, string> = {
  'call:incoming': 'call:incoming',
  'call:ringing': 'call:ringing',
  'call:accepted': 'call:accepted',
  'call:connecting': 'call:connecting',
  'call:connected': 'call:connected',
  'call:ended': 'call:ended',
  'call:busy': 'call:busy',
  'call:timeout': 'call:timeout',
  'call:signal': 'call:signal',
  'voice-room:state': 'room:state',
  'voice-room:created': 'room:state',
  'voice-room:participant_joined': 'room:participant-updated',
  'voice-room:participant_left': 'room:left',
  'voice-room:participant_state_changed': 'room:participant-updated',
  'voice-room:participant_muted': 'room:participant-updated',
  'voice-room:participant_removed': 'room:participant-updated',
  'voice-room:ended': 'room:terminated',
};

export class RealtimeGateway {
  private readonly connections = new Map<string, GatewayConnection>();
  private server?: WebSocketServerLike;
  private journal?: PostgresRealtimeEventJournalRepository;

  constructor(
    private readonly realtime = RealtimeService.getInstance(),
    private readonly calls = CallsService.getInstance(),
    private readonly recoverySnapshots = new RecoverySnapshotProvider(realtime, calls),
    journal?: PostgresRealtimeEventJournalRepository,
  ) { this.journal = journal; }

  attach(httpServer: Server): void {
    if (this.server) return;
    this.server = new WebSocketServer({ noServer: true });
    this.server.on('connection', (...args: unknown[]) => {
      const [socket, request] = args as [WebSocketLike, IncomingMessage];
      this.accept(socket, request);
    });
    httpServer.on('upgrade', (request, socket, head) => {
      if (request.url?.split('?')[0] !== '/realtime') {
        socket.destroy();
        return;
      }

      const auth = AuthGuard.authenticate(this.authorization(request));
      if (!auth.authenticated) {
        socket.destroy();
        return;
      }

      this.server!.handleUpgrade(request, socket, head, (client) => {
        this.server!.emit('connection', client, request);
      });
    });
  }

  close(): Promise<void> {
    for (const connection of this.connections.values()) {
      this.unregister(connection);
      connection.socket.close(1001, 'Gateway shutting down');
    }
    this.connections.clear();
    return new Promise((resolve) => {
      if (this.server) this.server.close(() => resolve());
      else resolve();
    });
  }

  getConnection(connectionId: string): GatewayConnection | undefined {
    return this.connections.get(connectionId);
  }

  private accept(socket: WebSocketLike, request: IncomingMessage): void {
    const authHeader = this.authorization(request);
    const auth = AuthGuard.authenticate(authHeader);
    if (!auth.authenticated || !auth.user) {
      socket.close(1008, 'Authentication failed');
      return;
    }

    const connectionId = `conn_${randomUUID()}`;
    const registration = this.realtime.handleConnection(connectionId, authHeader);
    if (!registration.success) {
      socket.close(1008, 'Authentication failed');
      return;
    }

    const connection: GatewayConnection = {
      socket,
      connectionId,
      user: auth.user,
      active: true,
      sequences: new Map(),
      durableSequences: new Map(),
      listeners: [],
      recoveryGate: {
        active: true,
        awaitingCommand: true,
        cursors: new Map(),
        boundaries: new Map(),
        authorizedStreams: new Set(),
        buffered: [],
      },
      recoveryInProgress: false,
      nextBufferedEventOrder: 0,
    };
    this.connections.set(connectionId, connection);
    this.subscribeToEvents(connection);
    socket.on('message', (...args: unknown[]) => this.handleMessage(connection, args[0], args[1] === true));
    socket.on('close', () => this.unregister(connection));
    socket.on('error', () => this.unregister(connection));
    this.sendEvent(connection, 'connection:ack', {
      connectionId,
      sessionId: auth.user.sessionId,
      deviceId: auth.user.deviceId,
      serverTime: new Date().toISOString(),
      heartbeatIntervalMs: 30000,
    });
  }

  private subscribeToEvents(connection: GatewayConnection): void {
    for (const [internalEvent, eventType] of Object.entries(eventMap)) {
      const event = `socket:${connection.connectionId}:${internalEvent}`;
      const listener = (payload: unknown) => {
        const canonical = this.realtime.getReplayMetadata(payload);
        const normalized = this.normalizePayload(eventType, payload);
        if (normalized !== undefined) this.sendLiveEvent(connection, eventType, normalized, canonical);
      };
      this.realtime.on(event, listener);
      connection.listeners.push({ event, listener });
    }
  }

  private handleMessage(connection: GatewayConnection, raw: unknown, isBinary: boolean): void {
    const validation = validateRealtimeFrame(raw, isBinary, {
      connectionId: connection.connectionId,
      sessionId: connection.user.sessionId,
      deviceId: connection.user.deviceId,
    });
    if (validation.valid === false) {
      this.sendError(connection, validation.code, validation.message, false);
      return;
    }
    const command = validation.command;
    if (command.commandType !== 'recovery:resume') this.releasePendingRecovery(connection);
    if (command.commandType === 'recovery:resume') {
      if (connection.recoveryInProgress) {
        this.sendError(connection, 'RATE_LIMITED', 'Recovery is already in progress.', true, command.correlationId);
        return;
      }
      const gate = this.beginRecovery(connection, command.payload.cursors, command.correlationId);
      connection.recoveryInProgress = true;
      void this.routeCommandWithUnavailableError(connection, command, 'Recovery could not be completed.', () => this.abortRecoveryGate(connection, gate))
        .finally(() => { connection.recoveryInProgress = false; });
      return;
    }
    if (command.commandType === 'room:subscribe' || command.commandType === 'room:join') {
      void this.routeCommandWithUnavailableError(connection, command, 'Room operation could not be completed.');
      return;
    }
    void this.routeCommand(connection, command);
  }

  private async routeCommand(connection: GatewayConnection, command: RealtimeCommand): Promise<void> {
    if (!this.isConnectionActive(connection)) return;
    switch (command.commandType) {
      case 'heartbeat': {
        const result = this.realtime.handleHeartbeat(connection.connectionId, {
          sessionId: connection.user.sessionId,
          deviceId: connection.user.deviceId,
        });
        if (!result.accepted) {
          this.sendError(connection, result.reason === 'session_invalid' ? 'SESSION_REVOKED' : 'RATE_LIMITED', 'Heartbeat rejected.', result.reason !== 'session_invalid');
          return;
        }
        this.sendEvent(connection, 'heartbeat:ack', {
          serverTime: result.serverTime,
          nextHeartbeatAfterMs: result.nextHeartbeatAfterMs,
        }, command.correlationId);
        return;
      }
      case 'room:subscribe': {
        const result = command.payload.roomType === 'conversation'
          ? this.realtime.subscribeToConversationRoom(connection.connectionId, command.payload.roomId)
          : await this.realtime.subscribeToVoiceRoom(connection.connectionId, command.payload.roomId);
        if (!result.success) {
          this.sendError(connection, 'UNAUTHORIZED', result.error || 'Room subscription denied.', false, command.correlationId);
          return;
        }
        this.sendAck(connection, command.correlationId, true);
        return;
      }
      case 'room:join': {
        const result = await this.realtime.subscribeToVoiceRoom(connection.connectionId, command.payload.roomId);
        if (!result.success) {
          this.sendError(connection, 'UNAUTHORIZED', result.error || 'Room join denied.', false, command.correlationId);
          return;
        }
        this.sendAck(connection, command.correlationId, true);
        return;
      }
      case 'room:leave':
        this.realtime.unsubscribeFromVoiceRoom(connection.connectionId, command.payload.roomId);
        this.sendAck(connection, command.correlationId, true);
        return;
      case 'call:signal': {
        const result = await this.calls.relaySignal(connection.user.userId, {
          ...command.payload,
          correlationId: command.correlationId,
          idempotencyKey: command.idempotencyKey,
        });
        if (!result.success) {
          this.sendError(connection, 'UNAUTHORIZED', result.error || 'Call signal denied.', false, command.correlationId);
          return;
        }
        this.sendAck(connection, command.correlationId, true);
        return;
      }
      case 'recovery:resume': {
        const gate = connection.recoveryGate;
        if (!gate || !this.isRecoveryActive(connection, gate)) return;
        const cursors = gate
          ? [...gate.cursors].map(([streamId, sequence]) => ({ streamId, sequence }))
          : command.payload.cursors;
        const replay = await this.replay(connection, cursors, gate);
        if (!this.isRecoveryActive(connection, gate)) return;
        for (const event of replay.events) {
          this.sendEvent(connection, event.eventType, event.payload, command.correlationId, event);
        }
        gate.snapshotBoundaryOrder = connection.nextBufferedEventOrder;
        const snapshot = await this.recoverySnapshots.getSnapshot(
          connection.user,
          connection.connectionId,
          command.payload.clientGeneration,
          command.correlationId,
        );
        if (!this.isRecoveryActive(connection, gate)) return;
        this.sendEvent(connection, 'recovery:snapshot', {
          ...snapshot,
          transientEventsRestored: replay.succeeded,
          ...(replay.results.length > 0 ? { recoveryResults: replay.results } : {}),
        } as unknown as Record<string, unknown>, command.correlationId);
        this.completeRecovery(connection, gate, replay, snapshot);
        return;
      }
      case 'connection:reauthenticate':
        this.sendError(connection, 'AUTHENTICATION_FAILED', 'Reauthentication is not implemented in C2.4.', false, command.correlationId);
        return;
      default:
        this.sendError(connection, 'INVALID_COMMAND', 'Unknown command.', false);
    }
  }

  private sendEvent(connection: GatewayConnection, eventType: string, payload: Record<string, unknown>, correlationId?: string, canonical?: CanonicalRealtimeEvent): void {
    if (!this.isConnectionActive(connection)) return;
    const streamId = canonical?.streamId || this.streamFor(connection, payload, eventType);
    if (canonical) {
      const lastSequence = connection.durableSequences.get(streamId) || 0;
      if (canonical.sequence <= lastSequence) return;
      connection.durableSequences.set(streamId, canonical.sequence);
    }
    const sequence = canonical?.sequence || (connection.sequences.get(streamId) || 0) + 1;
    if (!canonical) connection.sequences.set(streamId, sequence);
    const envelope = {
      version: REALTIME_PROTOCOL_VERSION,
      eventId: canonical?.eventId || `evt_${randomUUID()}`,
      eventType,
      occurredAt: canonical?.occurredAt || new Date().toISOString(),
      streamId,
      sequence,
      correlationId,
      connectionId: connection.connectionId,
      sessionId: connection.user.sessionId,
      deviceId: connection.user.deviceId,
      ...(payload.roomId ? { roomId: payload.roomId } : {}),
      payload,
    } as RealtimeEventEnvelopeUnion;
    connection.socket.send(JSON.stringify(envelope));
  }

  private sendLiveEvent(connection: GatewayConnection, eventType: string, payload: Record<string, unknown>, canonical?: CanonicalRealtimeEvent): void {
    if (!this.isConnectionActive(connection)) return;
    const gate = connection.recoveryGate;
    const streamId = canonical?.streamId || this.recoveryStreamFor(payload);
    if (gate?.active && streamId && (gate.awaitingCommand || gate.cursors.has(streamId))) {
      if (gate.buffered.length >= MAX_RECOVERY_BUFFERED_EVENTS) {
        this.failRecoveryBuffer(connection, gate);
        return;
      }
      gate.buffered.push({ streamId, eventType, payload, canonical, order: connection.nextBufferedEventOrder++ });
      return;
    }
    this.sendEvent(connection, eventType, payload, undefined, canonical);
  }

  private beginRecovery(connection: GatewayConnection, cursors: RecoveryResumeCommandPayload['cursors'], correlationId: string): RecoveryGate {
    const gate = connection.recoveryGate || {
      active: true,
      awaitingCommand: false,
      cursors: new Map<RealtimeStreamId, number>(),
      boundaries: new Map<RealtimeStreamId, bigint>(),
      authorizedStreams: new Set<RealtimeStreamId>(),
      buffered: [],
    };
    gate.active = true;
    gate.awaitingCommand = false;
    gate.correlationId = correlationId;
    for (const cursor of cursors) {
      if (cursor.streamId.startsWith('call:') || cursor.streamId.startsWith('voice-room:')) {
        gate.cursors.set(cursor.streamId, cursor.sequence);
      }
    }
    gate.boundaries.clear();
    gate.authorizedStreams.clear();
    const uncoveredEvents = gate.buffered.filter((event) => !gate.cursors.has(event.streamId));
    gate.buffered = gate.buffered.filter((event) => gate.cursors.has(event.streamId));
    for (const event of uncoveredEvents.sort((left, right) => left.order - right.order)) {
      this.sendEvent(connection, event.eventType, event.payload, undefined, event.canonical);
    }
    connection.recoveryGate = gate;
    return gate;
  }

  private completeRecovery(
    connection: GatewayConnection,
    gate: RecoveryGate,
    replay: {
      boundaries: Map<RealtimeStreamId, bigint>;
      authorizedStreams: Set<RealtimeStreamId>;
    },
    snapshot: Awaited<ReturnType<RecoverySnapshotProvider['getSnapshot']>>,
  ): void {
    if (!this.isRecoveryActive(connection, gate)) return;

    const buffered = gate.buffered.filter((event) => {
      if (!gate.cursors.has(event.streamId)) return true;
      const boundary = replay.boundaries.get(event.streamId);
      if (!replay.authorizedStreams.has(event.streamId) || boundary === undefined) return false;
      if (event.canonical) return BigInt(event.canonical.sequence) > boundary;
      return !this.isRoomStateEvent(event.eventType)
        || !this.snapshotContainsRoom(snapshot, event.streamId)
        || event.order >= (gate.snapshotBoundaryOrder ?? Number.MAX_SAFE_INTEGER);
    });
    gate.active = false;
    gate.buffered.length = 0;
    connection.recoveryGate = undefined;
    for (const [streamId, boundary] of replay.boundaries) {
      if (replay.authorizedStreams.has(streamId) && boundary <= BigInt(Number.MAX_SAFE_INTEGER)) {
        connection.durableSequences.set(streamId, Number(boundary));
      }
    }
    for (const event of this.orderBufferedEvents(buffered)) {
      this.sendEvent(connection, event.eventType, event.payload, undefined, event.canonical);
    }
  }

  private releasePendingRecovery(connection: GatewayConnection): void {
    const gate = connection.recoveryGate;
    if (!gate?.active || !gate.awaitingCommand) return;
    const buffered = this.orderBufferedEvents(gate.buffered);
    gate.active = false;
    gate.buffered.length = 0;
    connection.recoveryGate = undefined;
    for (const event of buffered) {
      this.sendEvent(connection, event.eventType, event.payload, undefined, event.canonical);
    }
  }

  private orderBufferedEvents(events: BufferedRecoveryEvent[]): BufferedRecoveryEvent[] {
    const successors = new Map<BufferedRecoveryEvent, Set<BufferedRecoveryEvent>>();
    const incomingEdges = new Map<BufferedRecoveryEvent, number>();
    for (const event of events) {
      successors.set(event, new Set());
      incomingEdges.set(event, 0);
    }

    const addConstraint = (before: BufferedRecoveryEvent, after: BufferedRecoveryEvent): void => {
      const nextEvents = successors.get(before);
      const incoming = incomingEdges.get(after);
      if (!nextEvents || incoming === undefined || nextEvents.has(after)) return;
      nextEvents.add(after);
      incomingEdges.set(after, incoming + 1);
    };

    const canonicalByStream = new Map<RealtimeStreamId, Array<{ event: BufferedRecoveryEvent; sequence: number }>>();
    for (const event of events) {
      if (!event.canonical) continue;
      const streamEvents = canonicalByStream.get(event.streamId) || [];
      streamEvents.push({ event, sequence: event.canonical.sequence });
      canonicalByStream.set(event.streamId, streamEvents);
    }
    for (const streamEvents of canonicalByStream.values()) {
      streamEvents.sort((left, right) => left.sequence - right.sequence);
      for (let index = 1; index < streamEvents.length; index += 1) {
        addConstraint(streamEvents[index - 1].event, streamEvents[index].event);
      }
    }

    const transientEvents = events.filter((event) => !event.canonical).sort((left, right) => left.order - right.order);
    for (let index = 1; index < transientEvents.length; index += 1) {
      addConstraint(transientEvents[index - 1], transientEvents[index]);
    }

    const ready = events.filter((event) => incomingEdges.get(event) === 0);
    const ordered: BufferedRecoveryEvent[] = [];
    while (ready.length > 0) {
      ready.sort((left, right) => left.order - right.order);
      const event = ready.shift();
      if (!event) continue;
      ordered.push(event);
      for (const next of successors.get(event) || []) {
        const remaining = incomingEdges.get(next);
        if (remaining === undefined) continue;
        incomingEdges.set(next, remaining - 1);
        if (remaining === 1) ready.push(next);
      }
    }
    return ordered;
  }

  private isRoomStateEvent(eventType: string): boolean {
    return eventType === 'room:state'
      || eventType === 'room:participant-updated'
      || eventType === 'room:left'
      || eventType === 'room:terminated';
  }

  private snapshotContainsRoom(
    snapshot: Awaited<ReturnType<RecoverySnapshotProvider['getSnapshot']>>,
    streamId: RealtimeStreamId,
  ): boolean {
    return snapshot.rooms.roomStates?.some((state) =>
      state.roomType === 'voice-room' && state.roomId === streamId,
    ) ?? false;
  }

  private recoveryStreamFor(payload: Record<string, unknown>): RealtimeStreamId | undefined {
    if (typeof payload.callId === 'string') return `call:${payload.callId}`;
    if (typeof payload.roomId === 'string') return `voice-room:${payload.roomId}`;
    if (payload.room && typeof payload.room === 'object' && payload.room !== null && 'id' in payload.room && typeof payload.room.id === 'string') {
      return `voice-room:${payload.room.id}`;
    }
    if (payload.participant && typeof payload.participant === 'object' && payload.participant !== null && 'roomId' in payload.participant && typeof payload.participant.roomId === 'string') {
      return `voice-room:${payload.participant.roomId}`;
    }
    return undefined;
  }

  private abortRecoveryGate(connection: GatewayConnection, gate: RecoveryGate): void {
    this.invalidateRecoveryGate(connection, gate);
  }

  private invalidateRecoveryGate(connection: GatewayConnection, gate?: RecoveryGate): void {
    if (!gate) return;
    gate.active = false;
    gate.buffered.length = 0;
    if (connection.recoveryGate === gate) connection.recoveryGate = undefined;
  }

  private failRecoveryBuffer(connection: GatewayConnection, gate: RecoveryGate): void {
    if (!this.isRecoveryActive(connection, gate)) return;
    this.sendError(
      connection,
      'SERVER_UNAVAILABLE',
      'Recovery buffer capacity exceeded; reconnect to recover.',
      true,
      gate.correlationId || 'connection',
    );
    this.unregister(connection);
    connection.socket.close(1013, 'Recovery buffer capacity exceeded');
  }

  private isConnectionActive(connection: GatewayConnection): boolean {
    return connection.active && this.connections.get(connection.connectionId) === connection;
  }

  private isRecoveryActive(connection: GatewayConnection, gate: RecoveryGate): boolean {
    return this.isConnectionActive(connection) && gate.active && connection.recoveryGate === gate;
  }

  private routeCommandWithUnavailableError(
    connection: GatewayConnection,
    command: RealtimeCommand,
    message: string,
    onFailure?: () => void,
  ): Promise<void> {
    return this.routeCommand(connection, command).catch(() => {
      if (!this.isConnectionActive(connection)) return;
      onFailure?.();
      if (!this.isConnectionActive(connection)) return;
      try {
        this.sendError(connection, 'SERVER_UNAVAILABLE', message, true, command.correlationId);
      } catch {
        // The connection may have closed while the command was running.
      }
    });
  }

  private async replay(
    connection: GatewayConnection,
    cursors: RecoveryResumeCommandPayload['cursors'],
    gate?: RecoveryGate,
  ): Promise<{
    succeeded: boolean;
    events: CanonicalRealtimeEvent[];
    results: Array<{ kind: 'cursor_expired' | 'sequence_gap'; cursor: { streamId: RealtimeStreamId; sequence: number }; reconciliationRequired: true }>;
    boundaries: Map<RealtimeStreamId, bigint>;
    authorizedStreams: Set<RealtimeStreamId>;
  }> {
    const supportedCursors = cursors.filter((cursor) => cursor.streamId.startsWith('call:') || cursor.streamId.startsWith('voice-room:'));
    const boundaries = gate?.boundaries || new Map<RealtimeStreamId, bigint>();
    const authorizedStreams = gate?.authorizedStreams || new Set<RealtimeStreamId>();
    if (supportedCursors.length === 0) return { succeeded: false, events: [], results: [], boundaries, authorizedStreams };

    const events: CanonicalRealtimeEvent[] = [];
    const results: Array<{ kind: 'cursor_expired' | 'sequence_gap'; cursor: { streamId: RealtimeStreamId; sequence: number }; reconciliationRequired: true }> = [];
    for (const cursor of supportedCursors) {
      if (gate && !this.isRecoveryActive(connection, gate)) return { succeeded: false, events: [], results: [], boundaries, authorizedStreams };
      const authorized = await this.isReplayAuthorized(connection, cursor.streamId);
      if (gate && !this.isRecoveryActive(connection, gate)) return { succeeded: false, events: [], results: [], boundaries, authorizedStreams };
      if (!authorized) {
        authorizedStreams.clear();
        return { succeeded: false, events: [], results: [], boundaries, authorizedStreams };
      }
      authorizedStreams.add(cursor.streamId);
      const highWaterMark = await this.getJournal().getStreamHighWaterMark(cursor.streamId);
      if (gate && !this.isRecoveryActive(connection, gate)) return { succeeded: false, events: [], results: [], boundaries, authorizedStreams };
      boundaries.set(cursor.streamId, highWaterMark);
      if (!Number.isSafeInteger(cursor.sequence) || cursor.sequence < 0) {
        results.push({ kind: 'sequence_gap', cursor, reconciliationRequired: true });
        continue;
      }
      const result = await this.getJournal().replayAfterCursor(cursor.streamId, BigInt(cursor.sequence), highWaterMark);
      if (gate && !this.isRecoveryActive(connection, gate)) return { succeeded: false, events: [], results: [], boundaries, authorizedStreams };
      if (result.kind !== 'replayed') {
        results.push({ kind: result.kind, cursor, reconciliationRequired: true });
        continue;
      }
      for (const event of result.events) {
        if (event.sequence > BigInt(Number.MAX_SAFE_INTEGER)) {
          results.push({ kind: 'sequence_gap', cursor, reconciliationRequired: true });
          break;
        }
        events.push({
          eventId: event.eventId,
          eventType: event.eventType as CanonicalRealtimeEvent['eventType'],
          occurredAt: event.occurredAt,
          streamId: event.streamId as RealtimeStreamId,
          sequence: Number(event.sequence),
          payload: event.payload,
        });
      }
    }
    if (results.length > 0) return { succeeded: false, events: [], results, boundaries, authorizedStreams };
    return { succeeded: true, events, results, boundaries, authorizedStreams };
  }

  private async isReplayAuthorized(connection: GatewayConnection, streamId: RealtimeStreamId): Promise<boolean> {
    if (streamId.startsWith('voice-room:')) {
      return this.realtime.canReplayVoiceRoom(connection.user.userId, streamId.slice('voice-room:'.length));
    }
    const callId = streamId.slice('call:'.length);
    const result = await this.calls.getCallSession(connection.user.userId, callId);
    if (!result.success && (result.statusCode ?? 500) >= 500) {
      throw new Error(result.error || 'Call replay authorization failed.');
    }
    return result.success;
  }

  private getJournal(): PostgresRealtimeEventJournalRepository {
    this.journal ||= new PostgresRealtimeEventJournalRepository();
    return this.journal;
  }

  private sendAck(connection: GatewayConnection, correlationId: string, success: true): void {
    if (!this.isConnectionActive(connection)) return;
    const acknowledgement: RealtimeAcknowledgement = { version: REALTIME_PROTOCOL_VERSION, correlationId, success };
    connection.socket.send(JSON.stringify(acknowledgement));
  }

  private sendError(connection: GatewayConnection, code: RealtimeErrorCode, message: string, retryable: boolean, correlationId = 'connection'): void {
    if (!this.isConnectionActive(connection)) return;
    const acknowledgement: RealtimeAcknowledgement = {
      version: REALTIME_PROTOCOL_VERSION,
      correlationId,
      success: false,
      error: { code, message, retryable },
    };
    connection.socket.send(JSON.stringify(acknowledgement));
  }

  private streamFor(connection: GatewayConnection, payload: Record<string, unknown>, eventType?: string): RealtimeStreamId {
    if (eventType?.startsWith('call:') || eventType?.startsWith('room:')) return `user:${connection.user.userId}`;
    if (typeof payload.callId === 'string') return `call:${payload.callId}`;
    if (typeof payload.roomId === 'string') return `voice-room:${payload.roomId}`;
    if (payload.room && typeof payload.room === 'object' && payload.room !== null && 'id' in payload.room && typeof payload.room.id === 'string') {
      return `voice-room:${payload.room.id}`;
    }
    if (typeof payload.conversationId === 'string') return `conversation:${payload.conversationId}`;
    return `user:${connection.user.userId}`;
  }

  private normalizePayload(eventType: string, payload: unknown): Record<string, unknown> | undefined {
    if (!payload || typeof payload !== 'object') return undefined;
    if (eventType === 'room:state' && 'room' in payload && payload.room && typeof payload.room === 'object' && 'id' in payload.room) {
      return { ...(payload as Record<string, unknown>), roomId: payload.room.id };
    }
    if (eventType === 'room:left' && 'roomId' in payload) return payload as Record<string, unknown>;
    if (eventType === 'room:terminated' && 'roomId' in payload) return payload as Record<string, unknown>;
    return payload as Record<string, unknown>;
  }

  private unregister(connection: GatewayConnection): void {
    if (!this.connections.delete(connection.connectionId)) {
      connection.active = false;
      connection.recoveryInProgress = false;
      this.invalidateRecoveryGate(connection, connection.recoveryGate);
      return;
    }
    connection.active = false;
    connection.recoveryInProgress = false;
    this.invalidateRecoveryGate(connection, connection.recoveryGate);
    for (const item of connection.listeners) this.realtime.off(item.event, item.listener);
    this.realtime.handleDisconnect(connection.connectionId);
  }

  private authorization(request: IncomingMessage): string | undefined {
    const value = request.headers.authorization;
    return Array.isArray(value) ? value[0] : value;
  }
}