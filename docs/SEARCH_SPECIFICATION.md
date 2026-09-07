# ArewaLink 2.0 Global Search & Discovery (Step 14)

## Scope

Step 14 searches the existing public user directory, conversations accessible to the authenticated caller, groups the caller belongs to, and searchable text messages in those conversations. Broadcast channels, communities, presence hardening, recommendation ranking, and external search engines are out of scope.

## API

`GET /api/v1/search?q=<query>&scope=<all|users|conversations|messages|groups>&limit=<n>&offset=<n>` is represented by `SearchController.search`. Requests require the existing access-token guard. Queries are normalized, require at least two characters, are bounded to 50 results per page, and return `hasMore` pagination metadata.

The response uses shared contracts in `packages/shared-types/src/search.ts` and categorizes results as `user`, `conversation`, `group`, or `message`.

## Authorization and privacy

User results reuse Step 05 `searchDiscoverableUsers`, preserving active-account, self-exclusion, privacy masking, and bidirectional block checks. Conversation and group results are drawn only from the caller's active memberships. Message results are restricted to those conversations and exclude deleted messages and messages hidden with `deletedFor`.

No channel or community entity is introduced. Existing group search is membership-scoped; private groups are not globally discoverable.

## Ordering and performance

The current foundation uses deterministic relevance tiers (exact, prefix, and contains) followed by timestamp ordering, bounded result sets, and offset pagination. Migration 013 adds lower-case identity/title indexes and a PostgreSQL simple-language message search index. An external search platform is intentionally deferred.

## Clients

The web shell's existing search input is connected to `GlobalSearchView` with 250ms debounce, stale-request cancellation, categorized results, and empty/error states. Flutter's existing shell search action opens `GlobalSearchScreen` with debounce, loading, empty, clear, and offline states.

The current Flutter package has no API client or HTTP transport dependency, so live mobile result retrieval remains a documented integration limitation. The screen does not fabricate search results.

## Tests

`tests/search/search.test.ts` covers user search, block isolation, authorized message search, unauthorized conversation protection, pagination, deleted-message exclusion, invalid query handling, and authentication rejection. It is registered in the existing foundation runner.

`npm.cmd run test:db` verifies a PostgreSQL connection and the `arewalink_v2_db` identity, then creates isolated Step 14 fixtures within a single transaction. It verifies scoped search, block filtering, pagination, and deleted-message exclusion before rolling the transaction back. No permanent test data is created, and the default unit suite remains in-memory.

## Runtime Database Boundary

Only Step 14 search can use the PostgreSQL repository when `SEARCH_REPOSITORY=postgres`. Authentication, contacts, conversations, messages, media, notifications, calls, statuses, and realtime state remain backed by `AuthStore` until separately authorized work migrates them.

The PostgreSQL provider uses `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL_MODE`, `DB_POOL_MIN`, and `DB_POOL_MAX`. Local runtime configuration must target `arewalink_v2_db`; `arewalink_db` is legacy and is not a valid runtime target. Credentials belong only in an untracked local environment file or process environment.
