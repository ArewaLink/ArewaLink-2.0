import { randomUUID } from 'node:crypto';
import { checkDatabaseConnection, closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { PostgresRealtimeEventJournalRepository } from '../../apps/api/src/modules/realtime/postgres-realtime-event-journal.repository.ts';

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function withRollback<T>(callback: (client: any) => Promise<T>): Promise<T> {
  const client = await getDatabasePool().connect();
  try {
    await client.query('BEGIN');
    return await callback(client);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function insertGapFixture(streamId: string, sequences: bigint[]): Promise<void> {
  const pool = getDatabasePool();
  const finalSequence = sequences[sequences.length - 1] ?? 0n;
  await pool.query(
    'INSERT INTO realtime_event_stream_counters (stream_id, current_sequence, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (stream_id) DO UPDATE SET current_sequence = EXCLUDED.current_sequence, updated_at = CURRENT_TIMESTAMP',
    [streamId, finalSequence.toString()],
  );

  for (const sequence of sequences) {
    await pool.query(
      `INSERT INTO realtime_event_journal (event_id, stream_id, stream_sequence, event_type, occurred_at, actor_user_id, target_account_id, scope_type, scope_id, payload, retention_expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7, $8, $9, $10::jsonb, $11::timestamptz, CURRENT_TIMESTAMP)
       ON CONFLICT (stream_id, stream_sequence) DO NOTHING`,
      [
        randomUUID(),
        streamId,
        sequence.toString(),
        'conversation.message.created',
        new Date().toISOString(),
        '14000000-0000-4000-8000-000000000105',
        null,
        'conversation',
        'gap-fixture',
        JSON.stringify({ sequence: Number(sequence) }),
        null,
      ],
    );
  }
}

async function run() {
  const health = await checkDatabaseConnection();
  if (!health.connected || health.database !== 'arewalink_v2_db') {
    throw new Error(health.error || 'PostgreSQL durability validation requires the arewalink_v2_db database.');
  }

  const repo = new PostgresRealtimeEventJournalRepository();
  const testUser = '14000000-0000-4000-8000-000000000101';
  const targetUser = '14000000-0000-4000-8000-000000000102';
  const streamId = `conversation:durable-${randomUUID()}`;
  const payload = { hello: 'world', count: 7, nested: { ok: true } };

  const first = await repo.appendEvent({
    eventId: randomUUID(),
    streamId,
    eventType: 'conversation.message.created',
    occurredAt: new Date().toISOString(),
    actorUserId: testUser,
    targetAccountId: targetUser,
    scopeType: 'conversation',
    scopeId: streamId.replace('conversation:', ''),
    payload,
  });
  assert(first.sequence === 1n, 'Append one event did not allocate the first sequence.');
  const replay = await repo.replayAfterCursor(streamId, 0n);
  assert(replay.kind === 'replayed' && replay.events.length === 1 && replay.events[0].eventId === first.eventId, 'Read event by stream/cursor failed.');

  const second = await repo.appendEvent({
    eventId: randomUUID(),
    streamId,
    eventType: 'conversation.message.created',
    occurredAt: new Date().toISOString(),
    actorUserId: testUser,
    targetAccountId: targetUser,
    scopeType: 'conversation',
    scopeId: streamId.replace('conversation:', ''),
    payload: { hello: 'world', count: 8 },
  });
  assert(second.sequence === 2n, 'Multiple events did not preserve increasing sequence numbers.');

  const otherStream = `user:${randomUUID()}`;
  const other = await repo.appendEvent({
    eventId: randomUUID(),
    streamId: otherStream,
    eventType: 'user.profile.updated',
    occurredAt: new Date().toISOString(),
    actorUserId: testUser,
    scopeType: 'user',
    scopeId: testUser,
    payload: { updated: true },
  });
  assert(other.sequence === 1n, 'Independent streams did not maintain independent sequence counters.');

  await assertDuplicateId(repo, streamId, first.eventId);
  await assertDuplicateSequence(repo);

  const concurrencyStream = `conversation:parallel-${randomUUID()}`;
  const concurrencyTasks = Array.from({ length: 3 }, (_, index) => async () => {
    const client = await getDatabasePool().connect();
    try {
      await client.query('BEGIN');
      const result = await repo.appendEvent({
        eventId: randomUUID(),
        streamId: concurrencyStream,
        eventType: 'conversation.message.created',
        occurredAt: new Date().toISOString(),
        actorUserId: testUser,
        scopeType: 'conversation',
        scopeId: 'parallel',
        payload: { i: index + 1 },
      }, client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  });

  const concurrencyResults = await Promise.all(concurrencyTasks.map((task) => task()));
  const concurrencySequences = [...concurrencyResults.map((result) => result.sequence)].sort((left, right) => Number(left - right));
  assert(concurrencySequences.length === 3, 'Concurrent append attempts did not produce exactly three journal rows.');
  assert(concurrencySequences.join(',') === '1,2,3', 'Concurrent append attempts did not serialize to the exact sequence set [1,2,3].');
  assert(new Set(concurrencySequences.map((value) => value.toString())).size === 3, 'Concurrent append attempts produced duplicate sequences.');

  const concurrencyJournal = await getDatabasePool().query<{ stream_sequence: string }>(
    'SELECT stream_sequence FROM realtime_event_journal WHERE stream_id = $1 ORDER BY stream_sequence ASC',
    [concurrencyStream],
  );
  assert(concurrencyJournal.rowCount === 3, 'Concurrent PostgreSQL journal validation did not persist exactly three rows.');
  assert(concurrencyJournal.rows.map((row) => row.stream_sequence).join(',') === '1,2,3', 'Concurrent PostgreSQL rows were not exactly [1,2,3].');
  const concurrentHighWater = await repo.getStreamHighWaterMark(concurrencyStream);
  assert(concurrentHighWater === 3n, 'Concurrent PostgreSQL high-water mark was not 3.');

  const highWater = await repo.getStreamHighWaterMark(streamId);
  const fullReplay = await repo.replayAfterCursor(streamId, highWater);
  assert(fullReplay.kind === 'replayed' && fullReplay.events.length === 0, 'Cursor at high-water did not return an empty replay.');

  const earliest = await repo.getEarliestRetainedSequence(streamId);
  assert(earliest !== null && earliest <= first.sequence, 'Earliest retained sequence lookup failed.');
  const expired = await repo.replayAfterCursor(streamId, earliest - 2n);
  assert(expired.kind === 'cursor_expired', 'Cursor before retained history did not return cursor_expired.');

  const emptyStream = `conversation:empty-${randomUUID()}`;
  const emptyReplay = await repo.replayAfterCursor(emptyStream, 0n);
  assert(emptyReplay.kind === 'replayed' && emptyReplay.events.length === 0, 'Empty stream history must not be reported as cursor_expired.');

  const gapStream = `conversation:gap-${randomUUID()}`;
  await insertGapFixture(gapStream, [1n, 3n]);
  const gapResult = await repo.replayAfterCursor(gapStream, 0n);
  assert(gapResult.kind === 'sequence_gap', 'Interior missing sequence did not return sequence_gap.');

  const aheadResult = await repo.replayAfterCursor(gapStream, 123n);
  assert(aheadResult.kind === 'sequence_gap', 'Cursor ahead of high-water did not return sequence_gap.');

  const retentionStream = `conversation:retention-${randomUUID()}`;
  await repo.appendEvent({ eventId: randomUUID(), streamId: retentionStream, eventType: 'conversation.message.created', occurredAt: new Date().toISOString(), actorUserId: testUser, scopeType: 'conversation', scopeId: 'retention', payload: { n: 1 } });
  await repo.appendEvent({ eventId: randomUUID(), streamId: retentionStream, eventType: 'conversation.message.created', occurredAt: new Date().toISOString(), actorUserId: testUser, scopeType: 'conversation', scopeId: 'retention', payload: { n: 2 } });
  await repo.appendEvent({ eventId: randomUUID(), streamId: retentionStream, eventType: 'conversation.message.created', occurredAt: new Date().toISOString(), actorUserId: testUser, scopeType: 'conversation', scopeId: 'retention', payload: { n: 3 } });
  await getDatabasePool().query(
    'UPDATE realtime_event_journal SET retention_expires_at = $1::timestamptz WHERE stream_id = $2 AND stream_sequence = $3',
    [new Date(Date.now() - 60_000).toISOString(), retentionStream, '2'],
  );
  const expiredMiddle = await repo.replayAfterCursor(retentionStream, 0n);
  assert(expiredMiddle.kind === 'sequence_gap', 'Expired event in the middle must return sequence_gap rather than silently skipping the missing sequence.');
  const deletedExpirations = await repo.deleteExpiredEvents(new Date());
  assert(deletedExpirations === 1, 'deleteExpiredEvents() did not remove the expired journal row.');
  const deletedReplay = await repo.replayAfterCursor(retentionStream, 0n);
  assert(deletedReplay.kind === 'sequence_gap', 'Replay semantics after deleteExpiredEvents() must still surface a missing retained sequence.');

  const fullyExpiredStream = `conversation:fully-expired-${randomUUID()}`;
  await repo.appendEvent({ eventId: randomUUID(), streamId: fullyExpiredStream, eventType: 'conversation.message.created', actorUserId: testUser, scopeType: 'conversation', scopeId: 'fully-expired', payload: { n: 1 } });
  await repo.appendEvent({ eventId: randomUUID(), streamId: fullyExpiredStream, eventType: 'conversation.message.created', actorUserId: testUser, scopeType: 'conversation', scopeId: 'fully-expired', payload: { n: 2 } });
  await getDatabasePool().query(
    'UPDATE realtime_event_journal SET retention_expires_at = $1::timestamptz WHERE stream_id = $2',
    [new Date(Date.now() - 60_000).toISOString(), fullyExpiredStream],
  );
  await repo.deleteExpiredEvents(new Date());
  const fullyExpiredReplay = await repo.replayAfterCursor(fullyExpiredStream, 0n);
  assert(fullyExpiredReplay.kind === 'cursor_expired', 'Replay with no retained continuation below high-water must require reconciliation.');

  const rollbackStream = `conversation:rollback-${randomUUID()}`;
  await withRollback(async (client) => {
    const inserted = await repo.appendEvent({
      eventId: randomUUID(),
      streamId: rollbackStream,
      eventType: 'conversation.message.created',
      occurredAt: new Date().toISOString(),
      actorUserId: testUser,
      scopeType: 'conversation',
      scopeId: 'rollback',
      payload: { t: 'rollback' },
    }, client);
    assert(inserted.sequence === 1n, 'Rollback fixture append did not allocate a sequence.');
    await client.query('ROLLBACK');
  });
  const afterRollbackJournal = await getDatabasePool().query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM realtime_event_journal WHERE stream_id = $1',
    [rollbackStream],
  );
  const rollbackCounterRow = await getDatabasePool().query<{ current_sequence: string | null }>(
    'SELECT current_sequence FROM realtime_event_stream_counters WHERE stream_id = $1',
    [rollbackStream],
  );
  const afterRollback = await repo.getStreamHighWaterMark(rollbackStream);
  assert(afterRollback === 0n, 'Rollback did not remove the consumed sequence after transaction rollback.');
  assert(Number(afterRollbackJournal.rows[0]?.count ?? '0') === 0, 'Rollback left a journal row behind.');
  assert(rollbackCounterRow.rows.length === 0, 'Rollback did not remove the counter row itself.');

  const orderingStream = `conversation:order-${randomUUID()}`;
  await repo.appendEvent({ eventId: randomUUID(), streamId: orderingStream, eventType: 'conversation.message.created', occurredAt: new Date().toISOString(), actorUserId: testUser, scopeType: 'conversation', scopeId: 'order', payload: { n: 3 } });
  await repo.appendEvent({ eventId: randomUUID(), streamId: orderingStream, eventType: 'conversation.message.created', occurredAt: new Date().toISOString(), actorUserId: testUser, scopeType: 'conversation', scopeId: 'order', payload: { n: 1 } });
  await repo.appendEvent({ eventId: randomUUID(), streamId: orderingStream, eventType: 'conversation.message.created', occurredAt: new Date().toISOString(), actorUserId: testUser, scopeType: 'conversation', scopeId: 'order', payload: { n: 2 } });
  const ordered = await repo.replayAfterCursor(orderingStream, 0n);
  assert(ordered.kind === 'replayed' && ordered.events.map((event) => event.sequence).join(',') === '1,2,3', 'Replay ordering was not ascending by sequence.');

  const roundTrip = await repo.appendEvent({
    eventId: randomUUID(),
    streamId: `conversation:roundtrip-${randomUUID()}`,
    eventType: 'conversation.message.created',
    occurredAt: new Date().toISOString(),
    actorUserId: testUser,
    targetAccountId: targetUser,
    scopeType: 'conversation',
    scopeId: 'roundtrip',
    payload: { nested: { list: [1, 'two', { three: true }] }, zero: 0, flag: false },
  });
  const persisted = await repo.replayAfterCursor(roundTrip.streamId, 0n);
  assert(persisted.kind === 'replayed' && JSON.stringify(persisted.events[0].payload) === JSON.stringify(roundTrip.payload), 'Payload round-trip changed unexpectedly.');

  console.log('PASS: Durable real-time journal foundation (PostgreSQL-backed sequence authority and replay semantics).');
}

async function assertDuplicateId(repo: PostgresRealtimeEventJournalRepository, streamId: string, eventId: string) {
  await assertRejected(() => repo.appendEvent({
    eventId,
    streamId,
    eventType: 'conversation.message.created',
    occurredAt: new Date().toISOString(),
    actorUserId: '14000000-0000-4000-8000-000000000103',
    scopeType: 'conversation',
    scopeId: 'duplicate-id',
    payload: { duplicate: true },
  }), 'Duplicate event ID was not rejected.');
}

async function assertDuplicateSequence(repo: PostgresRealtimeEventJournalRepository) {
  const streamId = `conversation:duplicate-sequence-${randomUUID()}`;
  await getDatabasePool().query(
    'INSERT INTO realtime_event_journal (event_id, stream_id, stream_sequence, event_type, occurred_at, actor_user_id, target_account_id, scope_type, scope_id, payload, retention_expires_at, created_at) VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7, $8, $9, $10::jsonb, $11::timestamptz, CURRENT_TIMESTAMP)',
    [
      randomUUID(),
      streamId,
      '1',
      'conversation.message.created',
      new Date().toISOString(),
      '14000000-0000-4000-8000-000000000104',
      null,
      'conversation',
      'duplicate-sequence',
      JSON.stringify({ duplicate: true }),
      null,
    ],
  );

  await assertRejected(() => repo.appendEvent({
    eventId: randomUUID(),
    streamId,
    eventType: 'conversation.message.created',
    occurredAt: new Date().toISOString(),
    actorUserId: '14000000-0000-4000-8000-000000000105',
    scopeType: 'conversation',
    scopeId: 'duplicate-sequence',
    payload: { duplicate: true },
  }), 'Duplicate (stream, sequence) was not rejected.');
}

async function assertRejected(callback: () => Promise<unknown>, message: string) {
  let rejected = false;
  try {
    await callback();
  } catch {
    rejected = true;
  }
  assert(rejected, message);
}

void run().catch(async (error: unknown) => {
  console.error(error);
  await closeDatabasePool();
  process.exitCode = 1;
});
