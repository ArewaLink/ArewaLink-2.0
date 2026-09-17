import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { SearchController } from '../../apps/api/src/modules/search/search.controller.ts';
import { SearchService } from '../../apps/api/src/modules/search/search.service.ts';

export async function testStep47SearchRankingAndRecommendationIntelligence(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 47: Search Ranking & Recommendation Intelligence';

  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const service = new SearchService(store);
    const controller = new SearchController(service);

    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a3333333-3333-4333-8333-333333333333';

    const normalizedSearch = await service.search(memberId, { query: '  AMINA  ', scope: 'users', limit: 5, offset: 0 });
    if (!normalizedSearch.success || normalizedSearch.data?.results.length === 0) {
      throw new Error('Search query normalization should yield user results');
    }

    const exactMatchResults = await service.search(memberId, { query: 'amina_yusuf', scope: 'users', limit: 10, offset: 0 });
    if (!exactMatchResults.success || !exactMatchResults.data?.results.some((result) => result.kind === 'user' && result.user.handle.toLowerCase() === 'amina_yusuf')) {
      throw new Error('Exact-handle matches should be available in the search results');
    }

    const first = await service.search(memberId, { query: 'amina', scope: 'users', limit: 5, offset: 0 });
    const second = await service.search(memberId, { query: 'amina', scope: 'users', limit: 5, offset: 0 });
    if (!first.success || !second.success) {
      throw new Error('Deterministic search requests should succeed');
    }
    if (JSON.stringify(first.data?.results) !== JSON.stringify(second.data?.results)) {
      throw new Error('Search ranking should be deterministic for identical inputs');
    }

    const invalidQuery = await service.search(ownerId, { query: 'x' });
    if (invalidQuery.success) {
      throw new Error('Search should reject short/invalid queries');
    }
    if (invalidQuery.success) throw new Error('Invalid query unexpectedly succeeded');
    if (!('statusCode' in invalidQuery) || invalidQuery.statusCode !== 400) {
      throw new Error('Search should reject short/invalid queries');
    }

    const recommendationResponse = service.getRecommendations(memberId, { type: 'people', limit: 5, offset: 0 });
    if (!recommendationResponse.success || recommendationResponse.data?.results.length === 0) {
      throw new Error('Recommendation generation should return discoverable candidates');
    }

    const recommendationRanking = service.getRecommendations(memberId, { type: 'people', limit: 5, offset: 0 });
    if (!recommendationRanking.success || recommendationRanking.data?.results.length === 0) {
      throw new Error('Recommendation request should succeed');
    }
    if (recommendationResponse.data?.results[0].score < recommendationResponse.data?.results[1]?.score) {
      throw new Error('Recommendation ordering should place higher-score candidates first');
    }

    const unauthenticatedSearch = await controller.search(undefined, 'amina');
    if (unauthenticatedSearch.success) {
      throw new Error('Unauthenticated search request should be rejected');
    }

    const unauthenticatedRecommendations = await controller.getRecommendations(undefined, { type: 'people', limit: 5, offset: 0 });
    if (unauthenticatedRecommendations.success) {
      throw new Error('Unauthenticated recommendations request should be rejected');
    }

    const emptyQuery = await service.search(memberId, { query: '', scope: 'users', limit: 5, offset: 0 });
    if (emptyQuery.success) {
      throw new Error('Empty search query should be rejected');
    }
    if (emptyQuery.success) throw new Error('Empty query unexpectedly succeeded');
    if (!('statusCode' in emptyQuery) || emptyQuery.statusCode !== 400) {
      throw new Error('Empty search query should be rejected');
    }

    return { name, passed: true };
  } catch (error: any) {
    return {
      name,
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

if (process.argv[1]?.includes('search-ranking-recommendation.test.ts')) {
  testStep47SearchRankingAndRecommendationIntelligence()
    .then((result) => {
      console.log('================================================================');
      console.log('STEP 47: Search Ranking & Recommendation Intelligence');
      console.log('================================================================');
      console.log(result.passed ? `✅ [PASS] ${result.name}` : `❌ [FAIL] ${result.name}: ${result.error}`);
      if (!result.passed) {
        process.exitCode = 1;
      }
    })
    .catch((error) => {
      console.error('Unhandled error in Step 47 test:', error);
      process.exitCode = 1;
    });
}

export {};
