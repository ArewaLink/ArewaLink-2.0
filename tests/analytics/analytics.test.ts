import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { AnalyticsModule } from '../../apps/api/src/modules/analytics/analytics.module.ts';
import { AnalyticsService } from '../../apps/api/src/modules/analytics/analytics.service.ts';
import { PostgresAnalyticsRepository } from '../../apps/api/src/modules/analytics/analytics.repository.ts';

export async function testAnalyticsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  let pool = getDatabasePool();
  const actorId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const otherId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const idempotencyKeys: string[] = [];
  const store = { findAccountById: (id: `${string}-${string}-${string}-${string}-${string}`) => [actorId, otherId].includes(id) ? { id } : undefined } as any;
  const repository = new PostgresAnalyticsRepository(pool);
  const service = new AnalyticsService(store, repository);

  try {
    if (!AnalyticsModule.getService() || !AnalyticsModule.getController()) throw new Error('Analytics module failed to load');
    for (const [id, suffix] of [[actorId, 'actor'], [otherId, 'other']] as const) {
      await pool.query(`INSERT INTO accounts (id, phone_number, email, handle, password_hash, password_salt, status, role, is_verified, created_at, updated_at) VALUES ($1::uuid,$2::text,$3::text,$4::text,'hash','salt','active','user',true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`, [id, `+234${id.replace(/-/g, '').slice(0, 9)}`, `analytics.${suffix}.${id.slice(0, 8)}@arewalink.ng`, `analytics_${suffix}_${id.slice(0, 8)}`]);
    }

    const analyticsIndexes = await pool.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'analytics_events'",
    );
    const indexNames = new Set(analyticsIndexes.rows.map((row) => row.indexname));
    if (!indexNames.has('idx_analytics_events_idempotency_scope_key')) throw new Error('Scoped analytics idempotency index is missing');
    if (indexNames.has('analytics_events_idempotency_key_key')) throw new Error('Global analytics idempotency constraint remains installed');
    const scopeColumn = await pool.query(
      "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'analytics_events' AND column_name = 'idempotency_scope'",
    );
    if (scopeColumn.rowCount !== 1) throw new Error('Stable analytics idempotency scope column is missing');

    const eventInput = { eventName: 'profile.viewed', category: 'profile' as const, eventVersion: 1, actorUserId: actorId, sessionId: 'session-1', platform: 'web', properties: { screen: 'profile', source: 'search' }, idempotencyKey: `analytics-${actorId}-1` };
    idempotencyKeys.push(eventInput.idempotencyKey);
    const event = await service.ingest(actorId, eventInput);
    if (event.actorUserId !== actorId || event.category !== 'profile' || event.properties.screen !== 'profile') throw new Error('Valid event ingestion failed');
    const duplicate = await service.ingest(actorId, eventInput);
    if (duplicate.id !== event.id || duplicate.properties.screen !== 'profile') throw new Error('Event idempotency failed');
    try {
      await service.ingest(actorId, { ...eventInput, properties: { screen: 'changed', source: 'search' } });
      throw new Error('Conflicting payload reused an analytics idempotency key');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'ANALYTICS_IDEMPOTENCY_CONFLICT') throw error;
    }

    const sharedKey = `analytics-shared-${actorId}`;
    idempotencyKeys.push(sharedKey);
    const actorEvent = await service.ingest(actorId, {
      eventName: 'profile.idempotency-check', category: 'profile', actorUserId: actorId,
      properties: { owner: 'actor' }, idempotencyKey: sharedKey,
    });
    const otherActorEvent = await service.ingest(otherId, {
      eventName: 'profile.idempotency-check', category: 'profile', actorUserId: otherId,
      properties: { owner: 'other-actor' }, idempotencyKey: sharedKey,
    });
    if (actorEvent.id === otherActorEvent.id || actorEvent.actorUserId !== actorId || actorEvent.properties.owner !== 'actor') {
      throw new Error('Cross-actor idempotency collision disclosed or reused another actor event.');
    }
    if (otherActorEvent.actorUserId !== otherId || otherActorEvent.properties.owner !== 'other-actor') {
      throw new Error('Cross-actor idempotency collision returned another actor payload.');
    }
    const otherActorQuery = await service.queryEvents(otherId, { eventName: 'profile.idempotency-check' });
    if (otherActorQuery.length !== 1 || otherActorQuery[0].id !== otherActorEvent.id) throw new Error('Cross-actor event leaked through the scoped analytics query.');

    const anonymousInput = {
      eventName: 'app.opened', category: 'system' as const, anonymousId: 'anon-1', sessionId: 'session-anon',
      properties: { launch: true }, idempotencyKey: sharedKey,
    };
    const anonymous = await service.ingest(undefined, anonymousInput);
    const anonymousRetry = await service.ingest(undefined, anonymousInput);
    if (anonymous.actorUserId || anonymous.anonymousId !== 'anon-1' || anonymousRetry.id !== anonymous.id) {
      throw new Error('Anonymous idempotency retry attached identity or failed to replay the same event.');
    }
    const differentAnonymous = await service.ingest(undefined, {
      ...anonymousInput,
      anonymousId: 'anon-2',
      sessionId: 'session-anon-2',
      properties: { launch: false },
    });
    if (differentAnonymous.id === anonymous.id || differentAnonymous.actorUserId || differentAnonymous.anonymousId !== 'anon-2') {
      throw new Error('Anonymous idempotency collision disclosed or reused another anonymous event.');
    }
    try {
      await service.ingest(undefined, { ...anonymousInput, properties: { launch: false } });
      throw new Error('Conflicting anonymous payload reused an idempotency key.');
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'ANALYTICS_IDEMPOTENCY_CONFLICT') throw error;
    }

    const anonymousSessionInput = {
      eventName: 'app.opened', category: 'system' as const, sessionId: 'session-fallback',
      properties: { launch: true }, idempotencyKey: `analytics-session-${actorId}`,
    };
    idempotencyKeys.push(anonymousSessionInput.idempotencyKey);
    const anonymousSessionEvent = await service.ingest(undefined, anonymousSessionInput);
    const anonymousSessionRetry = await service.ingest(undefined, anonymousSessionInput);
    if (anonymousSessionRetry.id !== anonymousSessionEvent.id || anonymousSessionRetry.actorUserId) {
      throw new Error('Anonymous session fallback did not isolate and replay its event.');
    }

    const concurrentKey = `analytics-concurrent-${actorId}`;
    idempotencyKeys.push(concurrentKey);
    const concurrentInput = {
      eventName: 'profile.concurrent', category: 'profile' as const, actorUserId: actorId,
      properties: { operation: 'same-event' }, idempotencyKey: concurrentKey,
    };
    const concurrentResults = await Promise.all([
      service.ingest(actorId, concurrentInput),
      service.ingest(actorId, concurrentInput),
    ]);
    if (concurrentResults[0].id !== concurrentResults[1].id) throw new Error('Concurrent identical requests did not resolve to one persisted event.');
    const concurrentCount = await pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM analytics_events WHERE actor_user_id = $1::uuid AND idempotency_key = $2',
      [actorId, concurrentKey],
    );
    if (concurrentCount.rows[0]?.count !== '1') throw new Error('Concurrent idempotent requests created duplicate database rows.');

    try { await service.ingest(actorId, { eventName: 'auth.login', category: 'auth', actorUserId: actorId, properties: { password: 'secret' } }); throw new Error('Sensitive fields should be rejected'); } catch (error) { if (!(error instanceof Error) || error.message !== 'SENSITIVE_EVENT_PROPERTY') throw error; }
    try { await service.ingest(actorId, { eventName: 'bad event', category: 'profile', actorUserId: actorId }); throw new Error('Invalid event should be rejected'); } catch (error) { if (!(error instanceof Error) || error.message !== 'INVALID_EVENT_NAME') throw error; }
    try { await service.ingest(actorId, { eventName: 'profile.viewed', category: 'profile', actorUserId: otherId }); throw new Error('Cross-user actor ingestion should fail'); } catch (error) { if (!(error instanceof Error) || error.message !== 'ANALYTICS_ACTOR_FORBIDDEN') throw error; }

    const queried = await service.queryEvents(actorId, { eventName: 'profile.viewed', from: new Date(Date.now() - 60_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString() });
    if (queried.length !== 1 || queried[0].id !== event.id) throw new Error('Time-range event query failed');
    try { await service.queryEvents(actorId, { actorUserId: otherId }); throw new Error('Cross-user analytics query should fail'); } catch (error) { if (!(error instanceof Error) || error.message !== 'ANALYTICS_QUERY_FORBIDDEN') throw error; }

    const summaryKey = `analytics-${actorId}-2`;
    idempotencyKeys.push(summaryKey);
    await service.ingest(actorId, { eventName: 'profile.updated', category: 'profile', actorUserId: actorId, properties: { field: 'bio' }, idempotencyKey: summaryKey });
    const summary = await service.summarize(actorId, { from: new Date(Date.now() - 60_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString() });
    if (summary.totalEvents !== 4 || !summary.byCategory.some((item) => item.key === 'profile' && item.count === 4) || !summary.byEventName.some((item) => item.key === 'profile.viewed')) throw new Error('Analytics summary failed');

    const persisted = await pool.query('SELECT COUNT(*)::int AS count FROM analytics_events WHERE actor_user_id = $1::uuid', [actorId]);
    if (persisted.rows[0].count !== 4) throw new Error('Analytics persistence or idempotency failed');

    await closeDatabasePool();
    pool = getDatabasePool();
    const restartedService = new AnalyticsService(store, new PostgresAnalyticsRepository(pool));
    const afterPoolRestart = await restartedService.ingest(actorId, eventInput);
    if (afterPoolRestart.id !== event.id) throw new Error('Persisted idempotency did not survive a fresh database pool and service instance.');

    const scopeBeforeAnonymization = await pool.query<{ idempotency_scope: string }>(
      'SELECT idempotency_scope FROM analytics_events WHERE id = $1::uuid',
      [actorEvent.id],
    );
    const originalScope = scopeBeforeAnonymization.rows[0]?.idempotency_scope;
    if (!originalScope?.startsWith('user:') || originalScope.includes(actorId)) throw new Error('Persisted idempotency scope exposed the authenticated user ID.');
    await pool.query('UPDATE analytics_events SET actor_user_id = NULL WHERE id = $1::uuid', [actorEvent.id]);
    const scopeAfterAnonymization = await pool.query<{ idempotency_scope: string }>(
      'SELECT idempotency_scope FROM analytics_events WHERE id = $1::uuid',
      [actorEvent.id],
    );
    if (scopeAfterAnonymization.rows[0]?.idempotency_scope !== originalScope) throw new Error('Account anonymization changed the durable idempotency scope.');

    return { name: 'Step 45 Analytics, Events & Product Telemetry', passed: true };
  } catch (error) {
    return { name: 'Step 45 Analytics, Events & Product Telemetry', passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try {
      await pool.query(
        'DELETE FROM analytics_events WHERE idempotency_key = ANY($1::text[]) OR actor_user_id = ANY($2::uuid[])',
        [idempotencyKeys, [actorId, otherId]],
      );
      await pool.query('DELETE FROM accounts WHERE id = ANY($1::uuid[])', [[actorId, otherId]]);
    } finally {
      await closeDatabasePool();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testAnalyticsFoundation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error ?? 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
