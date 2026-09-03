# ArewaLink 2.0 — Database Foundation Specification

## 1. Primary Engine
- **Engine:** PostgreSQL 16+
- **ORM / Query Layer:** TypeORM / Prisma / Drizzle with strict TypeScript mapping
- **Migration Strategy:** Version-controlled timestamped SQL migrations. Destructive schema alterations require double-confirmation and rollback scripts.

---

## 2. Database Core Design Principles
1. **Explicit Foreign Keys:** Enforce referential integrity at the database layer with deliberate cascading rules (`ON DELETE CASCADE` vs `ON DELETE RESTRICT`).
2. **Strict Timezone Handling:** All timestamp columns MUST use `TIMESTAMPTZ` (UTC).
3. **Indexing Justification:**
   - Primary Keys (`id` UUID v4 / ULID).
   - Foreign Keys (`user_id`, `conversation_id`).
   - Query filters (`created_at`, `status`, `phone_number`).
4. **UUID Identifiers:** Universally unique identifiers prevent sequential identifier enumeration attacks.

---

## 3. Core Relational Entities

### 3.1 `accounts` (Authentication & Security Root)
- `id`: `UUID PRIMARY KEY`
- `phone_number`: `VARCHAR(20) UNIQUE NOT NULL` (E.164 format)
- `email`: `VARCHAR(255) UNIQUE`
- `password_hash`: `VARCHAR(128) NOT NULL` (PBKDF2-SHA512 hex)
- `password_salt`: `VARCHAR(64) NOT NULL` (32-byte cryptographic hex)
- `role`: `VARCHAR(20) DEFAULT 'user'` (`user` | `admin` | `moderator`)
- `status`: `VARCHAR(20) DEFAULT 'active'` (`active` | `suspended` | `pending`)
- `is_phone_verified`: `BOOLEAN DEFAULT false`
- `failed_login_attempts`: `INT DEFAULT 0`
- `lockout_until`: `TIMESTAMPTZ`
- `created_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `updated_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.2 `profiles` (Public Identity & Display)
- `id`: `UUID PRIMARY KEY`
- `user_id`: `UUID UNIQUE REFERENCES accounts(id) ON DELETE CASCADE`
- `handle`: `VARCHAR(30) UNIQUE NOT NULL` (alphanumeric + underscores)
- `full_name`: `VARCHAR(100) NOT NULL`
- `avatar_url`: `TEXT`
- `bio`: `VARCHAR(200)`
- `status_message`: `VARCHAR(160)`
- `is_verified`: `BOOLEAN DEFAULT false`
- `privacy_settings`: `JSONB NOT NULL DEFAULT '{"phoneNumberVisibility":"contacts","lastSeenVisibility":"everyone","onlineStatusVisibility":"everyone","readReceiptsEnabled":true}'`
- `updated_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.3 `device_sessions` (Active Tokens & Concurrent Logins)
- `id`: `UUID PRIMARY KEY`
- `user_id`: `UUID REFERENCES accounts(id) ON DELETE CASCADE`
- `device_id`: `VARCHAR(100) NOT NULL`
- `device_name`: `VARCHAR(100) NOT NULL`
- `platform`: `VARCHAR(20) NOT NULL` (`web` | `android` | `ios` | `desktop`)
- `ip_address`: `INET NOT NULL`
- `user_agent`: `TEXT`
- `refresh_token_hash`: `VARCHAR(64) NOT NULL` (SHA-256 hash of refresh token)
- `is_revoked`: `BOOLEAN DEFAULT false`
- `last_active_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `expires_at`: `TIMESTAMPTZ NOT NULL`
- `created_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.4 `conversations`
- `id`: `UUID PRIMARY KEY`
- `type`: `VARCHAR(20) NOT NULL` (`direct` | `group` | `channel`)
- `title`: `VARCHAR(100)` (for groups)
- `avatar_url`: `TEXT`
- `created_by`: `UUID REFERENCES users(id)`
- `last_message_id`: `UUID`
- `created_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `updated_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.3 `conversation_members`
- `id`: `UUID PRIMARY KEY`
- `conversation_id`: `UUID REFERENCES conversations(id) ON DELETE CASCADE`
- `user_id`: `UUID REFERENCES users(id) ON DELETE CASCADE`
- `role`: `VARCHAR(20) DEFAULT 'member'` (`owner` | `admin` | `member`)
- `joined_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `last_read_message_id`: `UUID`
- `is_muted`: `BOOLEAN DEFAULT false`

