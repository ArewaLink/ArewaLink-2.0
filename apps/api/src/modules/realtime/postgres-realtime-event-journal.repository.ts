import { randomUUID } from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';

export type DurableJournalScopeType =
  | 'user'
  | 'account'
  | 'conversation'
  | 'call'
  | 'voice_room'
  | 'participant'
  | 'system';

export interface DurableRealtimeEventInput {
  eventId?: string;
  streamId: string;
  eventType: string;
  occurredAt?: string;
  actorUserId?: string | null;
  targetAccountId?: string | null;
  scopeType?: DurableJournalScopeType | string | null;
  scopeId?: string | null;
  payload: Record<string, unknown>;
  retentionExpiresAt?: string | null;
}

export interface DurableRealtimeEventRecord {
  id: string;
  eventId: string;
  streamId: string;
  sequence: bigint;
  eventType: string;
  occurredAt: string;
  actorUserId: string | null;
  targetAccountId: string | null;
  scopeType: DurableJournalScopeType;
  scopeId: string | null;
  payload: Record<string, unknown>;
  retentionExpiresAt: string | null;
  createdAt: string;
}

export type DurableJournalReplayResult =
  | { kind: 'replayed'; cursor: { streamId: string; sequence: bigint }; events: DurableRealtimeEventRecord[] }
  | { kind: 'cursor_expired'; cursor: { streamId: string; sequence: bigint }; reconciliationRequired: true }
  | { kind: 'sequence_gap'; cursor: { streamId: string; sequence: bigint }; reconciliationRequired: true };

interface JournalRow {
  id: string;
  event_id: string;
  stream_id: string;
  stream_sequence: string;
  event_type: string;
  occurred_at: string;
  actor_user_id: string | null;
  target_account_id: string | null;
  scope_type: string;
  scope_id: string | null;
  payload: Record<string, unknown>;
  retention_expires_at: string | null;
  created_at: string;
}

export class PostgresRealtimeEventJournalRepository {
  constructor(private readonly pool: Pool | PoolClient = getDatabasePool()) {}

  public async appendEvent(
    input: DurableRealtimeEventInput,
    client: Pool | PoolClient = this.pool,
  ): Promise<DurableRealtimeEventRecord> {
    const txClient = client instanceof Pool ? await this.beginTransaction(client) : client;
    try {
      const record = await this.appendEventInternal(input, txClient);
      if (client instanceof Pool) {
        await txClient.query('COMMIT');
      }
      return record;
    } catch (error) {
      if (client instanceof Pool) {
        await txClient.query('ROLLBACK').catch(() => undefined);
      }
      throw error;
    } finally {
      if (client instanceof Pool && 'release' in txClient && typeof txClient.release === 'function') {
        txClient.release();
      }
    }
  }

  public async allocateConcurrentSequences(
    entries: DurableRealtimeEventInput[],
    client: Pool | PoolClient = this.pool,
  ): Promise<DurableRealtimeEventRecord[]> {
    if (entries.length === 0) return [];
    const txClient = client instanceof Pool ? await this.beginTransaction(client) : client;
    try {
      const records: DurableRealtimeEventRecord[] = [];
      for (const entry of entries) {
        records.push(await this.appendEventInternal(entry, txClient));
      }
      if (client instanceof Pool) {
        await txClient.query('COMMIT');
      }
      return records;
    } catch (error) {
      if (client instanceof Pool) {
        await txClient.query('ROLLBACK').catch(() => undefined);
      }
      throw error;
    } finally {
      if (client instanceof Pool && 'release' in txClient && typeof txClient.release === 'function') {
        txClient.release();
      }
    }
  }

