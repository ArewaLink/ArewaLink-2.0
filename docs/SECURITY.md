# ArewaLink 2.0 — Security Foundation Specification

## 1. Security Architecture Principles
Security is integral to every layer of ArewaLink 2.0:

1. **Zero Trust Authentication:** Tokens are cryptographically validated on every HTTP request and WebSocket handshake via `AuthGuard`.
2. **Strict RBAC & Tenant Isolation:** Granular role-based access control (`user`, `admin`, `moderator`).
3. **Defense in Depth:** Sliding-window rate limiting on authentication attempts (5 per minute per IP), input schema validation via `AuthValidator`, parameter sanitization, and header security.
4. **Data Privacy & Cryptography:** Passwords hashed using PBKDF2-SHA512 (100,000 iterations, 32-byte cryptographically secure salt) and verified using constant-time comparison to prevent timing attacks.

---

## 2. Token Handling & Session Lifecycle
- **Access Tokens:** Signed HMAC-SHA256 JWT tokens with 15-minute expiration containing claims: `sub` (User UUID), `sessionId`, `role`, and `deviceId`.
- **Refresh Tokens:** High-entropy 48-byte URL-safe tokens stored strictly as SHA-256 hashes inside `device_sessions`.
- **Token Rotation:** On `/api/v1/auth/refresh`, the old refresh token is invalidated and a fresh pair is issued. Any attempt to replay an old refresh token immediately fails.
- **Session Revocation:** Individual sessions can be revoked via `DELETE /api/v1/auth/sessions/:sessionId` or globally across all devices via `POST /api/v1/auth/logout-all`. Revoked sessions are blocked immediately at the `AuthGuard` level.

---

## 3. Rate Limiting Strategy
- Public Auth Endpoints (`/api/v1/auth/*`): 5 failed attempts per IP per minute with sliding-window tracking.
- Standard API Endpoints: 100 requests per IP per minute.
- WebSocket Message Dispatch: 20 messages per second burst threshold.

---

## 4. Audit Logging & Compliance
- Security events (login successes/failures, registrations, session revocations, password changes, deactivations, deletion requests) are written to audit trails.
- Sensitive values (plaintext passwords, raw refresh tokens, full JWT secret signatures) are strictly redacted from logs.

---

## 5. Profile & Privacy Security Controls
- **IDOR Protection:** Profile edits, privacy settings updates, password alterations, and account management endpoints strictly verify that the authenticated caller matches the target `userId`.
- **Privacy Enforcement at Read Boundary:** Profile visibility policies (`phoneNumberVisibility`, `lastSeenVisibility`, `onlineStatusVisibility`, `profilePhotoVisibility`) are evaluated at the service boundary before returning records to other callers.
- **Account Password Re-verification:** Sensitive mutations including password changing, temporary account deactivation, and permanent account deletion require re-authentication with the current password.
- **Session Purge on Password Change / Deactivation:** Changing password or deactivating an account automatically invalidates and revokes all active device sessions.
- **Permanent Account Deletion Policy:** Deletion requests require typing the confirmation phrase `"DELETE MY ACCOUNT"` and are scheduled with a 30-day compliance grace period before irreversible purging of cryptographic keys and user records.

---

## 6. Step 06 — Conversations & Messaging Security Controls
- **Anti-IDOR on Conversations & Timelines:** All conversation retrieval, message sending, message pagination, and realtime subscriptions require verifying that the authenticated user is an active, confirmed participant in `conversation_members`.
- **Bidirectional Blocking Shield:** Both conversation creation and message dispatch enforce bidirectional blocking checks (`isBlockedBidirectional`). If either User A has blocked User B, or User B has blocked User A, message sending and room subscription are prohibited with `403 Forbidden`.
- **Message Idempotency & Replay Protection:** Senders attach a unique `clientMessageId`. The server caches incoming keys under `${conversationId}:${clientMessageId}`. Duplicate submissions return the previously created message record without creating a duplicate database row.
- **Payload Sanitization & Character Bounds:** Messages are strictly checked on the backend: empty or whitespace-only messages are rejected, and maximum content length is capped at 4,000 characters.
- **Server Authoritative Sender ID:** The `senderId` is extracted solely from the cryptographically verified JWT payload and never accepted from the request body.

---

## 7. Step 09 — Group Conversations & RBAC Security Controls
- **Authoritative Server-Side Role Enforcement:** Roles (`owner`, `admin`, `member`) are verified server-side on every mutation. Client claims are never trusted.
- **Strict Role Hierarchy:**
  - `owner`: Highest authority. Can update info/settings, invite/remove members, promote/demote admins, transfer ownership, and disband the group. Cannot be demoted or removed by anyone.
  - `admin`: Elevated authority. Can invite/remove regular members and update settings (if permitted). Cannot remove or demote the owner or other admins.
  - `member`: Standard participant. Can post messages and view group info, subject to group settings (`onlyAdminsCanPost`, `onlyAdminsCanInvite`, `onlyAdminsCanEditInfo`).
- **Owner Departure Invariant:** A group owner cannot leave the group without explicitly transferring ownership or disbanding the group.
- **Granular Group Settings Enforcement:**
  - `onlyAdminsCanPost`: When enabled, message creation endpoint and realtime dispatch reject messages from non-admin participants with `403 Forbidden`.
  - `onlyAdminsCanInvite`: When enabled, member addition endpoints reject requests from non-admin participants.
  - `onlyAdminsCanEditInfo`: When enabled, metadata mutation endpoints reject updates from non-admin participants.
- **Anti-IDOR on Member & Group Operations:** All group endpoints verify that the caller is an active participant in the specific group conversation before processing any action.
- **Disbandment Security:** When a group is disbanded by its owner, conversation status becomes `disbanded` and subsequent message postings are blocked for all members.

---

## 8. Step 10 — Advanced Message Interactions Security Controls
- **Message Editing Controls:**
  - Strict 15-minute time window enforced server-side from message creation timestamp (`createdAt`).
  - Author-only mutation: Only the authentic author (`senderId == caller.userId`) can edit.
  - Type-safe bounds: Only text messages can have their content edited.
  - Content sanitization and 4,000 character maximum enforced identically to original messages.
  - Immutable audit trail: Sets `isEdited: true` and records authoritative server `editedAt` timestamp.
- **Message Deletion Controls:**
  - Anti-IDOR: Caller must be an active, verified participant of the conversation.
  - "Delete for self": Updates caller's per-user deletion tombstone list without impacting other participants.
  - "Delete for everyone": Strictly limited to original author within 24 hours of creation, or group admin/owner. Clears sensitive content and replaces with immutable tombstone `"This message was deleted"`, sets `is_deleted = true`, records `deleted_by` and `deleted_at`.
- **Message Reactions Security:**
  - Whitelist enforcement: Rejects unapproved emojis (approved set: `👍`, `❤️`, `😂`, `😮`, `😢`, `🙏`).
  - Unique constraint & ballot stuffing prevention: Database and store enforce single reaction per user per message `(message_id, user_id)`. Re-submitting the same emoji toggles it off.
  - Anti-IDOR: Rejects reaction attempts from non-members or blocked contacts.
- **Message Forwarding Security:**
  - Dual-boundary membership validation: Caller must be an active, unblocked member of both the source conversation and all target destination conversations.
  - Blocking check: Rejects forwarding to conversations with blocked contacts.
  - Provenance integrity: Retains `isForwarded: true` and `forwardedFromMessageId` metadata for forward audit trails.



