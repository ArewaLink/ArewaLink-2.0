# ArewaLink 2.0 Broadcast Channels (Step 16)

## Domain

Broadcast channels are dedicated one-to-many surfaces. Subscribers are not conversation members. A channel has one authoritative owner in the current foundation, public/private visibility, active/deleted status, subscriber relationships, canonical publications, and a subscriber-level last-read publication cursor.

## Persistence

Migration 015 adds `broadcast_channels`, `channel_subscriptions`, and `channel_publications`. Publications are stored once per channel; no per-subscriber publication rows are created. Subscription uniqueness is enforced by `(channel_id, account_id)`, and publication retries can use `(channel_id, client_publication_id)` idempotency.

## Authorization

Channel creation and publication are owner-authorized. Public discovery excludes private/deleted channels. Subscription requires an active account and rejects blocked owner/subscriber relationships. Publication retrieval requires channel visibility authorization and an active subscription for private channels. The server assigns publication IDs and timestamps.

## Pagination and catch-up

Publications are ordered by `published_at DESC, id DESC` and retrieved with a bounded limit plus an `after` publication cursor. Realtime delivery is an optimization; persistent publication retrieval supports reconnect catch-up.

## Realtime

The existing `RealtimeService` exposes authorized `channel:<id>` room subscription and publication broadcast primitives. The current transport remains process-local, so realtime delivery is best-effort; persistent publications are authoritative. No Redis, queue, or distributed fanout infrastructure is introduced in Step 16.

## Clients

The web Groups & Channels shell tab provides discovery, subscription, publication feed, and owner publishing using the existing design system. Flutter exposes a minimal channel entry point while its API transport remains outside the current mobile foundation.

## Scope boundary

Communities, federated groups, governance, moderation, advanced status audience controls, and distributed fanout remain future roadmap work.