  public async replayAfterCursor(
    streamId: string,
    cursorSequence: bigint | number | string,
    replayThroughSequence?: bigint | number | string,
  ): Promise<DurableJournalReplayResult> {
    const safeStreamId = String(streamId);
    const cursor = normalizeBigInt(cursorSequence);
    const highWater = replayThroughSequence === undefined
      ? await this.getStreamHighWaterMark(safeStreamId)
      : normalizeBigInt(replayThroughSequence);
    const earliest = await this.getEarliestRetainedSequence(safeStreamId);

    if (cursor > highWater) {
      return { kind: 'sequence_gap', cursor: { streamId: safeStreamId, sequence: cursor }, reconciliationRequired: true };
    }
    if (earliest !== null && cursor < earliest - 1n) {
      return { kind: 'cursor_expired', cursor: { streamId: safeStreamId, sequence: cursor }, reconciliationRequired: true };
    }
    if (earliest === null && cursor < highWater) {
      return { kind: 'cursor_expired', cursor: { streamId: safeStreamId, sequence: cursor }, reconciliationRequired: true };
    }
    if (cursor === highWater) {
      return { kind: 'replayed', cursor: { streamId: safeStreamId, sequence: cursor }, events: [] };
    }

    const result = await this.pool.query<JournalRow>(
      'SELECT id, event_id, stream_id, stream_sequence, event_type, occurred_at, actor_user_id, target_account_id, scope_type, scope_id, payload, retention_expires_at, created_at FROM realtime_event_journal WHERE stream_id = $1 AND stream_sequence > $2 AND stream_sequence <= $3 AND (retention_expires_at IS NULL OR retention_expires_at > CURRENT_TIMESTAMP) ORDER BY stream_sequence ASC',
      [safeStreamId, cursor.toString(), highWater.toString()],
    );

    const events = result.rows.map(mapRow);
    let expectedSequence = cursor + 1n;
    for (const event of events) {
      if (event.sequence !== expectedSequence) {
        return { kind: 'sequence_gap', cursor: { streamId: safeStreamId, sequence: cursor }, reconciliationRequired: true };
      }
      expectedSequence += 1n;
    }
    if (expectedSequence - 1n < highWater) {
      return { kind: 'sequence_gap', cursor: { streamId: safeStreamId, sequence: cursor }, reconciliationRequired: true };
    }

    return { kind: 'replayed', cursor: { streamId: safeStreamId, sequence: cursor }, events };
  }

  public async getStreamHighWaterMark(streamId: string): Promise<bigint> {
    const safeStreamId = String(streamId);
    const counterResult = await this.pool.query<{ current_sequence: string | null }>(
      'SELECT current_sequence FROM realtime_event_stream_counters WHERE stream_id = $1',
      [safeStreamId],
    );
    if (counterResult.rows[0]?.current_sequence !== undefined && counterResult.rows[0]?.current_sequence !== null) {
      return normalizeBigInt(counterResult.rows[0].current_sequence);
    }
    const journalResult = await this.pool.query<{ max_sequence: string | null }>(
      'SELECT MAX(stream_sequence) AS max_sequence FROM realtime_event_journal WHERE stream_id = $1',
      [safeStreamId],
    );
    return journalResult.rows[0]?.max_sequence ? normalizeBigInt(journalResult.rows[0].max_sequence) : 0n;
  }

  public async getEarliestRetainedSequence(streamId: string): Promise<bigint | null> {
    const safeStreamId = String(streamId);
    const result = await this.pool.query<{ earliest_sequence: string | null }>(
      'SELECT MIN(stream_sequence) AS earliest_sequence FROM realtime_event_journal WHERE stream_id = $1 AND (retention_expires_at IS NULL OR retention_expires_at > CURRENT_TIMESTAMP)',
      [safeStreamId],
    );
    return result.rows[0]?.earliest_sequence ? normalizeBigInt(result.rows[0].earliest_sequence) : null;
  }

  public async isCursorExpired(streamId: string, cursorSequence: bigint | number | string): Promise<boolean> {
    const earliest = await this.getEarliestRetainedSequence(streamId);
    if (earliest === null) return false;
    return normalizeBigInt(cursorSequence) < earliest - 1n;
  }

  public async hasSequenceGap(streamId: string, cursorSequence: bigint | number | string): Promise<boolean> {
    const result = await this.replayAfterCursor(streamId, cursorSequence);
    return result.kind === 'sequence_gap';
  }

  public async deleteExpiredEvents(cutoff: Date | string = new Date()): Promise<number> {
    const cutoffIso = typeof cutoff === 'string' ? cutoff : cutoff.toISOString();
    const result = await this.pool.query(
      'DELETE FROM realtime_event_journal WHERE retention_expires_at IS NOT NULL AND retention_expires_at <= $1::timestamptz',
      [cutoffIso],
    );
    return Number(result.rowCount || 0);
  }

