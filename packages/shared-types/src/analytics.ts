export type AnalyticsEventCategory = 'auth' | 'profile' | 'social' | 'chat' | 'channel' | 'creator' | 'marketplace' | 'commerce' | 'wallet' | 'premium' | 'advertising' | 'system';

export interface AnalyticsEvent {
  id: string;
  eventName: string;
  category: AnalyticsEventCategory;
  eventVersion: number;
  actorUserId?: string;
  anonymousId?: string;
  sessionId?: string;
  deviceId?: string;
  platform?: string;
  appVersion?: string;
  correlationId?: string;
  entityType?: string;
  entityId?: string;
  properties: Record<string, unknown>;
  occurredAt: string;
  ingestedAt: string;
  source: string;
  status: 'accepted' | 'rejected';
  idempotencyKey?: string;
}

export interface AnalyticsEventIngestion {
  eventName: string;
  category: AnalyticsEventCategory;
  eventVersion?: number;
  actorUserId?: string;
  anonymousId?: string;
  sessionId?: string;
  deviceId?: string;
  platform?: string;
  appVersion?: string;
  correlationId?: string;
  entityType?: string;
  entityId?: string;
  properties?: Record<string, unknown>;
  occurredAt?: string;
  source?: string;
  idempotencyKey?: string;
}

export interface AnalyticsEventQuery {
  actorUserId?: string;
  eventName?: string;
  category?: AnalyticsEventCategory;
  entityType?: string;
  entityId?: string;
  sessionId?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export interface AnalyticsAggregate {
  key: string;
  count: number;
}

export interface AnalyticsSummary {
  totalEvents: number;
  byCategory: AnalyticsAggregate[];
  byEventName: AnalyticsAggregate[];
  dailyCounts: AnalyticsAggregate[];
}
