# B4 Phase C Boundary

## A. Purpose

B4 is a contract-first architectural handoff layer between the completed mobile orchestration stack and any future Phase C media implementation.

It does not implement media transport, signaling transport, native hardware capture, WebRTC, SDP negotiation, ICE, STUN/TURN, RTP, or media streaming.

B4 exists to formalize the boundary so that future Phase C code can consume authoritative call and room state without becoming a second state machine or bypassing the existing orchestration layer.

## B. B1/B2/B3 ownership

B1 remains responsible for calling UI and navigation state.

B2 remains responsible for authoritative call lifecycle orchestration.

B3 remains responsible for authoritative voice-room lifecycle orchestration, participant membership reconciliation, room state transitions, and UI rendering semantics.

The completed B1/B2/B3 layers remain the source of truth for:
- current call status
- current room status
- participant membership and role state
- stale and duplicate event handling
- terminal-state enforcement
- reconciliation decisions

## C. Phase C ownership

Future Phase C work is limited to media implementation concerns that depend on the already-authoritative application state.

Phase C may consume state snapshots and lifecycle context, but it must not own the state machine.

Phase C may respond to, or feed back into, orchestration only through the established boundary and the controller/state contracts already used by B1/B2/B3.

## D. Authoritative call lifecycle

The authoritative call lifecycle is the state machine represented by the existing mobile model and server contract:

- `MobileCallStatus` and `CallStatus`
- terminal states are not re-openable
- transitions are validated before adoption
- stale events are ignored
- duplicate status updates are ignored when they do not advance the lifecycle

The authoritative lifecycle progression is:

`idle -> initiating -> ringing -> accepted -> connecting -> connected -> terminal/end`

Terminal or end states include:
- ended
- declined
- missed
- busy
- cancelled
- failed
- timeout

## E. Authoritative voice-room lifecycle

The authoritative room lifecycle is represented by the existing voice-room session model and its event contracts:

- `VoiceRoomSession`
- `VoiceRoomStatus`
- `VoiceRoomEventType`
- participant join/update/leave sequencing
- room-end protection and reconciliation rules

The room lifecycle is governed by room membership, state transitions, and event ordering, not by media transport.

## F. Call/session/room/participant identity

Identity remains in the established B1/B2/B3 model:

- call identity: `MobileCallSession.id` / `CallSession.id`
- conversation identity: `conversationId`
- caller identity: `callerId`
- recipient identity: `recipientId`
- room identity: `VoiceRoomSession.id`
- room owner identity: `ownerId`
- participant identity: `VoiceRoomParticipant.id`
- user/session identity: the current user and the session metadata already modeled in the orchestration layer

These identities are authoritative and must not be redefined by Phase C.

## G. Allowed Phase C inputs

Phase C is allowed to consume:
- authoritative call snapshots
- authoritative room snapshots
- participant state summaries
- session identities
- lifecycle context
- reconciliation context
- terminal-state information
- media-related toggles already represented as state flags (`isMuted`, `isVideoEnabled`, `isSpeakerEnabled`, `isVideoOff`)

Phase C is not allowed to consume or mutate internal controller state directly.

## H. Allowed Phase C outputs/feedback

Future Phase C output must re-enter the orchestration pipeline through the existing contracts and orchestrators.

Allowed feedback is limited to:
- updated media-state flags that are already modeled in the existing state schema
- lifecycle events that conform to the existing authoritative event semantics
- room/participant updates that fit B2/B3 enforcement rules

Phase C must not invent a competing lifecycle model or bypass the existing controller logic.

## I. Required orchestration path

The required direction is:

Backend/shared contracts
        ↓
B2 call orchestration
        ↓
MobileCallController
        ↓
B1 calling UI

Backend/shared room contracts
        ↓
B3 voice-room orchestration
        ↓
VoiceRoomController
        ↓
B3 voice-room UI

B4 exists to document the boundary for future Phase C consumption.

## J. Reconciliation rules

B2/B3 remain authoritative for reconciliation.

The current orchestration layer enforces:
- stale event rejection
- duplicate event idempotency
- out-of-order event rejection
- terminal-state lock
- authoritative server state override when it is a valid progression

Phase C must consume the reconciled result, not replace it.

## K. stale/duplicate/out-of-order event rules

The existing orchestration contract already handles these rules:

- stale event timestamps are ignored
- duplicate events are idempotent when they represent the same effective state
- out-of-order events cannot reorder terminal or already-advanced state
- terminal states remain terminal
- room and participant updates must respect room membership and ordering semantics

Future Phase C implementation must use the existing reconciled state and must not re-interpret events outside the orchestration contract.

## L. terminal-state rules

Terminal states are authoritative and must remain terminal.

Examples:
- call state cannot re-enter active flow after `ended`, `declined`, `missed`, `busy`, `cancelled`, `failed`, or `timeout`
- room state cannot reopen after `ended`

Any Phase C code must consume this as final state, not as a place to re-open or bypass the lifecycle.

## M. explicit forbidden scope

B4 explicitly forbids the following Phase C work:

- WebRTC
- SDP
- ICE implementation
- STUN
- TURN
- RTP
- media transport
- microphone capture
- camera capture
- native audio APIs
- native video APIs
- native calling SDKs
- media streaming
- hardware media integration

This document explicitly states that realtime signaling vocabulary such as:
- offer
- answer
- ice-candidate

is a protocol contract only and does not imply WebRTC or media transport implementation in B4.

## N. dependency direction

The dependency direction is intentionally one-way:

- shared/backend contracts enable orchestration
- orchestration owns state
- UI consumes state
- future Phase C consumes the operational snapshot and may provide feedback only through orchestration contracts

Phase C must never become an alternative state machine.

## O. acceptance criteria

B4 is accepted when all of the following are true:

1. B1/B2/B3 remain the authoritative owners of call and room lifecycle state.
2. Future Phase C code consumes snapshots and events without mutating controller state directly.
3. Room and call identity are preserved exactly as the existing orchestration contract defines them.
4. Stale, duplicate, and out-of-order events continue to be managed by B2/B3.
5. Terminal states remain terminal.
6. No WebRTC, native media, or hardware audio/video implementation is introduced in B4.
7. The boundary is documented in a provider-neutral, transport-neutral form.

## Summary

B4 is the formal handoff boundary, not a media implementation.

The architecture remains:
- authoritative orchestration first
- UI state next
- Phase C as a later, separate media implementation layer that consumes and feeds back only through the established contract
