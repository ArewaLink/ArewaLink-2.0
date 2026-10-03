import { createHash } from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import { RecommendationCandidate, SearchExplanation } from '../../../../../packages/shared-types/src/index.ts';
import { getDatabasePool } from '../database/database.provider.ts';

export interface SearchEventRecord {
    userId?: string | null;
    eventName: string;
    entityType?: string | null;
    entityId?: string | null;
    queryText?: string | null;
    scope?: string | null;
    resultCount?: number | null;
    metadata?: Record<string, unknown>;
    occurredAt?: string;
    idempotencyKey?: string;
}

export interface RecommendationEventRecord {
    userId?: string | null;
    recommendationType: string;
    entityType: string;
    entityId: string;
    score: number;
    explanation: SearchExplanation[];
    metadata?: Record<string, unknown>;
    occurredAt?: string;
    idempotencyKey?: string;
}

export interface SearchIntelligenceRepository {
    recordSearchEvent(event: SearchEventRecord): Promise<SearchEventRecord>;
    recordRecommendationEvent(event: RecommendationEventRecord): Promise<RecommendationEventRecord>;
}

export function buildSearchEventIdempotencyKey(input: {
    callerId?: string | null;
    normalizedQuery?: string | null;
    scope?: string | null;
    offset?: number | null;
    limit?: number | null;
}): string {
    const source = JSON.stringify({
        callerId: input.callerId ?? null,
        normalizedQuery: input.normalizedQuery ?? '',
        scope: input.scope ?? 'all',
        offset: Number(input.offset ?? 0),
        limit: Number(input.limit ?? 0),
    });
    return createHash('sha256').update(source).digest('hex');
}

export function buildRecommendationEventIdempotencyKey(input: {
    callerId?: string | null;
    recommendationType?: string | null;
    normalizedQuery?: string | null;
    offset?: number | null;
    limit?: number | null;
    entityType?: string | null;
    entityId?: string | null;
}): string {
    const source = JSON.stringify({
        callerId: input.callerId ?? null,
        recommendationType: input.recommendationType ?? null,
        normalizedQuery: input.normalizedQuery ?? '',
        offset: Number(input.offset ?? 0),
        limit: Number(input.limit ?? 0),
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
    });
    return createHash('sha256').update(source).digest('hex');
}

function toStableJson(value: unknown): string {
    return JSON.stringify(normalizeJson(value));
}

function normalizeJson(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(normalizeJson);
    if (value && typeof value === 'object') {
        return Object.fromEntries(
            Object.keys(value as Record<string, unknown>)
                .sort()
                .map((key) => [key, normalizeJson((value as Record<string, unknown>)[key])])
        );
    }
    return value;
}

export class InMemorySearchIntelligenceRepository implements SearchIntelligenceRepository {
    private readonly searchEvents = new Map<string, SearchEventRecord>();
    private readonly recommendationEvents = new Map<string, RecommendationEventRecord>();

    recordSearchEventSync(event: SearchEventRecord): SearchEventRecord {
        const normalized = {
            ...event,
            userId: event.userId ?? null,
            eventName: event.eventName,
            entityType: event.entityType ?? null,
            entityId: event.entityId ?? null,
            queryText: event.queryText ?? null,
            scope: event.scope ?? 'all',
            resultCount: event.resultCount ?? 0,
            metadata: { ...(event.metadata ?? {}) },
            occurredAt: event.occurredAt ?? new Date().toISOString(),
            idempotencyKey: event.idempotencyKey ?? buildSearchEventIdempotencyKey({
                callerId: event.userId ?? null,
                normalizedQuery: event.queryText ?? null,
                scope: event.scope ?? 'all',
                offset: (event.metadata as Record<string, unknown> | undefined)?.offset as number | undefined,
                limit: (event.metadata as Record<string, unknown> | undefined)?.limit as number | undefined,
            }),
        };

        const existing = this.searchEvents.get(normalized.idempotencyKey);
        if (existing) {
            return existing;
        }

        this.searchEvents.set(normalized.idempotencyKey, normalized);
        return normalized;
    }

    async recordSearchEvent(event: SearchEventRecord): Promise<SearchEventRecord> {
        return this.recordSearchEventSync(event);
    }

