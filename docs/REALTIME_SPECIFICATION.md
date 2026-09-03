# ArewaLink 2.0 — Realtime WebSocket Specification

## 1. WebSocket Protocol
- **Transport:** WebSocket over TLS (`wss://`) with fallback to Socket.IO engine.
- **Gateway Endpoint:** `/realtime`
- **Handshake Auth:** Query token or `auth.token` payload validated upon connection.

---

## 2. Event Envelope Structure
Every WebSocket payload follows a typed frame:

```json
{
  "event": "message:new",
  "data": {
    "id": "msg_01h...",
    "conversationId": "conv_01h...",
    "senderId": "user_01h...",
    "content": "Sannu! Ina kwana?",
    "createdAt": "2026-09-01T12:00:00Z"
  },
  "timestamp": 1788264000000
}
```

---

## 3. Core Realtime Events
 
 ### Client-to-Server (`C2S`)
 - `conversation:subscribe` — Request to join `conversation:<conversationId>` room. Authoritative check: user MUST be an active participant and not blocked.
 - `conversation:unsubscribe` — Leave conversation room.
 - `presence:subscribe` — Subscribe to contact online statuses
 - `typing:indicator` — Send typing indicator for conversation (`{ conversationId, isTyping }`)
 - `message:send` — Send message payload
 - `message:ack` — Acknowledge receipt/read state

### Server-to-Client (`S2C`)
 - `conversation:created` — Direct conversation opened notification to other participant
 - `presence:update` — Broadcast online/offline/last-seen state
 - `typing:indicator` — Notify active typing in conversation
 - `message:received` — New inbound message dispatch with full message envelope
 - `message:status_update` — Status update (`delivered`, `read`)
 - `message:reacted` — Broadcast message reaction update (`{ conversationId, messageId, reactions, reaction }`) (Step 10)
 - `message:edited` — Broadcast message edit update with `isEdited: true` (`{ conversationId, messageId, content, isEdited, editedAt }`) (Step 10)
 - `message:deleted` — Broadcast message deletion (`{ conversationId, messageId, deleteFor, isDeleted, content }`) (Step 10)
 - `group:member_added` — Notifies conversation room that new members were added
 - `group:member_removed` — Notifies conversation room of member removal
 - `group:member_left` — Notifies conversation room of voluntary member departure
 - `group:role_updated` — Notifies conversation room of admin role promotion or demotion
 - `group:ownership_transferred` — Notifies conversation room that group ownership has changed
 - `group:updated` — Notifies conversation room of title, description, avatar, or setting changes
 - `group:disbanded` — Notifies conversation room that the owner has disbanded the group
 - `call:incoming` — Signaling event for WebRTC voice/video call
 - `call:signal` — WebRTC SDP offer/answer or ICE candidate

---

## 4. Realtime Security & Anti-IDOR Authorization
1. **Authenticated Socket Connection**: Every WebSocket handshake requires valid Bearer access token or query ticket. Unauthenticated sockets are severed immediately.
2. **Authorized Room Subscription**: When a socket requests to subscribe to `conversation:<id>`, the server checks `store.isConversationMember(conversationId, socket.userId)` and verifies bidirectional non-blocked status. Non-members receive `403 Forbidden` and subscription is dropped.
3. **No Blind Room Trust**: Clients cannot emit messages directly to arbitrary room IDs; all messages pass through authenticated validation pipelines.
4. **Presence & Ephemeral State Rules**:
- Presence state TTL in Redis: 60 seconds (renewed every 30s via client heartbeat ping).
- Automatic disconnect cleanup after 2 missed heartbeats.
