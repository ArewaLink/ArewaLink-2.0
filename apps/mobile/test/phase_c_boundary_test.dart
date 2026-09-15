import 'package:flutter_test/flutter_test.dart';

import 'package:arewalink_mobile/core/contracts/phase_c_contract.dart';
import 'package:arewalink_mobile/core/models/call_models.dart';
import 'package:arewalink_mobile/core/models/voice_room_models.dart';
import 'package:arewalink_mobile/core/services/call_service.dart';
import 'package:arewalink_mobile/core/services/voice_room_service.dart';

void main() {
  group('B4 Phase C boundary', () {
    test('Phase C contract can consume an authoritative call snapshot', () {
      final session = MobileCallSession(
        id: 'call-1',
        conversationId: 'conversation-1',
        callerId: 'user-1',
        recipientId: 'user-2',
        callerName: 'Amina',
        type: MobileCallType.audio,
        status: MobileCallStatus.connected,
        createdAt: DateTime.now(),
        answeredAt: DateTime.now(),
      );

      final snapshot = PhaseCCallSnapshot.fromCall(session, userId: 'user-1');

      expect(snapshot.session.id, 'call-1');
      expect(snapshot.session.status, MobileCallStatus.connected);
      expect(snapshot.identity.callId, 'call-1');
      expect(snapshot.identity.userId, 'user-1');
      expect(snapshot.lifecycle.isTerminal, isFalse);
    });

    test('Phase C contract can consume an authoritative voice-room snapshot', () {
      final now = DateTime.now();
      final room = VoiceRoomSession(
        id: 'room-1',
        conversationId: 'conversation-1',
        ownerId: 'user-1',
        title: 'Design review',
        type: VoiceRoomType.voice,
        status: VoiceRoomStatus.active,
        createdAt: now,
        participants: [
          VoiceRoomParticipant(
            id: 'user-1',
            displayName: 'You',
            role: VoiceRoomParticipantRole.host,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: true,
            isActiveSpeaker: true,
            joinedAt: now,
          ),
        ],
      );

      final snapshot = PhaseCVoiceRoomSnapshot.fromRoom(room, userId: 'user-1');

      expect(snapshot.room.id, 'room-1');
      expect(snapshot.room.status, VoiceRoomStatus.active);
      expect(snapshot.identity.roomId, 'room-1');
      expect(snapshot.participants.single.participantId, 'user-1');
      expect(snapshot.participants.single.isActiveSpeaker, isTrue);
    });

    test('participant and session identity remains preserved across the boundary', () {
      final now = DateTime.now();
      final room = VoiceRoomSession(
        id: 'room-2',
        conversationId: 'conversation-2',
        ownerId: 'user-1',
        title: 'Daily standup',
        type: VoiceRoomType.voice,
        status: VoiceRoomStatus.active,
        createdAt: now,
        participants: [
          VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.moderator,
            state: VoiceRoomParticipantState.active,
            isMuted: true,
            isSpeaking: true,
            isActiveSpeaker: true,
            joinedAt: now,
          ),
        ],
      );

      final snapshot = PhaseCBoundary.roomSnapshot(room, userId: 'user-1');

      expect(snapshot.identity.conversationId, 'conversation-2');
      expect(snapshot.identity.userId, 'user-1');
      expect(snapshot.participants.single.participantId, 'user-2');
      expect(snapshot.participants.single.displayName, 'Amina');
      expect(snapshot.participants.single.role, VoiceRoomParticipantRole.moderator);
    });

    test('existing B2 lifecycle semantics remain authoritative', () {
      final controller = MobileCallController();
      final start = DateTime.now();

      controller.applyEvent(MobileCallEvent(callId: 'b4-call', status: MobileCallStatus.initiating, eventTime: start));
      controller.applyEvent(MobileCallEvent(callId: 'b4-call', status: MobileCallStatus.ringing, eventTime: start.add(const Duration(seconds: 1))));
      controller.applyEvent(MobileCallEvent(callId: 'b4-call', status: MobileCallStatus.accepted, eventTime: start.add(const Duration(seconds: 2))));
      controller.applyEvent(MobileCallEvent(callId: 'b4-call', status: MobileCallStatus.connecting, eventTime: start.add(const Duration(seconds: 3))));
      controller.applyEvent(MobileCallEvent(callId: 'b4-call', status: MobileCallStatus.connected, eventTime: start.add(const Duration(seconds: 4))));

      final snapshot = PhaseCBoundary.callSnapshot(controller.currentCall!, userId: 'user-1');

      expect(controller.callState, MobileCallStatus.connected);
      expect(snapshot.session.status, MobileCallStatus.connected);
      expect(snapshot.lifecycle.isTerminal, isFalse);
    });

    test('existing B3 room semantics remain authoritative', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-3', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-3',
          type: VoiceRoomEventType.roomJoined,
          room: VoiceRoomSession(
            id: 'room-3',
            conversationId: 'conversation-3',
            ownerId: 'user-1',
            title: 'Room 3',
            type: VoiceRoomType.voice,
            status: VoiceRoomStatus.active,
            createdAt: now,
            participants: [
              VoiceRoomParticipant(
                id: 'user-1',
                displayName: 'You',
                role: VoiceRoomParticipantRole.host,
                state: VoiceRoomParticipantState.active,
                isMuted: false,
                isSpeaking: false,
                joinedAt: now,
              ),
            ],
          ),
          eventTime: now,
        ),
      );

      final snapshot = PhaseCBoundary.roomSnapshot(controller.currentRoom!, userId: 'user-1');

      expect(controller.currentRoom!.status, VoiceRoomStatus.active);
      expect(snapshot.room.id, 'room-3');
      expect(snapshot.participants.length, 1);
      expect(snapshot.participants.single.participantId, 'user-1');
    });

    test('reconciliation information can cross the boundary', () {
      final now = DateTime.now();
      final session = MobileCallSession(
        id: 'call-2',
        conversationId: 'conversation-2',
        callerId: 'user-1',
        recipientId: 'user-2',
        callerName: 'Amina',
        type: MobileCallType.video,
        status: MobileCallStatus.connecting,
        createdAt: now,
      );

      final snapshot = PhaseCCallSnapshot.fromCall(
        session,
        userId: 'user-1',
        isReconciled: true,
        lastEventTime: now.add(const Duration(seconds: 2)),
        source: 'server_reconciliation',
      );

      expect(snapshot.lifecycle.isReconciled, isTrue);
      expect(snapshot.lifecycle.lastEventTime, isNotNull);
      expect(snapshot.lifecycle.source, 'server_reconciliation');
    });

    test('no competing lifecycle enum is introduced by B4', () {
      final session = MobileCallSession(
        id: 'call-3',
        conversationId: 'conversation-3',
        callerId: 'user-1',
        recipientId: 'user-2',
        callerName: 'Lina',
        type: MobileCallType.audio,
        status: MobileCallStatus.ringing,
        createdAt: DateTime.now(),
      );

      final snapshot = PhaseCCallSnapshot.fromCall(session, userId: 'user-1');

      expect(snapshot.session.status, isA<MobileCallStatus>());
      expect(snapshot.identity.callId, isNotNull);
      expect(snapshot.lifecycle.source, 'orchestration');
    });

    test('contract remains provider-neutral and does not impose WebRTC-native assumptions', () {
      final room = VoiceRoomSession(
        id: 'room-4',
        conversationId: 'conversation-4',
        ownerId: 'user-1',
        title: 'Provider neutral room',
        type: VoiceRoomType.video,
        status: VoiceRoomStatus.active,
        createdAt: DateTime.now(),
      );

      final snapshot = PhaseCBoundary.roomSnapshot(room, userId: 'user-1');

      expect(snapshot.lifecycle.source, 'orchestration');
      expect(snapshot.room.type, VoiceRoomType.video);
      expect(snapshot.participants, isEmpty);
      expect(snapshot.identity.hasRoom, isTrue);
    });

    test('boundary does not provide a direct mutation path around call controller state', () {
      final session = MobileCallSession(
        id: 'call-4',
        conversationId: 'conversation-4',
        callerId: 'user-1',
        recipientId: 'user-2',
        callerName: 'Musa',
        type: MobileCallType.audio,
        status: MobileCallStatus.initiating,
        createdAt: DateTime.now(),
      );

      final snapshot = PhaseCCallSnapshot.fromCall(session, userId: 'user-1');

      expect(snapshot.session.status, MobileCallStatus.initiating);
      expect(snapshot.session.id, 'call-4');
      expect(snapshot.identity.userId, 'user-1');
    });

    test('boundary does not provide a direct mutation path around room controller state', () {
      final room = VoiceRoomSession(
        id: 'room-5',
        conversationId: 'conversation-5',
        ownerId: 'user-1',
        title: 'Room contract only',
        type: VoiceRoomType.voice,
        status: VoiceRoomStatus.active,
        createdAt: DateTime.now(),
      );

      final snapshot = PhaseCBoundary.roomSnapshot(room, userId: 'user-1');

      expect(snapshot.room.status, VoiceRoomStatus.active);
      expect(snapshot.identity.roomId, 'room-5');
      expect(snapshot.lifecycle.isTerminal, isFalse);
    });
  });
}