  private async appendEventInternal(input: DurableRealtimeEventInput, client: Pool | PoolClient): Promise<DurableRealtimeEventRecord> {
    const eventId = input.eventId ?? randomUUID();
    const streamId = String(input.streamId).trim();
    if (streamId.length === 0) throw new Error('streamId is required');

    if ('sequence' in input && input.sequence !== undefined && input.sequence !== null) {
      throw new Error('Caller-supplied sequence values are not allowed; sequence allocation is managed by realtime_event_stream_counters.');
    }

    const payload = input.payload ?? {};
    const occurredAt = input.occurredAt ?? new Date().toISOString();
    const scopeType = normalizeScopeType(input.scopeType ?? 'system');
    const scopeId = input.scopeId ?? null;
    const retentionExpiresAt = input.retentionExpiresAt ?? null;

    const sequence = await this.allocateSequenceForStream(client, streamId);

    const result = await client.query<JournalRow>(
      `INSERT INTO realtime_event_journal (
        id, stream_id, stream_sequence, event_type, occurred_at, actor_user_id, target_account_id,
        scope_type, scope_id, payload, retention_expires_at, created_at, event_id
      ) VALUES (
        gen_random_uuid(), $1, $2, $3, $4::timestamptz, $5, $6, $7, $8, $9::jsonb, $10::timestamptz, CURRENT_TIMESTAMP, $11
      ) RETURNING
        id, event_id, stream_id, stream_sequence, event_type, occurred_at,
        actor_user_id, target_account_id, scope_type, scope_id, payload, retention_expires_at, created_at`,
      [
        streamId,
        sequence.toString(),
        input.eventType,
        occurredAt,
        input.actorUserId ?? null,
        input.targetAccountId ?? null,
        scopeType,
        scopeId,
        JSON.stringify(payload),
        retentionExpiresAt,
        eventId,
      ],
    );

    return mapRow(result.rows[0]);
  }

  private async allocateSequenceForStream(client: Pool | PoolClient, streamId: string): Promise<bigint> {
    await client.query(
      'INSERT INTO realtime_event_stream_counters (stream_id, current_sequence, updated_at) VALUES ($1, 0, CURRENT_TIMESTAMP) ON CONFLICT (stream_id) DO NOTHING',
      [streamId],
    );
    const row = await client.query<{ current_sequence: string | null }>(
      'SELECT current_sequence FROM realtime_event_stream_counters WHERE stream_id = $1 FOR UPDATE',
      [streamId],
    );
    const currentSequence = row.rows[0]?.current_sequence ? normalizeBigInt(row.rows[0].current_sequence) : 0n;
    const nextSequence = currentSequence + 1n;
    await client.query(
      'UPDATE realtime_event_stream_counters SET current_sequence = $2, updated_at = CURRENT_TIMESTAMP WHERE stream_id = $1',
      [streamId, nextSequence.toString()],
    );
    return nextSequence;
  }

  private async beginTransaction(client: Pool): Promise<PoolClient> {
    const txClient = await client.connect();
    await txClient.query('BEGIN');
    return txClient;
  }
}

function normalizeScopeType(scopeType: DurableJournalScopeType | string | null): DurableJournalScopeType {
  const normalized = (scopeType ?? 'system').toLowerCase();
  if (normalized === 'voice-room' || normalized === 'voice_room') return 'voice_room';
  if (normalized === 'call' || normalized === 'conversation' || normalized === 'participant' || normalized === 'user' || normalized === 'account' || normalized === 'system') {
    return normalized;
  }
  return 'system';
}

function normalizeBigInt(value: bigint | number | string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('Sequence value exceeds safe integer precision.');
    return BigInt(value);
  }
  try {
    return BigInt(value);
  } catch {
    throw new Error(`Invalid bigint sequence value: ${String(value)}`);
  }
}

function mapRow(row: JournalRow): DurableRealtimeEventRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    streamId: row.stream_id,
    sequence: normalizeBigInt(row.stream_sequence),
    eventType: row.event_type,
    occurredAt: row.occurred_at,
    actorUserId: row.actor_user_id,
    targetAccountId: row.target_account_id,
    scopeType: normalizeScopeType(row.scope_type),
    scopeId: row.scope_id,
    payload: (row.payload ?? {}) as Record<string, unknown>,
    retentionExpiresAt: row.retention_expires_at,
    createdAt: row.created_at,
  };
}