### 3.4 `messages`
- `id`: `UUID PRIMARY KEY`
- `conversation_id`: `UUID REFERENCES conversations(id) ON DELETE CASCADE`
- `sender_id`: `UUID REFERENCES users(id) ON DELETE SET NULL`
- `content`: `TEXT`
- `type`: `VARCHAR(20) DEFAULT 'text'` (`text` | `image` | `file` | `audio` | `system`)
- `status`: `VARCHAR(20) DEFAULT 'sent'` (`sending` | `sent` | `delivered` | `read`)
- `reply_to_id`: `UUID REFERENCES messages(id) ON DELETE SET NULL`
- `is_edited`: `BOOLEAN DEFAULT false`
- `created_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `updated_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.5 `audit_logs`
- `id`: `UUID PRIMARY KEY`
- `actor_id`: `UUID REFERENCES users(id)`
- `action`: `VARCHAR(100) NOT NULL`
- `target_type`: `VARCHAR(50) NOT NULL`
- `target_id`: `VARCHAR(100)`
- `ip_address`: `INET`
- `metadata`: `JSONB`
- `created_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.6 `account_settings` (Personalization & Preferences)
- `id`: `UUID PRIMARY KEY`
- `user_id`: `UUID UNIQUE REFERENCES accounts(id) ON DELETE CASCADE`
- `theme_preference`: `VARCHAR(20) DEFAULT 'dark'` (`dark` | `light` | `system`)
- `language_preference`: `VARCHAR(20) DEFAULT 'en'` (`en` | `ha` | `ar`)
- `notifications_enabled`: `BOOLEAN DEFAULT true`
- `notification_sounds`: `BOOLEAN DEFAULT true`
- `message_previews`: `BOOLEAN DEFAULT true`
- `call_notifications`: `BOOLEAN DEFAULT true`
- `auto_download_media`: `BOOLEAN DEFAULT true`
- `updated_at`: `TIMESTAMPTZ DEFAULT NOW()`

### 3.7 `account_deactivations` (Temporary Account State)
- `id`: `UUID PRIMARY KEY`
- `user_id`: `UUID REFERENCES accounts(id) ON DELETE CASCADE`
- `status`: `account_status DEFAULT 'deactivated'`
- `reason`: `TEXT`
- `deactivated_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `reactivated_at`: `TIMESTAMPTZ`

### 3.8 `account_deletion_requests` (30-Day Compliance & Purge Queue)
- `id`: `UUID PRIMARY KEY`
- `user_id`: `UUID REFERENCES accounts(id) ON DELETE CASCADE`
- `status`: `account_status DEFAULT 'deactivated'`
- `reason`: `TEXT`
- `requested_at`: `TIMESTAMPTZ DEFAULT NOW()`
- `scheduled_deletion_date`: `TIMESTAMPTZ NOT NULL`
- `cancelled_at`: `TIMESTAMPTZ`
- `purged_at`: `TIMESTAMPTZ`

---

## 4. Step 06 — Conversations & One-to-One Messaging Schema

