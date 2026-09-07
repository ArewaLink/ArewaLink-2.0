import { AuthStore } from '../auth/auth.store.ts';
import { GlobalSearchQuery, GlobalSearchResponse } from '../../../../../packages/shared-types/src/index.ts';

export interface SearchRepository {
    search(callerId: string, query: GlobalSearchQuery): GlobalSearchResponse | Promise<GlobalSearchResponse>;
}

export class InMemorySearchRepository implements SearchRepository {
    constructor(private store: AuthStore = AuthStore.getInstance()) { }

    search(callerId: string, query: GlobalSearchQuery): GlobalSearchResponse {
        const result = this.store.globalSearch(
            callerId,
            query.query,
            query.scope || 'all',
            query.limit || 20,
            query.offset || 0
        );
        if (!result.success || !result.data) {
            throw Object.assign(new Error(result.error || 'Search failed'), { statusCode: result.statusCode || 400 });
        }
        return result.data;
    }
}