    recordRecommendationEventSync(event: RecommendationEventRecord): RecommendationEventRecord {
        const normalized = {
            ...event,
            userId: event.userId ?? null,
            recommendationType: event.recommendationType,
            entityType: event.entityType,
            entityId: event.entityId,
            score: Number(event.score),
            explanation: Array.isArray(event.explanation) ? event.explanation : [],
            metadata: { ...(event.metadata ?? {}) },
            occurredAt: event.occurredAt ?? new Date().toISOString(),
            idempotencyKey: event.idempotencyKey ?? buildRecommendationEventIdempotencyKey({
                callerId: event.userId ?? null,
                recommendationType: event.recommendationType,
                normalizedQuery: (event.metadata as Record<string, unknown> | undefined)?.query as string | undefined,
                offset: (event.metadata as Record<string, unknown> | undefined)?.offset as number | undefined,
                limit: (event.metadata as Record<string, unknown> | undefined)?.limit as number | undefined,
                entityType: event.entityType,
                entityId: event.entityId,
            }),
        };

        const existing = this.recommendationEvents.get(normalized.idempotencyKey);
        if (existing) {
            return existing;
        }

        this.recommendationEvents.set(normalized.idempotencyKey, normalized);
        return normalized;
    }

    async recordRecommendationEvent(event: RecommendationEventRecord): Promise<RecommendationEventRecord> {
        return this.recordRecommendationEventSync(event);
    }

    listSearchEvents(): SearchEventRecord[] {
        return [...this.searchEvents.values()];
    }

    listRecommendationEvents(): RecommendationEventRecord[] {
        return [...this.recommendationEvents.values()];
    }
}

type SearchEventRow = {
    id: string;
    user_id: string | null;
    event_name: string;
    entity_type: string | null;
    entity_id: string | null;
    query_text: string | null;
    scope: string | null;
    result_count: number | null;
    metadata: Record<string, unknown> | null;
    occurred_at: string;
    idempotency_key: string;
};

type RecommendationEventRow = {
    id: string;
    user_id: string | null;
    recommendation_type: string;
    entity_type: string;
    entity_id: string;
    score: number | string | null;
    explanation: SearchExplanation[] | null;
    metadata: Record<string, unknown> | null;
    occurred_at: string;
    idempotency_key: string;
};

function isMissingTableError(error: any): boolean {
    const code = String(error?.code ?? '');
    return code === '42P01' || code === '42703' || /relation .* does not exist/i.test(String(error?.message ?? ''));
}

function mapSearchEventRow(row: SearchEventRow): SearchEventRecord {
    return {
        userId: row.user_id ?? null,
        eventName: row.event_name,
        entityType: row.entity_type ?? null,
        entityId: row.entity_id ?? null,
        queryText: row.query_text ?? null,
        scope: row.scope ?? 'all',
        resultCount: row.result_count ?? 0,
        metadata: row.metadata ?? {},
        occurredAt: new Date(row.occurred_at).toISOString(),
        idempotencyKey: row.idempotency_key,
    };
}

function mapRecommendationEventRow(row: RecommendationEventRow): RecommendationEventRecord {
    return {
        userId: row.user_id ?? null,
        recommendationType: row.recommendation_type,
        entityType: row.entity_type,
        entityId: row.entity_id,
        score: Number(row.score ?? 0),
        explanation: Array.isArray(row.explanation) ? row.explanation : [],
        metadata: row.metadata ?? {},
        occurredAt: new Date(row.occurred_at).toISOString(),
        idempotencyKey: row.idempotency_key,
    };
}

export class PostgresSearchIntelligenceRepository implements SearchIntelligenceRepository {
    constructor(private pool: Pool | PoolClient = getDatabasePool()) { }

