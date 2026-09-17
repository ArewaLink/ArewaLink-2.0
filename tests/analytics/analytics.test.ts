import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { AnalyticsModule } from '../../apps/api/src/modules/analytics/analytics.module.ts';
import { AnalyticsService } from '../../apps/api/src/modules/analytics/analytics.service.ts';
import { PostgresAnalyticsRepository } from '../../apps/api/src/modules/analytics/analytics.repository.ts';

export async function testAnalyticsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const pool = getDatabasePool();
  const actorId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const otherId = randomUUID() as `${string}-${string}-${string}-${string}-${string}`;
  const store = { findAccountById: (id: `${string}-${string}-${string}-${string}-${string}`) => [actorId, otherId].includes(id) ? { id } : undefined } as any;
  const repository = new PostgresAnalyticsRepository(pool);
  const service = new AnalyticsService(store, repository);

  try {
    if (!AnalyticsModule.getService() || !AnalyticsModule.getController()) throw new Error('Analytics module failed to load');
    for (const [id, suffix] of [[actorId, 'actor'], [otherId, 'other']] as const) {
      await pool.query(`INSERT INTO accounts (id, phone_number, email, handle, password_hash, password_salt, status, role, is_verified, created_at, updated_at) VALUES ($1::uuid,$2::text,$3::text,$4::text,'hash','salt','active','user',true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`, [id, `+234${id.replace(/-/g, '').slice(0, 9)}`, `analytics.${suffix}.${id.slice(0, 8)}@arewalink.ng`, `analytics_${suffix}_${id.slice(0, 8)}`]);
    }

    const event = await service.ingest(actorId, { eventName: 'profile.viewed', category: 'profile', eventVersion: 1, actorUserId: actorId, sessionId: 'session-1', platform: 'web', properties: { screen: 'profile', source: 'search' }, idempotencyKey: `analytics-${actorId}-1` });
    if (event.actorUserId !== actorId || event.category !== 'profile' || event.properties.screen !== 'profile') throw new Error('Valid event ingestion failed');
    const duplicate = await service.ingest(actorId, { eventName: 'profile.viewed', category: 'profile', actorUserId: actorId, sessionId: 'session-1', properties: { screen: 'changed' }, idempotencyKey: `analytics-${actorId}-1` });
    if (duplicate.id !== event.id || duplicate.properties.screen !== 'profile') throw new Error('Event idempotency failed');

    const anonymous = await service.ingest(undefined, { eventName: 'app.opened', category: 'system', anonymousId: 'anon-1', sessionId: 'session-anon', properties: { launch: true }, idempotencyKey: `analytics-anon-${actorId}` });
    if (anonymous.actorUserId || anonymous.anonymousId !== 'anon-1') throw new Error('Anonymous event ingestion failed');

    try { await service.ingest(actorId, { eventName: 'auth.login', category: 'auth', actorUserId: actorId, properties: { password: 'secret' } }); throw new Error('Sensitive fields should be rejected'); } catch (error) { if (!(error instanceof Error) || error.message !== 'SENSITIVE_EVENT_PROPERTY') throw error; }
    try { await service.ingest(actorId, { eventName: 'bad event', category: 'profile', actorUserId: actorId }); throw new Error('Invalid event should be rejected'); } catch (error) { if (!(error instanceof Error) || error.message !== 'INVALID_EVENT_NAME') throw error; }
    try { await service.ingest(actorId, { eventName: 'profile.viewed', category: 'profile', actorUserId: otherId }); throw new Error('Cross-user actor ingestion should fail'); } catch (error) { if (!(error instanceof Error) || error.message !== 'ANALYTICS_ACTOR_FORBIDDEN') throw error; }

    const queried = await service.queryEvents(actorId, { eventName: 'profile.viewed', from: new Date(Date.now() - 60_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString() });
    if (queried.length !== 1 || queried[0].id !== event.id) throw new Error('Time-range event query failed');
    try { await service.queryEvents(actorId, { actorUserId: otherId }); throw new Error('Cross-user analytics query should fail'); } catch (error) { if (!(error instanceof Error) || error.message !== 'ANALYTICS_QUERY_FORBIDDEN') throw error; }

    await service.ingest(actorId, { eventName: 'profile.updated', category: 'profile', actorUserId: actorId, properties: { field: 'bio' }, idempotencyKey: `analytics-${actorId}-2` });
    const summary = await service.summarize(actorId, { from: new Date(Date.now() - 60_000).toISOString(), to: new Date(Date.now() + 60_000).toISOString() });
    if (summary.totalEvents !== 2 || !summary.byCategory.some((item) => item.key === 'profile' && item.count === 2) || !summary.byEventName.some((item) => item.key === 'profile.viewed')) throw new Error('Analytics summary failed');

    const persisted = await pool.query('SELECT COUNT(*)::int AS count FROM analytics_events WHERE actor_user_id = $1::uuid', [actorId]);
    if (persisted.rows[0].count !== 2) throw new Error('Analytics persistence or idempotency failed');
    return { name: 'Step 45 Analytics, Events & Product Telemetry', passed: true };
  } catch (error) {
    return { name: 'Step 45 Analytics, Events & Product Telemetry', passed: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    try { await pool.query('DELETE FROM analytics_events WHERE actor_user_id IN ($1::uuid,$2::uuid)', [actorId, otherId]); await pool.query('DELETE FROM accounts WHERE id IN ($1::uuid,$2::uuid)', [actorId, otherId]); } finally { await closeDatabasePool(); }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await testAnalyticsFoundation();
  console.log(result.passed ? `PASS: ${result.name}` : `FAIL: ${result.name}: ${result.error ?? 'Unknown error'}`);
  if (!result.passed) process.exit(1);
}
