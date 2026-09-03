# @arewalink/shared-types

Shared domain models, enums, DTO interfaces, and event payloads used across the Mobile (Flutter), Web (React), Admin (React), and Backend (NestJS) applications.

## Included Models:
- `enums.ts`: UserRole, ConversationType, MessageType, MessageStatus, PresenceStatus, CallStatus, CallType.
- `user.ts`: UserProfile, UserPresence, DeviceSession.
- `conversation.ts`: Conversation, ConversationMember.
- `message.ts`: Message, MessageAttachment, MessageReaction.
- `realtime.ts`: Realtime events (message, typing, presence, call signal).
- `api.ts`: ApiResponseEnvelope, ApiErrorEnvelope.
