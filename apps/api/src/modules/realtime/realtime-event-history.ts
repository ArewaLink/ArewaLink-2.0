import { randomUUID } from 'node:crypto';
import type {
  RecoveryResult,
  RealtimeCursor,
  RealtimeEventType,
  RealtimeStreamId,
} from '../../../../../packages/shared-types/src/realtime-transport.ts';

export interface CanonicalRealtimeEvent {
  eventId: string;
  eventType: RealtimeEventType;
  occurredAt: string;
  streamId: RealtimeStreamId;
  sequence: number;
  payload: Record<string, unknown>;
}

export type EventHistoryReplayResult =
  | { kind: 'replayed'; cursor: RealtimeCursor; events: CanonicalRealtimeEvent[] }
  | { kind: 'cursor_expired'; cursor: RealtimeCursor; reconciliationRequired: true }
  | { kind: 'sequence_gap'; cursor: RealtimeCursor; reconciliationRequired: true };

const replayableEventTypes: Record<string, RealtimeEventType> = {
  'call:incoming': 'call:incoming',
  'call:ringing': 'call:ringing',
  'call:accepted': 'call:accepted',
  'call:connecting': 'call:connecting',
  'call:connected': 'call:connected',
  'call:ended': 'call:ended',
  'call:busy': 'call:busy',
  'call:timeout': 'call:timeout',
  'voice-room:state': 'room:state',
  'voice-room:participant_joined': 'room:participant-updated',
  'voice-room:participant_left': 'room:left',
  'voice-room:participant_state_changed': 'room:participant-updated',
  'voice-room:participant_muted': 'room:participant-updated',
  'voice-room:participant_removed': 'room:participant-updated',
  'voice-room:ended': 'room:terminated',
};

export class RealtimeEventHistory {
  private readonly events = new Map<RealtimeStreamId, CanonicalRealtimeEvent[]>();
  private readonly sequences = new Map<RealtimeStreamId, number>();

  constructor(private readonly maxEventsPerStream = 256) {}

  public record(internalEventType: string, payload: Record<string, unknown>): CanonicalRealtimeEvent | undefined {
    const eventType = replayableEventTypes[internalEventType];
    if (!eventType) return undefined;

    const normalizedPayload = this.normalizePayload(eventType, payload);
    const streamId = this.streamFor(eventType, normalizedPayload);
    if (!streamId) return undefined;

    const event: CanonicalRealtimeEvent = {
      eventId: `evt_${randomUUID()}`,
      eventType,
      occurredAt: new Date().toISOString(),
      streamId,
      sequence: (this.sequences.get(streamId) || 0) + 1,
      payload: normalizedPayload,
    };
    this.sequences.set(streamId, event.sequence);
    const history = this.events.get(streamId) || [];
    history.push(event);
    if (history.length > this.maxEventsPerStream) history.splice(0, history.length - this.maxEventsPerStream);
    this.events.set(streamId, history);
    return event;
  }

  public replay(cursor: RealtimeCursor): EventHistoryReplayResult {
    const history = this.events.get(cursor.streamId) || [];
    const first = history[0];
    const last = history[history.length - 1];
    if (!first || cursor.sequence < first.sequence - 1) {
      return { kind: 'cursor_expired', cursor, reconciliationRequired: true };
    }
    if (last && cursor.sequence > last.sequence) {
      return { kind: 'sequence_gap', cursor, reconciliationRequired: true };
    }

    const expectedSequence = cursor.sequence + 1;
    const events = history.filter((event) => event.sequence >= expectedSequence);
    for (let index = 0; index < events.length; index += 1) {
      if (events[index].sequence !== expectedSequence + index) {
        return { kind: 'sequence_gap', cursor, reconciliationRequired: true };
      }
    }
    return { kind: 'replayed', cursor, events };
  }

  public removeForTesting(streamId: RealtimeStreamId, sequence: number): void {
    const history = this.events.get(streamId);
    if (!history) return;
    this.events.set(streamId, history.filter((event) => event.sequence !== sequence));
  }

  private normalizePayload(eventType: RealtimeEventType, payload: Record<string, unknown>): Record<string, unknown> {
    if (eventType === 'room:state' && payload.room && typeof payload.room === 'object' && 'id' in payload.room) {
      return { ...payload, roomId: payload.room.id };
    }
    return { ...payload };
  }

  private streamFor(eventType: RealtimeEventType, payload: Record<string, unknown>): RealtimeStreamId | undefined {
    if (eventType.startsWith('call:') && typeof payload.callId === 'string') return `call:${payload.callId}`;
    if (eventType.startsWith('room:') && typeof payload.roomId === 'string') return `voice-room:${payload.roomId}`;
    if (eventType.startsWith('room:') && payload.participant && typeof payload.participant === 'object' && 'roomId' in payload.participant && typeof payload.participant.roomId === 'string') return `voice-room:${payload.participant.roomId}`;
    return undefined;
  }
}

export type ReplayFailure = Extract<RecoveryResult, { kind: 'cursor_expired' | 'sequence_gap' }>;