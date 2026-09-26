import { Pool } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { getDatabasePool } from '../database/database.provider.ts';
import { AnalyticsAggregate, AnalyticsEvent, AnalyticsEventIngestion, AnalyticsEventQuery, AnalyticsSummary } from '../../../../../packages/shared-types/src/analytics.ts';

export interface AnalyticsRepository {
  ingest(event: AnalyticsEventIngestion): Promise<AnalyticsEvent>;
  queryEvents(query: AnalyticsEventQuery): Promise<AnalyticsEvent[]>;
  summarize(query: Pick<AnalyticsEventQuery, 'from' | 'to' | 'actorUserId'>): Promise<AnalyticsSummary>;
}

export class InMemoryAnalyticsRepository implements AnalyticsRepository {
  private readonly events: AnalyticsEvent[] = [];
  private readonly idempotentEvents = new Map<string, AnalyticsEvent>();

  async ingest(event: AnalyticsEventIngestion): Promise<AnalyticsEvent> {
    const idempotencyScope = getIdempotencyScope(event);
    const idempotencyEntryKey = event.idempotencyKey !== undefined && idempotencyScope
      ? JSON.stringify([idempotencyScope, event.idempotencyKey])
      : undefined;
    const existing = idempotencyEntryKey ? this.idempotentEvents.get(idempotencyEntryKey) : undefined;
    if (existing) {
      if (!matchesIdempotentEvent(existing, event)) throw new Error('ANALYTICS_IDEMPOTENCY_CONFLICT');
      return existing;
    }

    const stored: AnalyticsEvent = {
      id: randomUUID(),
      eventName: event.eventName,
      category: event.category,
      eventVersion: event.eventVersion ?? 1,
      actorUserId: event.actorUserId,
      anonymousId: event.anonymousId,
      sessionId: event.sessionId,
      deviceId: event.deviceId,
      platform: event.platform,
      appVersion: event.appVersion,
      correlationId: event.correlationId,
      entityType: event.entityType,
      entityId: event.entityId,
      properties: event.properties ?? {},
      occurredAt: event.occurredAt ?? new Date().toISOString(),
      ingestedAt: new Date().toISOString(),
      source: event.source ?? 'application',
      status: 'accepted',
      idempotencyKey: event.idempotencyKey,
    };
    this.events.push(stored);
    if (idempotencyEntryKey) this.idempotentEvents.set(idempotencyEntryKey, stored);
    return stored;
  }

  async queryEvents(query: AnalyticsEventQuery): Promise<AnalyticsEvent[]> {
    const filtered = this.events.filter((event) => {
      if (query.actorUserId && event.actorUserId !== query.actorUserId) return false;
      if (query.eventName && event.eventName !== query.eventName) return false;
      if (query.category && event.category !== query.category) return false;
      if (query.entityType && event.entityType !== query.entityType) return false;
      if (query.entityId && event.entityId !== query.entityId) return false;
      if (query.sessionId && event.sessionId !== query.sessionId) return false;
      if (query.from && event.occurredAt < query.from) return false;
      if (query.to && event.occurredAt >= query.to) return false;
      return true;
    }).sort((left, right) => right.occurredAt.localeCompare(left.occurredAt));
    const offset = Math.max(query.offset ?? 0, 0);
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 500);
    return filtered.slice(offset, offset + limit);
  }

  async summarize(query: Pick<AnalyticsEventQuery, 'from' | 'to' | 'actorUserId'>): Promise<AnalyticsSummary> {
    const events = await this.queryEvents(query);
    const aggregate = (selector: (event: AnalyticsEvent) => string | undefined): AnalyticsAggregate[] => {
      const counts = new Map<string, number>();
      for (const event of events) {
        const key = selector(event);
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((left, right) => right.count - left.count || left.key.localeCompare(right.key));
    };
    return {
      totalEvents: events.length,
      byCategory: aggregate((event) => event.category),
      byEventName: aggregate((event) => event.eventName).slice(0, 20),
      dailyCounts: aggregate((event) => event.occurredAt.slice(0, 10)),
    };
  }
}

