import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { SearchController } from '../../apps/api/src/modules/search/search.controller.ts';
import { InMemorySearchIntelligenceRepository } from '../../apps/api/src/modules/search/search-intelligence.repository.ts';
import { SearchService } from '../../apps/api/src/modules/search/search.service.ts';

export async function testStep47SearchRankingAndRecommendationIntelligence(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 47: Search Ranking & Recommendation Intelligence';

  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();

    const service = new SearchService(store, new InMemorySearchIntelligenceRepository());
    const controller = new SearchController(service);
    const telemetry = (service as any).intelligenceRepository as InMemorySearchIntelligenceRepository;

    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const outsiderId = 'a3333333-3333-4333-8333-333333333333';

    const normalizedSearch = await service.search(memberId, { query: '  AMINA  ', scope: 'users', limit: 5, offset: 0 });
    if (!normalizedSearch.success || normalizedSearch.data?.results.length === 0) {
      throw new Error('Search query normalization should yield user results');
    }

    const searchEvents = telemetry.listSearchEvents();
    if (searchEvents.length !== 1) {
      throw new Error('A successful search produces exactly one search event');
    }
    const searchEvent = searchEvents[0];
    if (searchEvent.eventName !== 'search.performed' || searchEvent.userId !== memberId || searchEvent.queryText !== 'amina' || searchEvent.scope !== 'users' || searchEvent.resultCount !== normalizedSearch.data.results.length) {
      throw new Error('Search telemetry payload should reflect the normalized search request and returned results');
    }

    const repeatSearch = await service.search(memberId, { query: '  AMINA  ', scope: 'users', limit: 5, offset: 0 });
    if (!repeatSearch.success) {
      throw new Error('The same search request should succeed deterministically');
    }
    if (telemetry.listSearchEvents().length !== 1) {
      throw new Error('Repeating the identical search should not create a duplicate logical event');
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
    const invalidStatusCode = 'statusCode' in invalidQuery ? invalidQuery.statusCode : undefined;
    if (invalidStatusCode !== 400) {
      throw new Error('Search should reject short/invalid queries');
    }
    if (telemetry.listSearchEvents().length !== 2) {
      throw new Error('Invalid search queries should not create telemetry events');
    }

    const recommendationResponse = service.getRecommendations(memberId, { type: 'people', limit: 5, offset: 0 });
    if (!recommendationResponse.success || recommendationResponse.data?.results.length === 0) {
      throw new Error('Recommendation generation should return discoverable candidates');
    }

    const recommendationEvents = telemetry.listRecommendationEvents();
    if (recommendationEvents.length !== recommendationResponse.data.results.length) {
      throw new Error('A successful recommendation request produces one event per returned recommendation');
    }
    for (const candidate of recommendationResponse.data.results) {
      const candidateEvent = recommendationEvents.find((event) => event.entityType === candidate.entityType && event.entityId === candidate.id && event.score === candidate.score && event.recommendationType === 'people');
      if (!candidateEvent || candidateEvent.explanation.length === 0) {
        throw new Error('Recommendation event fields should match the returned recommendation candidate');
      }
    }

    const recommendationRanking = service.getRecommendations(memberId, { type: 'people', limit: 5, offset: 0 });
    if (!recommendationRanking.success || recommendationRanking.data?.results.length === 0) {
      throw new Error('Recommendation request should succeed');
    }
    if (recommendationResponse.data?.results[0].score < recommendationResponse.data?.results[1]?.score) {
      throw new Error('Recommendation ordering should place higher-score candidates first');
    }
    if (telemetry.listRecommendationEvents().length !== recommendationResponse.data.results.length) {
      throw new Error('Repeating the identical recommendation request should not create duplicate logical events');
    }

    const invalidRecommendation = service.getRecommendations(memberId, { type: 'not-real' as any, limit: 5, offset: 0 });
    if (invalidRecommendation.success) {
      throw new Error('Recommendation request should reject unsupported types');
    }
    if (telemetry.listRecommendationEvents().length !== recommendationResponse.data.results.length) {
      throw new Error('Invalid recommendation requests should not create telemetry events');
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
    const emptyStatusCode = 'statusCode' in emptyQuery ? emptyQuery.statusCode : undefined;
    if (emptyQuery.success || emptyStatusCode !== 400) {
      throw new Error('Empty search query should be rejected');
    }

    const emptyQueryCount = telemetry.listSearchEvents().length;
    if (emptyQueryCount !== 2) {
      throw new Error('Empty search queries should not create telemetry events');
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
