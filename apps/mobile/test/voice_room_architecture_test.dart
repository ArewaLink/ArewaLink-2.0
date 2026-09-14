import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:arewalink_mobile/core/models/voice_room_models.dart';
import 'package:arewalink_mobile/core/services/voice_room_service.dart';
import 'package:arewalink_mobile/screens/voice_room_screen.dart';

void main() {
  group('B3 voice room architecture', () {
    test('room initializes correctly', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');

      expect(controller.currentRoom, isNotNull);
      expect(controller.currentRoom!.id, 'room-1');
      expect(controller.currentRoom!.status, VoiceRoomStatus.idle);
      expect(controller.participants, isEmpty);
    });

    test('room join state', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.roomJoined,
          eventTime: now,
          room: VoiceRoomSession(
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
                joinedAt: now,
              ),
            ],
          ),
        ),
      );

      expect(controller.currentRoom!.status, VoiceRoomStatus.active);
      expect(controller.participants.length, 1);
      expect(controller.currentSpeakerId, 'user-1');
    });

    test('participant join', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );

      expect(controller.participants.containsKey('user-2'), isTrue);
      expect(controller.participants['user-2']!.displayName, 'Amina');
    });

    test('duplicate participant join is idempotent', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      final participant = VoiceRoomParticipant(
        id: 'user-2',
        displayName: 'Amina',
        role: VoiceRoomParticipantRole.participant,
        state: VoiceRoomParticipantState.active,
        isMuted: false,
        isSpeaking: false,
        joinedAt: now,
      );

      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.participantJoined, participantId: 'user-2', participant: participant, eventTime: now),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: participant.copyWith(displayName: 'Amina Updated'),
          eventTime: now.add(const Duration(seconds: 1)),
        ),
      );

      expect(controller.participants.length, 1);
      expect(controller.participants['user-2']!.displayName, 'Amina Updated');
    });

    test('participant update merges deterministically', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-3',
          participant: VoiceRoomParticipant(
            id: 'user-3',
            displayName: 'Hassan',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantUpdated,
          participantId: 'user-3',
          participant: VoiceRoomParticipant(
            id: 'user-3',
            displayName: 'Hassan',
            role: VoiceRoomParticipantRole.moderator,
            state: VoiceRoomParticipantState.active,
            isMuted: true,
            isSpeaking: true,
            joinedAt: now,
          ),
          eventTime: now.add(const Duration(seconds: 1)),
        ),
      );

      expect(controller.participants['user-3']!.role, VoiceRoomParticipantRole.moderator);
      expect(controller.participants['user-3']!.isMuted, isTrue);
      expect(controller.participants['user-3']!.isSpeaking, isTrue);
    });

    test('participant leave removes them from the active set', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantLeft,
          participantId: 'user-2',
          eventTime: now.add(const Duration(seconds: 1)),
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.left,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now,
            leftAt: now.add(const Duration(seconds: 1)),
          ),
        ),
      );

      expect(controller.participants['user-2']!.state, VoiceRoomParticipantState.left);
    });

    test('participant rejoin updates the record without duplicate participants', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantLeft,
          participantId: 'user-9',
          participant: VoiceRoomParticipant(
            id: 'user-9',
            displayName: 'Samira',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.left,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now,
            leftAt: now,
          ),
          eventTime: now,
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-9',
          participant: VoiceRoomParticipant(
            id: 'user-9',
            displayName: 'Samira',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now.add(const Duration(seconds: 2)),
          ),
          eventTime: now.add(const Duration(seconds: 2)),
        ),
      );

      expect(controller.participants.length, 1);
      expect(controller.participants['user-9']!.state, VoiceRoomParticipantState.active);
    });

    test('mute update', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-1',
          participant: VoiceRoomParticipant(
            id: 'user-1',
            displayName: 'You',
            role: VoiceRoomParticipantRole.host,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantUpdated,
          participantId: 'user-1',
          participant: VoiceRoomParticipant(
            id: 'user-1',
            displayName: 'You',
            role: VoiceRoomParticipantRole.host,
            state: VoiceRoomParticipantState.active,
            isMuted: true,
            isSpeaking: false,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );

      expect(controller.participants['user-1']!.isMuted, isTrue);
    });

    test('speaking update and active speaker update', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            isActiveSpeaker: false,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantSpeakingChanged,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.participant,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: true,
            isActiveSpeaker: true,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );

      expect(controller.participants['user-2']!.isSpeaking, isTrue);
      expect(controller.currentSpeakerId, 'user-2');
    });

    test('host and moderator presentation', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');

      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-1',
          participant: VoiceRoomParticipant(
            id: 'user-1',
            displayName: 'You',
            role: VoiceRoomParticipantRole.host,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: true,
            joinedAt: DateTime.now(),
          ),
          eventTime: DateTime.now(),
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.moderator,
            state: VoiceRoomParticipantState.active,
            isMuted: false,
            isSpeaking: false,
            joinedAt: DateTime.now(),
          ),
          eventTime: DateTime.now().add(const Duration(seconds: 1)),
        ),
      );

      expect(controller.participants['user-1']!.isHost, isTrue);
      expect(controller.participants['user-2']!.isModerator, isTrue);
    });

    test('stale participant event is rejected', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final base = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(id: 'user-2', displayName: 'Amina', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: false, joinedAt: base),
          eventTime: base.add(const Duration(seconds: 2)),
        ),
      );
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantUpdated,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(id: 'user-2', displayName: 'Old Name', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: true, isSpeaking: false, joinedAt: base),
          eventTime: base.add(const Duration(seconds: 1)),
        ),
      );

      expect(controller.participants['user-2']!.displayName, 'Amina');
      expect(controller.participants['user-2']!.isMuted, isFalse);
    });

    test('duplicate participant event idempotency', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final base = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.participantJoined, participantId: 'user-2', participant: VoiceRoomParticipant(id: 'user-2', displayName: 'Amina', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: false, joinedAt: base), eventTime: base),
      );
      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.participantJoined, participantId: 'user-2', participant: VoiceRoomParticipant(id: 'user-2', displayName: 'Amina', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: false, joinedAt: base), eventTime: base.add(const Duration(seconds: 1))),
      );

      expect(controller.participants.length, 1);
      expect(controller.participants['user-2']!.displayName, 'Amina');
    });

    test('unrelated room event rejection', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');

      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-2',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-9',
          participant: VoiceRoomParticipant(id: 'user-9', displayName: 'External', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: false, joinedAt: DateTime.now()),
          eventTime: DateTime.now(),
        ),
      );

      expect(controller.participants, isEmpty);
    });

    test('invalid update rejection', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantUpdated,
          participantId: 'missing-user',
          participant: VoiceRoomParticipant(id: 'missing-user', displayName: 'Ghost', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: false, joinedAt: now),
          eventTime: now,
        ),
      );

      expect(controller.participants, isEmpty);
    });

    test('room ending and duplicate room ending are safe', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.roomEnded, eventTime: now),
      );
      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.roomEnded, eventTime: now.add(const Duration(seconds: 1))),
      );

      expect(controller.currentRoom!.status, VoiceRoomStatus.ended);
    });

    test('ended room cannot reopen', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.roomEnded, eventTime: now));
      controller.reconcileWithServerState(
        VoiceRoomSession(
          id: 'room-1',
          conversationId: 'conversation-1',
          ownerId: 'user-1',
          title: 'Design review',
          type: VoiceRoomType.voice,
          status: VoiceRoomStatus.active,
          createdAt: now,
          participants: const [],
        ),
      );

      expect(controller.currentRoom!.status, VoiceRoomStatus.ended);
    });

    test('resume and duplicate reconciliation are idempotent', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      final authoritative = VoiceRoomSession(
        id: 'room-1',
        conversationId: 'conversation-1',
        ownerId: 'user-1',
        title: 'Design review',
        type: VoiceRoomType.voice,
        status: VoiceRoomStatus.active,
        createdAt: now,
        participants: [
          VoiceRoomParticipant(id: 'user-1', displayName: 'You', role: VoiceRoomParticipantRole.host, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: true, joinedAt: now),
        ],
      );

      controller.reconcileWithServerState(authoritative);
      controller.reconcileWithServerState(authoritative);

      expect(controller.currentRoom!.status, VoiceRoomStatus.active);
      expect(controller.participants['user-1']!.displayName, 'You');
    });

    test('participant deduplication keeps a single identity', () {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();

      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.participantJoined, participantId: 'user-2', participant: VoiceRoomParticipant(id: 'user-2', displayName: 'Amina', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: false, joinedAt: now), eventTime: now),
      );
      controller.applyEvent(
        VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.participantJoined, participantId: 'user-2', participant: VoiceRoomParticipant(id: 'user-2', displayName: 'Amina 2', role: VoiceRoomParticipantRole.participant, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: true, joinedAt: now.add(const Duration(seconds: 1))), eventTime: now.add(const Duration(seconds: 1))),
      );

      expect(controller.participants.length, 1);
      expect(controller.participants['user-2']!.isSpeaking, isTrue);
    });

    testWidgets('VoiceRoomScreen renders active state', (tester) async {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.roomJoined,
          room: VoiceRoomSession(
            id: 'room-1',
            conversationId: 'conversation-1',
            ownerId: 'user-1',
            title: 'Design review',
            type: VoiceRoomType.voice,
            status: VoiceRoomStatus.active,
            createdAt: now,
            participants: [
              VoiceRoomParticipant(id: 'user-1', displayName: 'You', role: VoiceRoomParticipantRole.host, state: VoiceRoomParticipantState.active, isMuted: false, isSpeaking: true, joinedAt: now),
            ],
          ),
          eventTime: now,
        ),
      );

      await tester.pumpWidget(MaterialApp(home: VoiceRoomScreen(controller: controller, title: 'Design review')));

      expect(find.text('Design review'), findsOneWidget);
      expect(find.text('Voice room active'), findsOneWidget);
    });

    testWidgets('VoiceRoomScreen renders empty state', (tester) async {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');

      await tester.pumpWidget(MaterialApp(home: VoiceRoomScreen(controller: controller, title: 'Design review')));

      expect(find.text('No participants yet'), findsOneWidget);
    });

    testWidgets('VoiceRoomScreen renders ended state', (tester) async {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(VoiceRoomEvent(roomId: 'room-1', type: VoiceRoomEventType.roomEnded, eventTime: now));

      await tester.pumpWidget(MaterialApp(home: VoiceRoomScreen(controller: controller, title: 'Design review')));

      expect(find.text('Room ended'), findsOneWidget);
    });

    testWidgets('VoiceRoomScreen renders participant indicators', (tester) async {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      final now = DateTime.now();
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');
      controller.applyEvent(
        VoiceRoomEvent(
          roomId: 'room-1',
          type: VoiceRoomEventType.participantJoined,
          participantId: 'user-2',
          participant: VoiceRoomParticipant(
            id: 'user-2',
            displayName: 'Amina',
            role: VoiceRoomParticipantRole.moderator,
            state: VoiceRoomParticipantState.active,
            isMuted: true,
            isSpeaking: true,
            isActiveSpeaker: true,
            joinedAt: now,
          ),
          eventTime: now,
        ),
      );

      await tester.pumpWidget(MaterialApp(home: VoiceRoomScreen(controller: controller, title: 'Design review')));

      expect(find.text('Amina'), findsOneWidget);
      expect(find.text('Moderator'), findsOneWidget);
    });

    testWidgets('leave-room presentation', (tester) async {
      final controller = VoiceRoomController(currentUserId: 'user-1');
      controller.initializeRoom(roomId: 'room-1', currentUserId: 'user-1');

      await tester.pumpWidget(MaterialApp(home: VoiceRoomScreen(controller: controller, title: 'Design review')));

      expect(find.text('Leave room'), findsOneWidget);
    });
  });
}
