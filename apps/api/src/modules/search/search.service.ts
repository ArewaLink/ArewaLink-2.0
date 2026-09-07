import { AuthStore } from '../auth/auth.store.ts';
import { GlobalSearchQuery, GlobalSearchResponse } from '../../../../../packages/shared-types/src/index.ts';
import { InMemorySearchRepository, SearchRepository } from './search.repository.ts';
import { PostgresSearchRepository } from './postgres-search.repository.ts';

export class SearchService {
    private repository: SearchRepository;

    constructor(repositoryOrStore?: SearchRepository | AuthStore) {
        if (repositoryOrStore instanceof AuthStore) {
            this.repository = new InMemorySearchRepository(repositoryOrStore);
        } else if (repositoryOrStore) {
            this.repository = repositoryOrStore;
        } else if (process.env.SEARCH_REPOSITORY === 'postgres') {
            this.repository = new PostgresSearchRepository();
        } else {
            this.repository = new InMemorySearchRepository();
        }
    }

    public search(callerId: string, query: GlobalSearchQuery):
        | { success: true; data: GlobalSearchResponse }
        | { success: false; error: string; statusCode: number }
        | Promise<{ success: true; data: GlobalSearchResponse } | { success: false; error: string; statusCode: number }> {
        try {
            const result = this.repository.search(callerId, query);
            if (result instanceof Promise) {
                return result
                    .then((data) => ({ success: true as const, data }))
                    .catch((error: any) => ({ success: false as const, error: error?.message || 'Search failed', statusCode: error?.statusCode || 400 }));
            }
            return { success: true, data: result };
        } catch (error: any) {
            return { success: false, error: error?.message || 'Search failed', statusCode: error?.statusCode || 400 };
        }
    }
}