    async recordSearchEvent(event: SearchEventRecord): Promise<SearchEventRecord> {
        const idempotencyKey = event.idempotencyKey ?? buildSearchEventIdempotencyKey({
            callerId: event.userId ?? null,
            normalizedQuery: event.queryText ?? null,
            scope: event.scope ?? 'all',
            offset: (event.metadata as Record<string, unknown> | undefined)?.offset as number | undefined,
            limit: (event.metadata as Record<string, unknown> | undefined)?.limit as number | undefined,
        });
        const payload: SearchEventRecord = {
            ...event,
            userId: event.userId ?? null,
            eventName: event.eventName,
            entityType: event.entityType ?? null,
            entityId: event.entityId ?? null,
            queryText: event.queryText ?? null,
            scope: event.scope ?? 'all',
            resultCount: event.resultCount ?? 0,
            metadata: { ...(event.metadata ?? {}) },
            occurredAt: event.occurredAt ?? new Date().toISOString(),
            idempotencyKey,
        };

        try {
            const result = await this.pool.query<SearchEventRow>(
                `INSERT INTO search_events (user_id, event_name, entity_type, entity_id, query_text, scope, result_count, metadata, occurred_at, idempotency_key)
                 VALUES ($1::uuid, $2::text, $3::text, $4::uuid, $5::text, $6::text, $7::integer, $8::jsonb, $9::timestamptz, $10::text)
                 ON CONFLICT (idempotency_key) DO NOTHING
                 RETURNING *`,
                [payload.userId ?? null, payload.eventName, payload.entityType ?? null, payload.entityId ?? null, payload.queryText ?? null, payload.scope ?? 'all', payload.resultCount ?? 0, JSON.stringify(payload.metadata ?? {}), payload.occurredAt ? new Date(payload.occurredAt) : new Date(), idempotencyKey]
            );
            if (result.rows[0]) return mapSearchEventRow(result.rows[0]);

            const existing = await this.pool.query<SearchEventRow>(
                'SELECT * FROM search_events WHERE idempotency_key = $1::text LIMIT 1',
                [idempotencyKey]
            );
            return existing.rows[0] ? mapSearchEventRow(existing.rows[0]) : payload;
        } catch (error: any) {
            if (isMissingTableError(error)) {
                console.warn('Search telemetry table unavailable; ignoring search event.');
                return payload;
            }
            throw error;
        }
    }

    async recordRecommendationEvent(event: RecommendationEventRecord): Promise<RecommendationEventRecord> {
        const idempotencyKey = event.idempotencyKey ?? buildRecommendationEventIdempotencyKey({
            callerId: event.userId ?? null,
            recommendationType: event.recommendationType,
            normalizedQuery: (event.metadata as Record<string, unknown> | undefined)?.query as string | undefined,
            offset: (event.metadata as Record<string, unknown> | undefined)?.offset as number | undefined,
            limit: (event.metadata as Record<string, unknown> | undefined)?.limit as number | undefined,
            entityType: event.entityType,
            entityId: event.entityId,
        });
        const payload: RecommendationEventRecord = {
            ...event,
            userId: event.userId ?? null,
            recommendationType: event.recommendationType,
            entityType: event.entityType,
            entityId: event.entityId,
            score: Number(event.score ?? 0),
            explanation: Array.isArray(event.explanation) ? event.explanation : [],
            metadata: { ...(event.metadata ?? {}) },
            occurredAt: event.occurredAt ?? new Date().toISOString(),
            idempotencyKey,
        };

        try {
            const result = await this.pool.query<RecommendationEventRow>(
                `INSERT INTO recommendation_events (user_id, recommendation_type, entity_type, entity_id, score, explanation, metadata, occurred_at, idempotency_key)
                 VALUES ($1::uuid, $2::text, $3::text, $4::uuid, $5::numeric, $6::jsonb, $7::jsonb, $8::timestamptz, $9::text)
                 ON CONFLICT (idempotency_key) DO NOTHING
                 RETURNING *`,
                [payload.userId ?? null, payload.recommendationType, payload.entityType, payload.entityId, payload.score ?? 0, JSON.stringify(payload.explanation ?? []), JSON.stringify(payload.metadata ?? {}), payload.occurredAt ? new Date(payload.occurredAt) : new Date(), idempotencyKey]
            );
            if (result.rows[0]) return mapRecommendationEventRow(result.rows[0]);

            const existing = await this.pool.query<RecommendationEventRow>(
                'SELECT * FROM recommendation_events WHERE idempotency_key = $1::text LIMIT 1',
                [idempotencyKey]
            );
            return existing.rows[0] ? mapRecommendationEventRow(existing.rows[0]) : payload;
        } catch (error: any) {
            if (isMissingTableError(error)) {
                console.warn('Recommendation telemetry table unavailable; ignoring recommendation event.');
                return payload;
            }
            throw error;
        }
    }
}

export type SearchTelemetryItem = SearchEventRecord;
export type RecommendationTelemetryItem = RecommendationEventRecord;

export function isRecommendationEventCandidate(candidate: RecommendationCandidate): boolean {
    return !!candidate && !!candidate.id && !!candidate.entityType;
}
