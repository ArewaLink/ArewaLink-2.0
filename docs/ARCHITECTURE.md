# ArewaLink 2.0 — System Architecture

## 1. Ecosystem Overview
ArewaLink 2.0 is organized as a unified monorepo with strict domain boundaries and unidirectional dependencies:

```
                      +-------------------+
                      |   Mobile (Flutter)|
                      +---------+---------+
                                |
                      +---------v---------+
                      |     Web (React)   |
                      +---------+---------+
                                |
                      +---------v---------+
                      |   Admin (React)   |
                      +---------+---------+
                                |
               (REST API / WebSocket Realtime)
                                |
                      +---------v---------+
                      |   API (NestJS)    |
                      +----+---------+----+
                           |         |
              +------------v---+ +---v------------+
              | PostgreSQL 16+ | |  Redis 7+      |
              | (Durable DB)   | |  (State/Cache) |
              +----------------+ +----------------+
```

---

## 2. Monorepo Structural Boundaries

### Applications (`apps/`)
- `apps/mobile`: Cross-platform Flutter mobile client (iOS/Android).
- `apps/web`: React-based web client for browser-based messaging and collaboration.
- `apps/admin`: Operational back-office dashboard for moderation, audits, and diagnostics.
- `apps/api`: NestJS enterprise backend application orchestrating modular business domains.

### Shared Packages (`packages/`)
- `packages/design-system`: Shared design tokens (colors, typography, spacing, radius, elevations) for multi-platform parity.
- `packages/shared-types`: Common TypeScript interfaces, enums, DTO schemas, and WebSocket event definitions.
- `packages/api-client`: Typed client SDK interfaces and endpoint request/response contracts.
- `packages/config`: Centralized schema validation and configuration parser.

### Core Data & Infra (`database/` & `infrastructure/`)
- `database/`: PostgreSQL migration scripts, seeders, and relational schema models.
- `infrastructure/`: Docker Compose configurations, Redis state setup, and deployment templates.

---

## 3. Dependency Rules
1. `apps/*` may depend on `packages/*`.
2. `packages/*` MUST NOT depend on `apps/*`.
3. `packages/shared-types` has ZERO external dependencies.
4. Business logic belongs to domain services in `apps/api`, not presentation components.

---

## 4. Step 03 — Identity, Authentication & Session Architecture

### Core Identity Entities
- **Accounts (`accounts` table)**: Private authentication root entity containing phone number (E.164), email, role, and salted PBKDF2-SHA512 password hash.
- **Profiles (`profiles` table)**: Public profile information containing handle/username, display name, avatar, bio, status message, verified badge, and privacy preferences.
- **Device Sessions (`device_sessions` table)**: Active authenticated client sessions with unique device IDs, platform types, client IP, heartbeat timestamps, and SHA-256 hashed refresh tokens.

### Cryptographic Security Specs
- **Password Hashes**: PBKDF2 with SHA-512, 100,000 iterations, 32-byte cryptographically secure random salt, verified using constant-time comparison (`timingSafeEqual`).
- **Access Tokens**: Short-lived (15 minutes) HMAC-SHA256 JWT tokens containing `userId`, `sessionId`, `role`, and `deviceId`.
- **Refresh Tokens**: Cryptographically random 48-byte URL-safe tokens stored as SHA-256 hashes in the database with strict single-use rotation.
- **Session Revocation**: Instant revocation of individual devices or all concurrent active devices with immediate guard enforcement.

---

## 5. Step 06 — Conversation Architecture & One-to-One Messaging Foundation

### Structural Entities
1. **Conversation (`conversations`)**: Core conversation entity supporting extensible types (`direct`, `group`, `channel`). Direct conversations enforce deterministic unique pair constraints via `direct_key = "direct:" + min(userIdA, userIdB) + ":" + max(userIdA, userIdB)`.
2. **Conversation Members (`conversation_members`)**: Decoupled member relation permitting future expansion to groups without schema rewrites. Stores per-member read pointers (`last_read_message_id`), mute status (`is_muted`), and role.
3. **Messages (`messages`)**: Normalized message table supporting message status lifecycle (`sending`, `sent`, `delivered`, `read`), author identification, content limits (up to 4,000 characters), and client-generated idempotency keys (`client_message_id`).