### 4.1 `conversations`
- `id`: `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `type`: `VARCHAR(20) NOT NULL DEFAULT 'direct'` (`direct` | `group` | `channel`)
- `title`: `VARCHAR(120)` (optional for groups/channels)
- `avatar_url`: `VARCHAR(512)`
- `direct_key`: `VARCHAR(128) UNIQUE` — Deterministic unique pair key `direct:<min_uuid>:<max_uuid>` preventing duplicate 1-to-1 conversations at the database level.
- `created_by`: `UUID REFERENCES accounts(id) ON DELETE SET NULL`
- `last_message_id`: `UUID` (denormalized reference for instant list rendering)
- `created_at`: `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `updated_at`: `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### 4.2 `conversation_members`
- `id`: `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `conversation_id`: `UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE`
- `user_id`: `UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE`
- `role`: `VARCHAR(20) NOT NULL DEFAULT 'member'` (`owner` | `admin` | `member`)
- `last_read_message_id`: `UUID`
- `last_read_at`: `TIMESTAMPTZ`
- `is_muted`: `BOOLEAN NOT NULL DEFAULT false`
- `joined_at`: `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **Constraints**: `UNIQUE (conversation_id, user_id)` prevents duplicate memberships.

### 4.3 `messages`
- `id`: `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `conversation_id`: `UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE`
- `sender_id`: `UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT`
- `content`: `TEXT NOT NULL`
- `type`: `VARCHAR(20) NOT NULL DEFAULT 'text'` (`text` | `image` | `file` | `audio` | `system`)
- `status`: `VARCHAR(20) NOT NULL DEFAULT 'sent'` (`sending` | `sent` | `delivered` | `read` | `failed`)
- `client_message_id`: `VARCHAR(128)` — Idempotency key supplied by client to prevent duplicate sends on retries.
- `reply_to_id`: `UUID REFERENCES messages(id) ON DELETE SET NULL`
- `is_edited`: `BOOLEAN NOT NULL DEFAULT false`
- `created_at`: `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- `updated_at`: `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **Constraints**: `UNIQUE (conversation_id, client_message_id)` enforces message delivery idempotency.

### 4.4 Step 06 Indexes for Low-Latency Query Execution
- `idx_conversations_updated_at`: `conversations(updated_at DESC)` for fast inbox list sorting.
- `idx_conversations_direct_key`: `conversations(direct_key)` for O(1) pair lookup.
- `idx_conversation_members_lookup`: `conversation_members(user_id, conversation_id)` for membership & IDOR verification.
- `idx_messages_conversation_chronological`: `messages(conversation_id, created_at DESC)` for pagination.
- `idx_messages_sender`: `messages(sender_id, created_at DESC)` for sender audit and rate control.

---

## 5. Step 09 — Group Conversations, Membership Model & Admin Roles

### 5.1 Group Conversation Fields (`conversations`)
- `description`: `VARCHAR(500)` — Optional group purpose, manifesto, or community rules.
- `owner_id`: `UUID REFERENCES accounts(id) ON DELETE SET NULL` — Creator and ultimate authority.
- `status`: `VARCHAR(30) NOT NULL DEFAULT 'active'` (`active` | `disbanded` | `archived`).
- `settings`: `JSONB NOT NULL DEFAULT '{"onlyAdminsCanPost": false, "onlyAdminsCanInvite": false, "onlyAdminsCanEditInfo": false}'::jsonb`
  - `onlyAdminsCanPost`: Restricts messaging to `owner` and `admin` roles.
  - `onlyAdminsCanInvite`: Restricts member addition to `owner` and `admin` roles.
  - `onlyAdminsCanEditInfo`: Restricts updating title, description, and avatar to `owner` and `admin` roles.

### 5.2 Group Member Lifecycle Fields (`conversation_members`)
- `role`: `VARCHAR(20) NOT NULL DEFAULT 'member'` (`owner` | `admin` | `member`).
- `status`: `VARCHAR(30) NOT NULL DEFAULT 'active'` (`active` | `left` | `removed`).
- `invited_by`: `UUID REFERENCES accounts(id) ON DELETE SET NULL` — Audit reference for inviter.
- `left_at`: `TIMESTAMPTZ` — Timestamp recorded when a participant leaves or is removed.

### 5.3 Step 09 DB Indexes & Constraints
- `idx_conversations_owner`: `conversations(owner_id)` for quick lookup of groups owned by user.
- `idx_conversations_status`: `conversations(status)` for filtering active vs disbanded groups.
- `idx_conv_members_status`: `conversation_members(conversation_id, status)` for active participant filtering.
- `idx_conv_members_role`: `conversation_members(conversation_id, role)` for role hierarchy validation.
- `idx_conv_members_user_active`: `conversation_members(user_id, status) WHERE status = 'active'` for user inbox active participation.
- `UNIQUE (conversation_id, user_id)`: Enforces unique participant membership per conversation.
- **Sole-Owner Departure Invariant**: Group owners cannot leave without explicitly transferring ownership or disbanding the group.