function parse(row: any): AnalyticsEvent {
  return {
    id: row.id, eventName: row.event_name, category: row.category, eventVersion: row.event_version,
    actorUserId: row.actor_user_id ?? undefined, anonymousId: row.anonymous_id ?? undefined,
    sessionId: row.session_id ?? undefined, deviceId: row.device_id ?? undefined,
    platform: row.platform ?? undefined, appVersion: row.app_version ?? undefined,
    correlationId: row.correlation_id ?? undefined, entityType: row.entity_type ?? undefined,
    entityId: row.entity_id ?? undefined, properties: row.properties ?? {}, occurredAt: new Date(row.occurred_at).toISOString(),
    ingestedAt: new Date(row.ingested_at).toISOString(), source: row.source, status: row.status, idempotencyKey: row.idempotency_key ?? undefined,
  };
}

type IdempotencyScope = string;

function getIdempotencyScope(event: AnalyticsEventIngestion): IdempotencyScope | undefined {
  const hashIdentity = (kind: 'user' | 'anonymous' | 'session', identity: string): string =>
    `${kind}:${createHash('sha256').update(identity).digest('hex')}`;
  if (event.actorUserId) return hashIdentity('user', event.actorUserId.toLowerCase());
  if (event.anonymousId) return hashIdentity('anonymous', event.anonymousId);
  if (event.sessionId) return hashIdentity('session', event.sessionId);
  return undefined;
}

function stableJson(value: unknown): string {
  const normalize = (entry: unknown): unknown => {
    if (Array.isArray(entry)) return entry.map(normalize);
    if (entry && typeof entry === 'object') {
      return Object.fromEntries(Object.keys(entry as Record<string, unknown>).sort().map((key) => [key, normalize((entry as Record<string, unknown>)[key])]));
    }
    return entry;
  };
  return JSON.stringify(normalize(value));
}

function matchesIdempotentEvent(existing: AnalyticsEvent, incoming: AnalyticsEventIngestion): boolean {
  const comparable = (event: AnalyticsEventIngestion | AnalyticsEvent) => ({
    eventName: event.eventName,
    category: event.category,
    eventVersion: event.eventVersion ?? 1,
    actorUserId: event.actorUserId?.toLowerCase() ?? null,
    anonymousId: event.anonymousId ?? null,
    sessionId: event.sessionId ?? null,
    deviceId: event.deviceId ?? null,
    platform: event.platform ?? null,
    appVersion: event.appVersion ?? null,
    correlationId: event.correlationId ?? null,
    entityType: event.entityType ?? null,
    entityId: event.entityId?.toLowerCase() ?? null,
    properties: event.properties ?? {},
    source: event.source ?? 'application',
  });

  if (stableJson(comparable(existing)) !== stableJson(comparable(incoming))) return false;
  if (incoming.occurredAt === undefined) return true;
  return new Date(existing.occurredAt).getTime() === new Date(incoming.occurredAt).getTime();
}

