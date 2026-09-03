# ArewaLink 2.0 — API Specification

## 1. REST Conventions
- **Base URL:** `/api/v1`
- **Format:** JSON (`Content-Type: application/json; charset=utf-8`)
- **Authentication:** `Authorization: Bearer <jwt_access_token>`

---

## 2. Standard Response Envelope
All API responses follow a uniform schema:

```json
{
  "success": true,
  "statusCode": 200,
  "data": {},
  "meta": {
    "timestamp": "2026-09-01T12:00:00.000Z",
    "requestId": "req_uuid_v4"
  }
}
```

### Standard Error Response
```json
{
  "success": false,
  "statusCode": 400,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The input data was invalid.",
    "details": [
      {
        "field": "phoneNumber",
        "message": "Invalid Nigerian phone number format"
      }
    ]
  },
  "meta": {
    "timestamp": "2026-09-01T12:00:00.000Z",
    "requestId": "req_uuid_v4"
  }
}
```

---

## 3. Core Route Definitions (Foundation Map)

### Auth Module (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Register new user account with phone, full name, handle, password, and device info.
- `POST /api/v1/auth/login` — Authenticate using phone number / handle and password. Returns access token, refresh token, user profile, and session metadata.
- `POST /api/v1/auth/refresh` — Refresh expired access token using device-bound refresh token. Implements strict token rotation.
- `POST /api/v1/auth/logout` — Revoke the caller's active device session.
- `POST /api/v1/auth/logout-all` — Revoke all active device sessions for the authenticated user account.
- `GET /api/v1/auth/sessions` — Retrieve all active device sessions associated with the user account.
- `DELETE /api/v1/auth/sessions/:sessionId` — Revoke a specific remote device session.

### Users & Profile Module (`/api/v1/users`)
- `GET /api/v1/users/me` — Retrieve current authenticated user profile, presence status, and privacy settings.
- `PATCH /api/v1/users/me` — Update user profile details (fullName, bio, statusMessage, avatarUrl, privacy settings).
- `GET /api/v1/users/me/privacy` — Retrieve user privacy visibility settings.
- `PATCH /api/v1/users/me/privacy` — Update privacy visibility (phoneNumberVisibility, lastSeenVisibility, onlineStatusVisibility, profilePhotoVisibility, whoCanAddToGroups, whoCanCallMe, readReceiptsEnabled).
- `GET /api/v1/users/me/settings` — Retrieve account preferences (theme, language, notification toggles, media download).
- `PATCH /api/v1/users/me/settings` — Update account preferences.
- `POST /api/v1/users/me/change-password` — Change password with current password verification; automatically revokes all other active device sessions.
- `POST /api/v1/users/me/deactivate` — Temporarily deactivate user account with password verification and reason logging; revokes all sessions.
- `POST /api/v1/users/me/delete-request` — Request permanent account deletion with password and "DELETE MY ACCOUNT" phrase confirmation; schedules deletion with a 30-day compliance grace period.
- `GET /api/v1/users/:userId` — Retrieve a public user profile by UUID (subject to privacy rules).
- `GET /api/v1/users/search` — Search verified contacts by handle or normalized phone number.

### Conversations Module (`/api/v1/conversations`)
- `GET /api/v1/conversations` — List all conversations for caller with latest message preview, unread counts, and other participant profiles.
- `POST /api/v1/conversations/direct` — Open or get existing 1-to-1 conversation.
  - Body: `{ "targetUserId": "UUID" }`
  - Returns: `{ "success": true, "data": Conversation, "isNew": boolean }`
  - Validates: target user exists, not self-conversation, neither party blocked the other.
- `GET /api/v1/conversations/:id` — Retrieve conversation metadata and member roster.
  - Anti-IDOR: Rejects request with `403 FORBIDDEN` if caller is not an active participant.
- `POST /api/v1/conversations/group` — Create group conversation (Step 09).
  - Body: `{ "title": string, "description"?: string, "initialMemberIds": string[], "settings"?: GroupSettings }`
  - Returns: `{ "success": true, "data": Conversation, "statusCode": 201 }`
  - Validates: non-empty title (max 100 chars), min 1 initial member, caller auto-assigned `owner` role.
- `PATCH /api/v1/conversations/:id/group-info` — Update group metadata (title, description, avatarUrl, settings).
  - Body: `{ "title"?: string, "description"?: string, "avatarUrl"?: string, "settings"?: Partial<GroupSettings> }`
  - Security: Validates caller has permission (`owner` or `admin`, or any member if `onlyAdminsCanEditInfo` is false).
- `POST /api/v1/conversations/:id/members` — Add members to group.
  - Body: `{ "memberIds": string[] }`
  - Security: Validates caller permission (`owner`/`admin` if `onlyAdminsCanInvite` is true), rejects blocked contacts, deduplicates existing active members.
- `DELETE /api/v1/conversations/:id/members/:userId` — Remove member from group.
  - Security: Requires `owner` or `admin`. Admins cannot remove other admins or owner. Owner cannot be removed.
- `POST /api/v1/conversations/:id/leave` — Caller voluntarily leaves group.
  - Security: Disallows sole owner from leaving without prior ownership transfer or disbanding.
- `PATCH /api/v1/conversations/:id/members/:userId/role` — Update member role (`admin`, `member`).
  - Body: `{ "role": "admin" | "member" }`
  - Security: Only `owner` can promote/demote admins.
- `POST /api/v1/conversations/:id/transfer-ownership` — Transfer group ownership to an active member.
  - Body: `{ "newOwnerId": "UUID" }`
  - Security: Only current `owner` can transfer ownership. Old owner transitions to `admin`.
