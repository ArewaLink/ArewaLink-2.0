import { AuthStore } from '../auth/auth.store.ts';
import { GlobalSearchQuery, GlobalSearchResponse, RecommendationCandidate, RecommendationRequest, RecommendationResponse, SearchExplanation } from '../../../../../packages/shared-types/src/index.ts';
import { InMemorySearchRepository, SearchRepository } from './search.repository.ts';
import { PostgresSearchRepository } from './postgres-search.repository.ts';
import { buildRecommendationEventIdempotencyKey, buildSearchEventIdempotencyKey, InMemorySearchIntelligenceRepository, PostgresSearchIntelligenceRepository, SearchIntelligenceRepository } from './search-intelligence.repository.ts';

export class SearchService {
    private repository: SearchRepository;
    private readonly intelligenceRepository: SearchIntelligenceRepository;
    private readonly store: AuthStore;

    constructor(repositoryOrStore?: SearchRepository | AuthStore, intelligenceRepository?: SearchIntelligenceRepository) {
        this.store = repositoryOrStore instanceof AuthStore ? repositoryOrStore : AuthStore.getInstance();

        if (repositoryOrStore instanceof AuthStore) {
            this.repository = new InMemorySearchRepository(repositoryOrStore);
        } else if (repositoryOrStore) {
            this.repository = repositoryOrStore;
        } else if (process.env.SEARCH_REPOSITORY === 'postgres') {
            this.repository = new PostgresSearchRepository();
        } else {
            this.repository = new InMemorySearchRepository(this.store);
        }

        this.intelligenceRepository = intelligenceRepository ?? this.defaultIntelligenceRepository();
    }

    private defaultIntelligenceRepository(): SearchIntelligenceRepository {
        if (process.env.SEARCH_REPOSITORY === 'postgres' || this.repository instanceof PostgresSearchRepository) {
            return new PostgresSearchIntelligenceRepository();
        }
        return new InMemorySearchIntelligenceRepository();
    }

    public async search(callerId: string, query: GlobalSearchQuery):
        Promise<{ success: true; data: GlobalSearchResponse } | { success: false; error: string; statusCode: number }> {
        try {
            const result = await this.repository.search(callerId, query);
            await this.recordSearchTelemetry(callerId, query, result);
            return { success: true, data: result };
        } catch (error: any) {
            return { success: false, error: error?.message || 'Search failed', statusCode: error?.statusCode || 400 };
        }
    }

    public getRecommendations(callerId: string, request: RecommendationRequest = {}):
        | { success: true; data: RecommendationResponse }
        | { success: false; error: string; statusCode: number } {
        try {
            const type = request.type || 'people';
            if (!['people', 'communities', 'channels', 'all'].includes(type)) {
                return { success: false, error: 'Unsupported recommendation type', statusCode: 400 };
            }

            const normalizedQuery = this.normalizeQuery(request.query);
            if (normalizedQuery && normalizedQuery.length < 2) {
                return { success: false, error: 'Recommendation query must contain at least 2 characters', statusCode: 400 };
            }

            const limit = Math.min(Math.max(Math.floor(request.limit ?? 20), 1), 50);
            const offset = Math.max(Math.floor(request.offset ?? 0), 0);
            const candidates: RecommendationCandidate[] = [];

            if (type === 'all' || type === 'people') {
                this.collectUserRecommendations(callerId, normalizedQuery, candidates);
            }

            if (type === 'all' || type === 'communities') {
                this.collectCommunityRecommendations(callerId, normalizedQuery, candidates);
            }

            if (type === 'all' || type === 'channels') {
                this.collectChannelRecommendations(callerId, normalizedQuery, candidates);
            }

            candidates.sort((left, right) => {
                if (right.score !== left.score) return right.score - left.score;
                if (left.title !== right.title) return left.title.localeCompare(right.title);
                return left.id.localeCompare(right.id);
            });

            const page = candidates.slice(offset, offset + limit);
            this.recordRecommendationTelemetry(callerId, request, normalizedQuery, page, offset, limit, candidates.length).catch((error: any) => {
                console.warn('Recommendation telemetry persistence failed', error instanceof Error ? error.message : String(error));
            });

            return {
                success: true,
                data: {
                    results: page,
                    total: candidates.length,
                    limit,
                    offset,
                    hasMore: offset + limit < candidates.length,
                },
            };
        } catch (error: any) {
            return { success: false, error: error?.message || 'Recommendation generation failed', statusCode: error?.statusCode || 500 };
        }
    }