### Mobile Chat Layout Protection (Zero-Width Composer Fix)
- In Flutter (`direct_chat_screen.dart`), the composer layout explicitly validates constraints using a non-collapsing `Container(constraints: const BoxConstraints(minHeight: 56))` within a horizontal `Row`, wrapping the `TextField` in an `Expanded` widget, and configuring `resizeToAvoidBottomInset: true` on the `Scaffold`. This permanently avoids the legacy layout issue where the text input could collapse to zero width during keyboard transitions.

---

## 6. Step 07 — Realtime Messaging, Presence, Ephemeral Typing & Receipt Lifecycle

### Realtime Architecture
1. **WebSocket Gateway**: Single gateway for room authorization, heartbeat/ping management, and bi-directional events.
2. **Ephemeral Typing**: Debounced typing indicators expiring automatically after 3 seconds, avoiding persistent storage overhead.
3. **Receipt Lifecycle**: Strict state machine transitioning messages through `sending` -> `sent` -> `delivered` -> `read`, syncing unread counters across all active user sessions.
4. **Presence Management**: Multi-device connection tracking with automatic fallback to offline status when the last device disconnects.

---

## 7. Step 08 — Media Messaging, Attachments & Secure Upload Pipeline Foundation

### Core Storage & Upload Pipeline
1. **Storage Abstraction (`StorageService`)**:
   - Clean provider-agnostic interface (`local` file system in dev; extensible to S3-compatible object stores via standard environment configurations).
   - Scoped storage paths: `users/:userId/conversations/:conversationId/:timestamp_:uuid.:ext`.
   - Never exposes internal storage keys to the public; serves content through authenticated streaming endpoints with Anti-IDOR validation.
2. **Multi-Stage Secure Upload Flow**:
   - **Step 1 - Init**: Client requests an upload session with metadata (`originalFileName`, `mimeType`, `fileSizeBytes`, `mediaCategory`, `conversationId`). Validates category size limits and filename safety. Returns unique `attachmentId` and scoped storage path.
   - **Step 2 - Upload**: Authenticated user streams raw bytes. Backend verifies file magic bytes/signatures against declared MIME type, writes to isolated storage, transitions status to `READY`, and computes SHA-256 checksum.
   - **Step 3 - Message Link**: Client sends a message referencing `attachmentIds`. The message automatically inherits the media type (e.g. `IMAGE`, `VIDEO`, `AUDIO`, `DOCUMENT`, `FILE`) and is broadcast via realtime events.
3. **Anti-IDOR & Access Control**:
   - Attachment upload, retrieval, and streaming require conversation membership authorization or direct ownership.
   - Unauthorized attempts by non-members or blocked contacts are rejected with `403 FORBIDDEN`.
4. **Resilient Attachment Status Lifecycle**:
   - `initializing` -> `uploading` -> `uploaded` -> `processing` -> `ready` (with `failed` / `cancelled` paths).

---

## 8. Step 09 — Group Conversations, Membership Management & Admin Roles

### Architecture & RBAC Design
1. **Unified Schema Extension**:
   - Groups utilize the same foundational `conversations` and `conversation_members` tables without duplicating messaging infrastructure.
   - Conversation `type` is set to `'group'`.
   - Granular group permissions (`onlyAdminsCanPost`, `onlyAdminsCanInvite`, `onlyAdminsCanEditInfo`) are persisted directly on the conversation record as structured JSONB.
2. **Authoritative Role Hierarchy**:
   - Three distinct roles: `owner` > `admin` > `member`.
   - The creator is assigned `owner` role upon group creation.
   - Owners can promote members to `admin` or demote `admin` to `member`.
   - Admins can manage standard members, but cannot touch other admins or the owner.
   - Ownership transfer gracefully promotes the new owner and transitions the former owner to `admin`.
3. **Realtime Broadcast Integration**:
   - Group lifecycle mutations emit strongly-typed room events (`group:member_added`, `group:member_removed`, `group:member_left`, `group:role_updated`, `group:ownership_transferred`, `group:updated`, `group:disbanded`) to the `conversation:<id>` room.
   - Connected clients instantly update member rosters, role tags, and posting permissions without manual refreshing.
4. **Client Experience (Web & Mobile Flutter)**:
   - Web interface: Full group creation dialog, member management modal, group info drawer, and role badges.
   - Mobile Flutter interface: Dedicated `GroupChatScreen`, `GroupInfoScreen`, group badging in `ChatListScreen`, and admin-only composer banner when restricted.



