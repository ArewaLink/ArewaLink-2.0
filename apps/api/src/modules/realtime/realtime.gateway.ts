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
  sequences: Map<RealtimeStreamId, number>;
  listeners: Array<{ event: string; listener: (payload: unknown) => void }>;
}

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

  constructor(
    private readonly realtime = RealtimeService.getInstance(),
    private readonly calls = CallsService.getInstance(),
    private readonly recoverySnapshots = new RecoverySnapshotProvider(realtime, calls),
  ) {}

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
      sequences: new Map(),
      listeners: [],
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
        if (normalized !== undefined) this.sendEvent(connection, eventType, normalized, undefined, canonical);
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
    void this.routeCommand(connection, validation.command);
  }

  private async routeCommand(connection: GatewayConnection, command: RealtimeCommand): Promise<void> {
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
          : this.realtime.subscribeToVoiceRoom(connection.connectionId, command.payload.roomId);
        if (!result.success) {
          this.sendError(connection, 'UNAUTHORIZED', result.error || 'Room subscription denied.', false, command.correlationId);
          return;
        }
        this.sendAck(connection, command.correlationId, true);
        return;
      }
      case 'room:join': {
        const result = this.realtime.subscribeToVoiceRoom(connection.connectionId, command.payload.roomId);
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
        const replay = await this.replay(connection, command.payload.cursors);
        for (const event of replay.events) {
          this.sendEvent(connection, event.eventType, event.payload, command.correlationId, event);
        }
        const snapshot = this.recoverySnapshots.getSnapshot(
          connection.user,
          connection.connectionId,
          command.payload.clientGeneration,
          command.correlationId,
        );
        this.sendEvent(connection, 'recovery:snapshot', {
          ...snapshot,
          transientEventsRestored: replay.succeeded,
          ...(replay.results.length > 0 ? { recoveryResults: replay.results } : {}),
        } as unknown as Record<string, unknown>, command.correlationId);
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
    const streamId = canonical?.streamId || this.streamFor(connection, payload);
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

  private async replay(
    connection: GatewayConnection,
    cursors: RecoveryResumeCommandPayload['cursors'],
  ): Promise<{ succeeded: boolean; events: CanonicalRealtimeEvent[]; results: Array<{ kind: 'cursor_expired' | 'sequence_gap'; cursor: { streamId: RealtimeStreamId; sequence: number }; reconciliationRequired: true }> }> {
    const supportedCursors = cursors.filter((cursor) => cursor.streamId.startsWith('call:') || cursor.streamId.startsWith('voice-room:'));
    if (supportedCursors.length === 0) return { succeeded: false, events: [], results: [] };

    const history = this.realtime.getEventHistory();
    const events: CanonicalRealtimeEvent[] = [];
    const results: Array<{ kind: 'cursor_expired' | 'sequence_gap'; cursor: { streamId: RealtimeStreamId; sequence: number }; reconciliationRequired: true }> = [];
    for (const cursor of supportedCursors) {
      if (!(await this.isReplayAuthorized(connection, cursor.streamId))) return { succeeded: false, events: [], results: [] };
      const result = history.replay(cursor);
      if (result.kind === 'replayed') events.push(...result.events);
      else results.push(result);
    }
    if (results.length > 0) return { succeeded: false, events: [], results };
    return { succeeded: true, events, results };
  }

  private async isReplayAuthorized(connection: GatewayConnection, streamId: RealtimeStreamId): Promise<boolean> {
    if (streamId.startsWith('voice-room:')) return this.realtime.isSocketSubscribed(connection.connectionId, streamId);
    const callId = streamId.slice('call:'.length);
    return (await this.calls.getCallSession(connection.user.userId, callId)).success;
  }

  private sendAck(connection: GatewayConnection, correlationId: string, success: true): void {
    const acknowledgement: RealtimeAcknowledgement = { version: REALTIME_PROTOCOL_VERSION, correlationId, success };
    connection.socket.send(JSON.stringify(acknowledgement));
  }

  private sendError(connection: GatewayConnection, code: RealtimeErrorCode, message: string, retryable: boolean, correlationId = 'connection'): void {
    const acknowledgement: RealtimeAcknowledgement = {
      version: REALTIME_PROTOCOL_VERSION,
      correlationId,
      success: false,
      error: { code, message, retryable },
    };
    connection.socket.send(JSON.stringify(acknowledgement));
  }

  private streamFor(connection: GatewayConnection, payload: Record<string, unknown>): RealtimeStreamId {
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
    if (!this.connections.delete(connection.connectionId)) return;
    for (const item of connection.listeners) this.realtime.off(item.event, item.listener);
    this.realtime.handleDisconnect(connection.connectionId);
  }

  private authorization(request: IncomingMessage): string | undefined {
    const value = request.headers.authorization;
    return Array.isArray(value) ? value[0] : value;
  }
}