    private async recordSearchTelemetry(callerId: string, query: GlobalSearchQuery, result: GlobalSearchResponse): Promise<void> {
        const normalizedQuery = this.normalizeQuery(query.query);
        const scope = query.scope || 'all';
        const event = {
            userId: callerId,
            eventName: 'search.performed',
            queryText: normalizedQuery || null,
            scope,
            resultCount: result.results.length,
            metadata: {
                limit: query.limit ?? result.limit,
                offset: query.offset ?? result.offset,
                requestedScope: query.scope ?? null,
                resolvedScope: scope,
            },
            idempotencyKey: buildSearchEventIdempotencyKey({
                callerId,
                normalizedQuery,
                scope,
                offset: query.offset ?? result.offset,
                limit: query.limit ?? result.limit,
            }),
        };

        try {
            if (this.intelligenceRepository instanceof InMemorySearchIntelligenceRepository) {
                this.intelligenceRepository.recordSearchEventSync(event);
                return;
            }
            await this.intelligenceRepository.recordSearchEvent(event);
        } catch (error: any) {
            console.warn('Search telemetry persistence failed', error instanceof Error ? error.message : String(error));
        }
    }

    private async recordRecommendationTelemetry(
        callerId: string,
        request: RecommendationRequest,
        normalizedQuery: string,
        page: RecommendationCandidate[],
        offset: number,
        limit: number,
        total: number
    ): Promise<void> {
        const recommendationType = request.type || 'people';
        for (const candidate of page) {
            const event = {
                userId: callerId,
                recommendationType,
                entityType: candidate.entityType,
                entityId: candidate.id,
                score: candidate.score,
                explanation: candidate.explanation,
                metadata: {
                    query: normalizedQuery,
                    limit,
                    offset,
                    total,
                    type: recommendationType,
                },
                idempotencyKey: buildRecommendationEventIdempotencyKey({
                    callerId,
                    recommendationType,
                    normalizedQuery,
                    offset,
                    limit,
                    entityType: candidate.entityType,
                    entityId: candidate.id,
                }),
            };

            try {
                if (this.intelligenceRepository instanceof InMemorySearchIntelligenceRepository) {
                    this.intelligenceRepository.recordRecommendationEventSync(event);
                    continue;
                }
                await this.intelligenceRepository.recordRecommendationEvent(event);
            } catch (error: any) {
                console.warn('Recommendation telemetry persistence failed', error instanceof Error ? error.message : String(error));
            }
        }
    }

    private normalizeQuery(query?: string): string {
        return (query || '').trim().toLowerCase().replace(/^@/, '');
    }

    private collectUserRecommendations(callerId: string, normalizedQuery: string, results: RecommendationCandidate[]) {
        const allAccounts = this.store.listAccounts();

        for (const account of allAccounts) {
            if (account.id === callerId || account.status !== 'active') continue;
            if (this.store.isBlockedBidirectional(callerId, account.id)) continue;

            const profile = this.store.findProfileByUserId(account.id);
            if (!profile) continue;

            const relationshipStatus = this.store.getRelationshipStatusForUser(callerId, account.id);
            if (relationshipStatus === 'accepted' || relationshipStatus === 'pending_incoming' || relationshipStatus === 'pending_outgoing') continue;

            const handle = profile.handle.toLowerCase();
            const fullName = profile.fullName.toLowerCase();
            const explanation: SearchExplanation[] = [];
            let score = 0;

            if (!normalizedQuery) {
                score += 10;
                explanation.push({ code: 'personalized', label: 'Personalized discovery candidate' });
            } else {
                if (handle === normalizedQuery) {
                    score += 80;
                    explanation.push({ code: 'exact_match', label: 'Exact handle match' });
                } else if (handle.startsWith(normalizedQuery)) {
                    score += 58;
                    explanation.push({ code: 'prefix_match', label: 'Handle prefix match' });
                }

                if (fullName.includes(normalizedQuery)) {
                    score += 24;
                    explanation.push({ code: 'text_relevance', label: 'Name relevance' });
                } else if (handle.includes(normalizedQuery)) {
                    score += 18;
                    explanation.push({ code: 'text_relevance', label: 'Handle relevance' });
                }
            }

            const completeness = this.calculateProfileCompleteness(profile);
            score += completeness;
            if (completeness > 0) explanation.push({ code: 'profile_completeness', label: 'Profile completeness' });

            const recencyScore = this.calculateActivitySignal(account.lastLoginAt || profile.updatedAt);
            score += recencyScore;
            if (recencyScore > 0) explanation.push({ code: 'recent_activity', label: 'Recent activity' });

            if (profile.isVerified) {
                score += 8;
                explanation.push({ code: 'popular', label: 'Verified profile' });
            }

            if (relationshipStatus === 'none') {
                score += 4;
                explanation.push({ code: 'personalized', label: 'Open connection opportunity' });
            }

            if (score <= 0) continue;

            results.push({
                id: account.id,
                entityType: 'user',
                title: profile.fullName,
                subtitle: `@${profile.handle}`,
                score,
                explanation,
                metadata: {
                    relationshipStatus,
                    isVerified: profile.isVerified,
                    avatarUrl: profile.avatarUrl,
                    bio: profile.bio,
                },
            });
        }
    }

