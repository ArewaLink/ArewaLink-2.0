import { AuthStore } from '../auth/auth.store.ts';
import { AnalyticsEvent, AnalyticsEventIngestion, AnalyticsEventQuery, AnalyticsSummary } from '../../../../../packages/shared-types/src/analytics.ts';
import { AnalyticsRepository, InMemoryAnalyticsRepository, PostgresAnalyticsRepository } from './analytics.repository.ts';

const categories = new Set(['auth', 'profile', 'social', 'chat', 'channel', 'creator', 'marketplace', 'commerce', 'wallet', 'premium', 'advertising', 'system']);
const sensitiveKey = /(password|secret|token|api[_-]?key|credential|card|cvv|private[_-]?key|message[_-]?body|chat[_-]?content|attachment[_-]?content)/i;

export class AnalyticsService {
  constructor(private store: AuthStore = AuthStore.getInstance(), private repository: AnalyticsRepository = defaultAnalyticsRepository()) {}

  async ingest(requesterUserId: string | undefined, event: AnalyticsEventIngestion): Promise<AnalyticsEvent> {
    if (event.actorUserId && event.actorUserId !== requesterUserId) throw new Error('ANALYTICS_ACTOR_FORBIDDEN');
    validateEvent(event);
    return this.repository.ingest({ ...event, actorUserId: event.actorUserId ?? requesterUserId, properties: sanitizeProperties(event.properties ?? {}) });
  }

  async queryEvents(requesterUserId: string, query: AnalyticsEventQuery): Promise<AnalyticsEvent[]> {
    this.assertAccount(requesterUserId);
    if (query.actorUserId && query.actorUserId !== requesterUserId) throw new Error('ANALYTICS_QUERY_FORBIDDEN');
    return this.repository.queryEvents({ ...query, actorUserId: requesterUserId });
  }

  async summarize(requesterUserId: string, query: Pick<AnalyticsEventQuery, 'from' | 'to'>): Promise<AnalyticsSummary> {
    this.assertAccount(requesterUserId);
    return this.repository.summarize({ ...query, actorUserId: requesterUserId });
  }

  private assertAccount(userId: string): void { if (!this.store.findAccountById(userId)) throw new Error('ANALYTICS_ACCESS_DENIED'); }
}

function defaultAnalyticsRepository(): AnalyticsRepository {
  return process.env.ANALYTICS_REPOSITORY === 'memory' || process.env.SEARCH_REPOSITORY === 'memory'
    ? new InMemoryAnalyticsRepository()
    : new PostgresAnalyticsRepository();
}

function validateEvent(event: AnalyticsEventIngestion): void {
  if (!/^[a-z][a-z0-9_.:-]{1,127}$/.test(event.eventName)) throw new Error('INVALID_EVENT_NAME');
  if (!categories.has(event.category)) throw new Error('INVALID_EVENT_CATEGORY');
  if (!Number.isInteger(event.eventVersion ?? 1) || (event.eventVersion ?? 1) <= 0) throw new Error('INVALID_EVENT_VERSION');
  if (event.occurredAt && Number.isNaN(new Date(event.occurredAt).valueOf())) throw new Error('INVALID_EVENT_TIMESTAMP');
  if (event.properties != null && (typeof event.properties !== 'object' || Array.isArray(event.properties))) throw new Error('INVALID_EVENT_PROPERTIES');
  if (event.actorUserId && !isUuid(event.actorUserId)) throw new Error('INVALID_ACTOR_ID');
  if (event.entityId && !isUuid(event.entityId)) throw new Error('INVALID_ENTITY_ID');
  if (!event.actorUserId && !event.anonymousId && !event.sessionId) throw new Error('EVENT_CONTEXT_REQUIRED');
  if (event.properties && containsSensitive(event.properties)) throw new Error('SENSITIVE_EVENT_PROPERTY');
}

function sanitizeProperties(properties: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(properties));
}
function containsSensitive(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value as Record<string, unknown>).some(([key, child]) => sensitiveKey.test(key) || containsSensitive(child));
}
function isUuid(value: string): boolean { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
