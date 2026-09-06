# ArewaLink 2.0 Status / Stories (Step 13)

## Lifecycle
Statuses are created as `active` records with a server-generated `publishedAt` and `expiresAt` exactly 24 hours later. The `AuthStore` checks server time on reads and the `StatusService` sweeps expired records every 60 seconds. Expired and deleted statuses are excluded from feeds and direct retrieval.

The durable PostgreSQL shape is defined in migration 012: `statuses`, `status_views`, and `status_reactions`. The current executable foundation uses the existing in-memory store used by the repository tests; PostgreSQL wiring remains a deployment task.

## Privacy
The default audience is `my_connections`. The server evaluates visibility for every feed, retrieval, view, reaction, and reply operation. Public, connection, and custom audiences are supported. Exclusions and bidirectional blocks are applied before content is returned. Viewer lists are owner-only.

## Media
Statuses reference existing ready attachments by ID. The status store verifies attachment ownership, readiness, and image/video category. It does not create a second upload system or store binary media in the status record.

## APIs
`StatusController` provides authenticated operations for creating, reading, deleting, viewing, reacting, replying through the existing message service, retrieving viewers, and sweeping expired records. Response envelopes follow the existing API convention.

## Realtime and notifications
The existing `RealtimeService` emits `status:created`, `status:viewed`, `status:reaction`, `status:reaction_removed`, `status:reply`, `status:deleted`, and `status:expired`. Status reactions and replies use the existing `NotificationsService`.

## Flutter foundation
`apps/mobile/lib/screens/status_screen.dart` provides the hub and viewer foundation, reachable from the existing Chats screen. It includes recent/viewed grouping, empty state, pull-to-refresh, text creation, progress, pause/resume, and close controls. Live API/socket/media integration is pending because the current Flutter app has no API client, Socket.IO, or WebRTC/media dependencies.

## Verification
Focused status coverage is in `tests/status/status.test.ts` and is registered in the existing runner. It covers creation, visibility, blocked access, view deduplication, reactions, ownership, and server-authoritative expiration.

## Infrastructure limitation
Cloud object storage, PostgreSQL runtime wiring, Redis-backed expiration scheduling, and production push/realtime transport are not executable in the current foundation checkout. Local tests must not be interpreted as production verification.