function conditions(query: AnalyticsEventQuery): { text: string; values: unknown[] } {
  const clauses: string[] = [];
  const values: unknown[] = [];
  const add = (sql: string, value: unknown) => { values.push(value); clauses.push(sql.replace('?', `$${values.length}`)); };
  if (query.actorUserId) add('actor_user_id = ?::uuid', query.actorUserId);
  if (query.eventName) add('event_name = ?::text', query.eventName);
  if (query.category) add('category = ?::analytics_event_category', query.category);
  if (query.entityType) add('entity_type = ?::text', query.entityType);
  if (query.entityId) add('entity_id = ?::uuid', query.entityId);
  if (query.sessionId) add('session_id = ?::text', query.sessionId);
  if (query.from) add('occurred_at >= ?::timestamptz', query.from);
  if (query.to) add('occurred_at < ?::timestamptz', query.to);
  return { text: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', values };
}

export class PostgresAnalyticsRepository implements AnalyticsRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async ingest(event: AnalyticsEventIngestion): Promise<AnalyticsEvent> {
    const scope = getIdempotencyScope(event);
    const inserted = await this.pool.query(
      `INSERT INTO analytics_events (event_name, category, event_version, actor_user_id, anonymous_id, session_id, device_id, platform, app_version, correlation_id, entity_type, entity_id, properties, occurred_at, source, idempotency_scope, idempotency_key)
       VALUES ($1::text,$2::analytics_event_category,$3::integer,$4::uuid,$5::text,$6::text,$7::text,$8::text,$9::text,$10::text,$11::text,$12::uuid,$13::jsonb,$14::timestamptz,$15::text,$16::text,$17::text)
       ON CONFLICT DO NOTHING RETURNING *`,
      [event.eventName, event.category, event.eventVersion ?? 1, event.actorUserId ?? null, event.anonymousId ?? null, event.sessionId ?? null, event.deviceId ?? null, event.platform ?? null, event.appVersion ?? null, event.correlationId ?? null, event.entityType ?? null, event.entityId ?? null, JSON.stringify(event.properties ?? {}), event.occurredAt ? new Date(event.occurredAt) : new Date(), event.source ?? 'application', event.idempotencyKey === undefined ? null : scope, event.idempotencyKey ?? null],
    );
    if (inserted.rows[0]) return parse(inserted.rows[0]);

    if (!scope || event.idempotencyKey === undefined) throw new Error('ANALYTICS_IDEMPOTENCY_CONFLICT');
    const existingResult = await this.pool.query(
      'SELECT * FROM analytics_events WHERE idempotency_scope = $1::text AND idempotency_key = $2::text LIMIT 1',
      [scope, event.idempotencyKey],
    );
    const existingRow = existingResult.rows[0];
    if (!existingRow) throw new Error('ANALYTICS_IDEMPOTENCY_CONFLICT');

    const existing = parse(existingRow);
    if (!matchesIdempotentEvent(existing, event)) throw new Error('ANALYTICS_IDEMPOTENCY_CONFLICT');
    return existing;
  }

  async queryEvents(query: AnalyticsEventQuery): Promise<AnalyticsEvent[]> {
    const where = conditions(query);
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 500);
    const offset = Math.max(query.offset ?? 0, 0);
    const result = await this.pool.query(`SELECT * FROM analytics_events ${where.text} ORDER BY occurred_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, where.values);
    return result.rows.map(parse);
  }

  async summarize(query: Pick<AnalyticsEventQuery, 'from' | 'to' | 'actorUserId'>): Promise<AnalyticsSummary> {
    const where = conditions(query);
    const [total, category, name, daily] = await Promise.all([
      this.pool.query(`SELECT COUNT(*)::int AS count FROM analytics_events ${where.text}`, where.values),
      this.pool.query(`SELECT category::text AS key, COUNT(*)::int AS count FROM analytics_events ${where.text} GROUP BY category ORDER BY count DESC, key ASC`, where.values),
      this.pool.query(`SELECT event_name AS key, COUNT(*)::int AS count FROM analytics_events ${where.text} GROUP BY event_name ORDER BY count DESC, key ASC LIMIT 20`, where.values),
      this.pool.query(`SELECT to_char(date_trunc('day', occurred_at), 'YYYY-MM-DD') AS key, COUNT(*)::int AS count FROM analytics_events ${where.text} GROUP BY 1 ORDER BY 1 ASC`, where.values),
    ]);
    const map = (rows: any[]): AnalyticsAggregate[] => rows.map((row) => ({ key: row.key, count: row.count }));
    return { totalEvents: total.rows[0].count, byCategory: map(category.rows), byEventName: map(name.rows), dailyCounts: map(daily.rows) };
  }
}