    private collectCommunityRecommendations(callerId: string, normalizedQuery: string, results: RecommendationCandidate[]) {
        const response = this.store.listCommunities(callerId, { query: normalizedQuery || undefined, limit: 100, offset: 0 });
        const communities = response.communities || [];

        for (const community of communities) {
            let score = 20;
            const explanation: SearchExplanation[] = [{ code: 'community_relevance', label: 'Accessible community' }];

            const name = community.name.toLowerCase();
            const slug = community.slug.toLowerCase();

            if (normalizedQuery) {
                if (name === normalizedQuery || slug === normalizedQuery) {
                    score += 60;
                    explanation.push({ code: 'exact_match', label: 'Exact community match' });
                } else if (name.startsWith(normalizedQuery) || slug.startsWith(normalizedQuery)) {
                    score += 40;
                    explanation.push({ code: 'prefix_match', label: 'Community name prefix match' });
                } else if (name.includes(normalizedQuery) || slug.includes(normalizedQuery)) {
                    score += 20;
                    explanation.push({ code: 'text_relevance', label: 'Community description relevance' });
                }
            }

            score += Math.min(community.memberCount || 0, 20) * 0.2;
            score += Math.min(community.groupCount || 0, 12) * 0.5;
            if (community.updatedAt) explanation.push({ code: 'fresh', label: 'Recent community updates' });

            results.push({
                id: community.id,
                entityType: 'community',
                title: community.name,
                subtitle: community.slug,
                score,
                explanation,
                metadata: { isMember: community.isMember, visibility: community.visibility, memberCount: community.memberCount },
            });
        }
    }

    private collectChannelRecommendations(callerId: string, normalizedQuery: string, results: RecommendationCandidate[]) {
        const response = this.store.listBroadcastChannels(callerId, { query: normalizedQuery || undefined, limit: 100, offset: 0 });
        const channels = response.channels || [];

        for (const channel of channels) {
            let score = 18;
            const explanation: SearchExplanation[] = [{ code: 'entity_type_relevance', label: 'Public channel discovery' }];

            const name = channel.name.toLowerCase();
            const slug = channel.slug.toLowerCase();

            if (normalizedQuery) {
                if (name === normalizedQuery || slug === normalizedQuery) {
                    score += 60;
                    explanation.push({ code: 'exact_match', label: 'Exact channel match' });
                } else if (name.startsWith(normalizedQuery) || slug.startsWith(normalizedQuery)) {
                    score += 40;
                    explanation.push({ code: 'prefix_match', label: 'Channel name prefix match' });
                } else if (name.includes(normalizedQuery) || slug.includes(normalizedQuery) || (channel.description || '').toLowerCase().includes(normalizedQuery)) {
                    score += 20;
                    explanation.push({ code: 'text_relevance', label: 'Channel relevance' });
                }
            }

            score += Math.min(channel.subscriberCount || 0, 20) * 0.25;
            if (channel.updatedAt) explanation.push({ code: 'fresh', label: 'Recently updated channel' });

            results.push({
                id: channel.id,
                entityType: 'channel',
                title: channel.name,
                subtitle: `#${channel.slug}`,
                score,
                explanation,
                metadata: { isSubscribed: channel.isSubscribed, visibility: channel.visibility, subscriberCount: channel.subscriberCount },
            });
        }
    }

    private calculateProfileCompleteness(profile: any): number {
        let score = 0;
        if (profile.avatarUrl) score += 10;
        if (profile.bio?.trim()) score += 10;
        if (profile.statusMessage?.trim()) score += 8;
        if (profile.phoneNumber?.trim()) score += 8;
        if (profile.isVerified) score += 6;
        return Math.min(score, 30);
    }

    private calculateActivitySignal(timestamp?: string): number {
        if (!timestamp) return 0;
        const ageHours = (Date.now() - Date.parse(timestamp)) / 3600000;
        if (Number.isNaN(ageHours)) return 0;
        if (ageHours <= 24) return 12;
        if (ageHours <= 168) return 8;
        if (ageHours <= 720) return 4;
        return 0;
    }
}