- `POST /api/v1/conversations/:id/disband` — Disband group conversation.
  - Security: Only group `owner` can disband. Sets conversation status to `disbanded`.

### Messages Module (`/api/v1/conversations/:id/messages`)
- `GET /api/v1/conversations/:id/messages?cursor=<messageId>&limit=<1..100>` — Fetch chronological message history with cursor-based pagination.
  - Returns: `{ "success": true, "data": { "messages": Message[], "nextCursor": string, "hasMore": boolean, "totalCount": number } }`
  - Anti-IDOR: Rejects request with `403 FORBIDDEN` if caller is not an authorized member.
- `POST /api/v1/conversations/:id/messages` — Send message to conversation (supports text and media attachments).
  - Body: `{ "content"?: "string", "type"?: "text"|"image"|"video"|"audio"|"document"|"file", "clientMessageId"?: "string", "replyToId"?: "UUID", "attachmentIds"?: string[] }`
  - Returns: `{ "success": true, "data": Message, "statusCode": 201 }`
  - Validates: non-empty trimmed content or attachmentIds present, max 4000 chars, sender membership, non-blocked direct contact, idempotency deduplication on `clientMessageId`, links valid READY attachments owned by sender.
- `POST /api/v1/conversations/:id/read` — Mark conversation messages as read and update caller's `last_read_message_id`.
- `POST /api/v1/conversations/:id/messages/:messageId/react` — Add, update, or remove reaction emoji on a message (Step 10).
  - Body: `{ "emoji": "👍" | "❤️" | "😂" | "😮" | "😢" | "🙏" }`
  - Returns: `{ "success": true, "data": { "reactions": MessageReaction[] }, "statusCode": 200 }`
  - Validates: Approved emojis whitelist, toggle off on re-react, IDOR membership check.
- `PATCH /api/v1/conversations/:id/messages/:messageId` — Edit message content (Step 10).
  - Body: `{ "content": string }`
  - Returns: `{ "success": true, "data": Message, "statusCode": 200 }`
  - Security: Anti-IDOR verifies caller is message author. Rejects edits past 15-minute window. Restricts to text messages. Marks `isEdited: true` and records `editedAt`.
- `DELETE /api/v1/conversations/:id/messages/:messageId` — Delete message for self or everyone (Step 10).
  - Body: `{ "deleteFor": "self" | "everyone" }`
  - Returns: `{ "success": true, "data": { "message": Message, "deleteFor": "self"|"everyone" }, "statusCode": 200 }`
  - Security: Anti-IDOR verifies conversation membership. "self" removes from user view. "everyone" allowed for author within 24 hours or group admin/owner; leaves persistent tombstone `"This message was deleted"`.
- `POST /api/v1/conversations/:id/messages/:messageId/forward` — Forward message to one or more conversations (Step 10).
  - Body: `{ "targetConversationIds": string[] }`
  - Returns: `{ "success": true, "data": { "forwardedMessages": Message[] }, "statusCode": 200 }`
  - Security: Verifies caller is active member of source conversation and all target conversations. Marks forwarded copies with `isForwarded: true` and `forwardedFromMessageId`.
- `GET /api/v1/conversations/:id/messages/:messageId/details` — Inspect message delivery & read receipt status (Step 10).
  - Returns: `{ "success": true, "data": { "message": Message, "recipientStatuses": MessageRecipientStatus[] }, "statusCode": 200 }`
  - Security: Anti-IDOR verifies caller is a member of the conversation. Returns recipient status breakdown (`sent`, `delivered`, `read`) with timestamps.

### Media & Attachments Module (`/api/v1/media`) — Step 08
- `POST /api/v1/media/upload/init` — Initialize a secure media upload session.
  - Body: `{ "originalFileName": string, "mimeType": string, "fileSizeBytes": number, "mediaCategory": "image"|"video"|"audio"|"document"|"file"|"avatar", "conversationId"?: string }`
  - Returns: `{ "success": true, "data": { "attachmentId": string, "storageKey": string, "uploadUrl": string, "expiresAt": string } }`
  - Security: Validates mimeType against category, checks extension against blacklist, enforces category size limits (Image: 50MB, Video: 100MB, Audio: 25MB, Document: 50MB), isolates storage path into `users/:userId/conversations/:convId/...`.
- `POST /api/v1/media/upload/:id/data` — Upload raw binary data for initialized attachment.
  - Body: Raw binary bytes or form buffer.
  - Security: Anti-IDOR verifies caller is the original attachment owner. Validates magic bytes/file signatures against declared MIME type (JPEG, PNG, GIF, WebP, MP4, WebM, PDF, MP3, WAV, OGG). Transitions state to `ready` and computes SHA-256 checksum.
- `POST /api/v1/media/upload/:id/complete` — Finalize attachment metadata (dimensions, duration, thumbnail).
  - Body: `{ "width"?: number, "height"?: number, "durationSeconds"?: number, "thumbnailUrl"?: string }`
- `GET /api/v1/media/:id` — Retrieve attachment metadata.
  - Security: Anti-IDOR verifies caller is the attachment owner OR an authorized participant in the attached conversation.
- `GET /api/v1/media/:id/download` — Stream or download raw attachment content.
  - Security: Anti-IDOR verifies caller is the attachment owner OR an authorized participant in the attached conversation.
- `DELETE /api/v1/media/:id` — Soft-delete attachment and unlink from messages.
  - Security: Anti-IDOR ensures only attachment owner can delete.
- `GET /api/v1/conversations/:id/media?category=...` — Query conversation media gallery.
  - Security: Enforces conversation membership. Filters by media category with reverse chronological pagination.

### Health Module (`/api/v1/health`)
- `GET /api/v1/health` — Check system, database, and Redis connectivity status

