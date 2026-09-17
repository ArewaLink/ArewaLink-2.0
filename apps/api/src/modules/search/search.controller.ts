import {
    ApiErrorEnvelope,
    ApiResponseEnvelope,
    GlobalSearchQuery,
    GlobalSearchResponse,
    GlobalSearchScope,
    RecommendationRequest,
    RecommendationResponse,
} from '../../../../../packages/shared-types/src/index.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { SearchService } from './search.service.ts';

export class SearchController {
    constructor(private searchService: SearchService = new SearchService()) { }

    private createMeta() {
        return { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` };
    }

    /** GET /api/v1/search?q=...&scope=...&limit=...&offset=... */
    async search(
        authHeader: string | undefined,
        query: string,
        scope?: GlobalSearchScope,
        limit?: number,
        offset?: number
    ): Promise<ApiResponseEnvelope<GlobalSearchResponse> | ApiErrorEnvelope> {
        const auth = AuthGuard.authenticate(authHeader);
        if (!auth.authenticated || !auth.user) return auth.error!;

        const validScopes: GlobalSearchScope[] = ['all', 'users', 'conversations', 'messages', 'groups', 'channels', 'communities'];
        if (scope && !validScopes.includes(scope)) {
            return {
                success: false,
                statusCode: 400,
                error: { code: 'SEARCH_VALIDATION_ERROR', message: 'Unsupported search scope' },
                meta: this.createMeta(),
            };
        }

        const request: GlobalSearchQuery = { query, scope, limit, offset };
        const result = await this.searchService.search(auth.user.userId, request);
        if ('error' in result) {
            return {
                success: false,
                statusCode: result.statusCode || 400,
                error: { code: 'SEARCH_VALIDATION_ERROR', message: result.error || 'Search failed' },
                meta: this.createMeta(),
            };
        }

        return {
            success: true,
            statusCode: 200,
            data: result.data,
            meta: {
                ...this.createMeta(),
                pagination: {
                    page: Math.floor((result.data.offset || 0) / result.data.limit) + 1,
                    limit: result.data.limit,
                    total: result.data.total,
                    totalPages: Math.ceil(result.data.total / result.data.limit),
                },
            },
        };
    }

    async getRecommendations(
        authHeader: string | undefined,
        filters: RecommendationRequest = {}
    ): Promise<ApiResponseEnvelope<RecommendationResponse> | ApiErrorEnvelope> {
        const auth = AuthGuard.authenticate(authHeader);
        if (!auth.authenticated || !auth.user) return auth.error!;

        const request: RecommendationRequest = {
            type: filters.type || 'people',
            query: filters.query,
            limit: filters.limit,
            offset: filters.offset,
        };

        const result = this.searchService.getRecommendations(auth.user.userId, request);
        if ('error' in result) {
            return {
                success: false,
                statusCode: result.statusCode || 400,
                error: { code: 'RECOMMENDATION_VALIDATION_ERROR', message: result.error || 'Recommendation generation failed' },
                meta: this.createMeta(),
            };
        }

        return {
            success: true,
            statusCode: 200,
            data: result.data,
            meta: {
                ...this.createMeta(),
                pagination: {
                    page: Math.floor((result.data.offset || 0) / result.data.limit) + 1,
                    limit: result.data.limit,
                    total: result.data.total,
                    totalPages: Math.ceil(result.data.total / result.data.limit),
                },
            },
        };
    }
}
