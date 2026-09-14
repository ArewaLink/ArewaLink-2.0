import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:arewalink_mobile/core/models/call_models.dart';
import 'package:arewalink_mobile/core/services/call_service.dart';
import 'package:arewalink_mobile/screens/calls_screen.dart';

void main() {
  group('B1 call architecture', () {
    test('starts in idle state with no active call', () {
      final controller = MobileCallController();

      expect(controller.currentCall, isNull);
      expect(controller.callState, MobileCallStatus.idle);
      expect(controller.currentCallSummary, isEmpty);
    });

    test('controller notifies listeners on state changes', () {
      final controller = MobileCallController();
      var notificationCount = 0;
      controller.addListener(() {
        notificationCount += 1;
      });

      controller.setCurrentCall(
        MobileCallSession(
          id: 'listener-call',
          conversationId: 'conversation-listener',
          callerId: 'user-1',
          recipientId: 'user-2',
          callerName: 'Amara',
          type: MobileCallType.audio,
          status: MobileCallStatus.ringing,
          createdAt: DateTime.now(),
        ),
      );

      expect(notificationCount, 1);
      controller.dispose();
    });

    test('initiates an outgoing audio call and records the state transition', () async {
      final controller = MobileCallController();

      await controller.initiateCall(
        callerId: 'user-1',
        recipientId: 'user-2',
        recipientName: 'Amina Yusuf',
        recipientHandle: '@amina',
        type: MobileCallType.audio,
      );

      expect(controller.currentCall, isNotNull);
      expect(controller.callState, MobileCallStatus.initiating);
      expect(controller.currentCall!.type, MobileCallType.audio);
      expect(controller.currentCall!.callerId, 'user-1');
      expect(controller.currentCall!.recipientId, 'user-2');
    });

    testWidgets('accepting a ringing call changes the UI to connected', (tester) async {
      final controller = MobileCallController();
      controller.setCurrentCall(
        MobileCallSession(
          id: 'call-123',
          conversationId: 'conversation-1',
          callerId: 'user-2',
          recipientId: 'user-1',
          callerName: 'Amina Yusuf',
          callerHandle: '@amina',
          type: MobileCallType.video,
          status: MobileCallStatus.ringing,
          createdAt: DateTime.now(),
        ),
      );

      await tester.pumpWidget(MaterialApp(home: CallsScreen(controller: controller)));
      await tester.tap(find.text('Accept'));
      await tester.pump();

      expect(find.text('Call connected'), findsOneWidget);
      expect(controller.callState, MobileCallStatus.connected);
    });

    testWidgets('declining changes the UI to declined', (tester) async {
      final controller = MobileCallController();
      controller.setCurrentCall(
        MobileCallSession(
          id: 'call-124',
          conversationId: 'conversation-2',
          callerId: 'user-2',
          recipientId: 'user-1',
          callerName: 'Zainab',
          callerHandle: '@zainab',
          type: MobileCallType.audio,
          status: MobileCallStatus.ringing,
          createdAt: DateTime.now(),
        ),
      );

      await tester.pumpWidget(MaterialApp(home: CallsScreen(controller: controller)));
      await tester.tap(find.text('Decline'));
      await tester.pump();

      expect(find.text('Call declined'), findsOneWidget);
      expect(controller.currentCall!.endedReason, MobileCallEndReason.declined);
    });

    testWidgets('cancelling an outgoing call changes the UI to cancelled', (tester) async {
      final controller = MobileCallController();
      controller.setCurrentCall(
        MobileCallSession(
          id: 'call-126',
          conversationId: 'conversation-4',
          callerId: 'user-1',
          recipientId: 'user-2',
          callerName: 'Tijjani',
          recipientName: 'Tijjani',
          type: MobileCallType.audio,
          status: MobileCallStatus.initiating,
          direction: MobileCallDirection.outgoing,
          createdAt: DateTime.now(),
        ),
      );

      await tester.pumpWidget(MaterialApp(home: CallsScreen(controller: controller)));
      await tester.tap(find.text('Cancel'));
      await tester.pump();

      expect(find.text('Call cancelled'), findsOneWidget);
      expect(controller.callState, MobileCallStatus.cancelled);
    });

    testWidgets('ending a connected call changes the UI to ended', (tester) async {
      final controller = MobileCallController();
      controller.setCurrentCall(
        MobileCallSession(
          id: 'call-127',
          conversationId: 'conversation-5',
          callerId: 'user-1',
          recipientId: 'user-2',
          callerName: 'Khadija',
          type: MobileCallType.audio,
          status: MobileCallStatus.connected,
          answeredAt: DateTime.now(),
          durationSeconds: 42,
          createdAt: DateTime.now(),
        ),
      );

      await tester.pumpWidget(MaterialApp(home: CallsScreen(controller: controller)));
      await tester.tap(find.text('End'));
      await tester.pump();

      expect(find.text('Call ended'), findsOneWidget);
      expect(controller.callState, MobileCallStatus.ended);
    });

    testWidgets('mute, video and speaker presentation state changes correctly', (tester) async {
      final controller = MobileCallController();
      controller.setCurrentCall(
        MobileCallSession(
          id: 'call-128',
          conversationId: 'conversation-6',
          callerId: 'user-1',
          recipientId: 'user-2',
          callerName: 'Laila',
          type: MobileCallType.video,
          status: MobileCallStatus.connected,
          isMuted: false,
          isVideoEnabled: true,
          isSpeakerEnabled: true,
          createdAt: DateTime.now(),
        ),
      );

      await tester.pumpWidget(MaterialApp(home: CallsScreen(controller: controller)));

      expect(find.text('Mute: Off'), findsOneWidget);
      expect(find.text('Video: On'), findsOneWidget);
      expect(find.text('Speaker: On'), findsOneWidget);

      await tester.tap(find.text('Mute: Off'));
      await tester.pump();
      expect(find.text('Mute: On'), findsOneWidget);
      expect(controller.currentCall!.isMuted, isTrue);

      await tester.tap(find.text('Video: On'));
      await tester.pump();
      expect(find.text('Video: Off'), findsOneWidget);
      expect(controller.currentCall!.isVideoEnabled, isFalse);

      await tester.tap(find.text('Speaker: On'));
      await tester.pump();
      expect(find.text('Speaker: Off'), findsOneWidget);
      expect(controller.currentCall!.isSpeakerEnabled, isFalse);
    });

    testWidgets('calls screen renders terminal state details for missed call', (tester) async {
      final controller = MobileCallController();
      controller.setCurrentCall(
        MobileCallSession(
          id: 'call-125',
          conversationId: 'conversation-3',
          callerId: 'user-2',
          recipientId: 'user-1',
          callerName: 'Fatima Bello',
          callerHandle: '@fatima',
          type: MobileCallType.audio,
          status: MobileCallStatus.missed,
          endedReason: MobileCallEndReason.missed,
          createdAt: DateTime.now(),
        ),
      );

      await tester.pumpWidget(
        MaterialApp(
          home: CallsScreen(controller: controller),
        ),
      );

      expect(find.text('Missed call'), findsOneWidget);
      expect(find.text('Fatima Bello'), findsOneWidget);
    });

    test('B2 applies an outgoing lifecycle deterministically', () {
      final controller = MobileCallController();
      final start = DateTime.now();

      controller.applyEvent(
        MobileCallEvent(callId: 'b2-outgoing', status: MobileCallStatus.initiating, eventTime: start),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-outgoing', status: MobileCallStatus.ringing, eventTime: start.add(const Duration(seconds: 1))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-outgoing', status: MobileCallStatus.accepted, eventTime: start.add(const Duration(seconds: 2))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-outgoing', status: MobileCallStatus.connecting, eventTime: start.add(const Duration(seconds: 3))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-outgoing', status: MobileCallStatus.connected, eventTime: start.add(const Duration(seconds: 4))),
      );
      controller.applyEvent(
        MobileCallEvent(
          callId: 'b2-outgoing',
          status: MobileCallStatus.ended,
          endedReason: MobileCallEndReason.normal,
          eventTime: start.add(const Duration(seconds: 5)),
        ),
      );

      expect(controller.currentCall!.status, MobileCallStatus.ended);
      expect(controller.currentCall!.endedReason, MobileCallEndReason.normal);
      expect(controller.history, isEmpty);
    });

    test('B2 applies incoming lifecycle and preserves direction', () {
      final controller = MobileCallController();
      final start = DateTime.now();

      controller.applyEvent(
        MobileCallEvent(
          callId: 'b2-incoming',
          status: MobileCallStatus.ringing,
          direction: MobileCallDirection.incoming,
          eventTime: start,
        ),
      );
      controller.applyEvent(
        MobileCallEvent(
          callId: 'b2-incoming',
          status: MobileCallStatus.accepted,
          direction: MobileCallDirection.incoming,
          eventTime: start.add(const Duration(seconds: 1)),
        ),
      );
      controller.applyEvent(
        MobileCallEvent(
          callId: 'b2-incoming',
          status: MobileCallStatus.connecting,
          direction: MobileCallDirection.incoming,
          eventTime: start.add(const Duration(seconds: 2)),
        ),
      );
      controller.applyEvent(
        MobileCallEvent(
          callId: 'b2-incoming',
          status: MobileCallStatus.connected,
          direction: MobileCallDirection.incoming,
          eventTime: start.add(const Duration(seconds: 3)),
        ),
      );

      expect(controller.currentCall!.direction, MobileCallDirection.incoming);
      expect(controller.currentCall!.status, MobileCallStatus.connected);
    });

    test('B2 rejects invalid transitions and ignores stale events', () {
      final controller = MobileCallController();
      final base = DateTime.now();

      controller.applyEvent(
        MobileCallEvent(callId: 'b2-invalid', status: MobileCallStatus.initiating, eventTime: base),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-invalid', status: MobileCallStatus.ringing, eventTime: base.add(const Duration(seconds: 1))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-invalid', status: MobileCallStatus.accepted, eventTime: base.add(const Duration(seconds: 2))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-invalid', status: MobileCallStatus.connecting, eventTime: base.add(const Duration(seconds: 3))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-invalid', status: MobileCallStatus.connected, eventTime: base.add(const Duration(seconds: 4))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-invalid', status: MobileCallStatus.ringing, eventTime: base.subtract(const Duration(seconds: 1))),
      );

      expect(controller.currentCall!.status, MobileCallStatus.connected);
    });

    test('B2 handles duplicate and terminal idempotent events safely', () {
      final controller = MobileCallController();
      final start = DateTime.now();

      controller.applyEvent(
        MobileCallEvent(callId: 'b2-duplicate', status: MobileCallStatus.ringing, eventTime: start),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-duplicate', status: MobileCallStatus.ringing, eventTime: start.add(const Duration(seconds: 1))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-duplicate', status: MobileCallStatus.declined, endedReason: MobileCallEndReason.declined, eventTime: start.add(const Duration(seconds: 2))),
      );
      controller.applyEvent(
        MobileCallEvent(callId: 'b2-duplicate', status: MobileCallStatus.declined, endedReason: MobileCallEndReason.declined, eventTime: start.add(const Duration(seconds: 3))),
      );

      expect(controller.currentCall!.status, MobileCallStatus.declined);
      expect(controller.currentCall!.endedReason, MobileCallEndReason.declined);
    });

    test('B2 preserves terminal metadata and deduplicates history updates', () {
      final controller = MobileCallController();
      final start = DateTime.now();

      controller.updateHistory(
        MobileCallHistoryItem(
          id: 'b2-hist',
          peerId: 'peer-1',
          peerName: 'Peer',
          peerHandle: '@peer',
          type: MobileCallType.audio,
          status: MobileCallStatus.missed,
          direction: MobileCallDirection.incoming,
          createdAt: start,
          durationSeconds: 0,
        ),
      );
      controller.updateHistory(
        MobileCallHistoryItem(
          id: 'b2-hist',
          peerId: 'peer-1',
          peerName: 'Peer',
          peerHandle: '@peer',
          type: MobileCallType.audio,
          status: MobileCallStatus.missed,
          direction: MobileCallDirection.incoming,
          createdAt: start.add(const Duration(minutes: 1)),
          durationSeconds: 0,
        ),
      );

      expect(controller.history.length, 1);
      expect(controller.history.first.peerName, 'Peer');
    });

    test('B2 resume reconciliation seam can reconcile stale active calls', () {
      final controller = MobileCallController();
      final base = DateTime.now();

      controller.applyEvent(
        MobileCallEvent(callId: 'b2-resume', status: MobileCallStatus.ringing, eventTime: base),
      );
      controller.reconcileWithServerState(
        MobileCallSession(
          id: 'b2-resume',
          conversationId: 'conversation-resume',
          callerId: 'user-1',
          recipientId: 'user-2',
          callerName: 'Resume',
          type: MobileCallType.audio,
          status: MobileCallStatus.ended,
          endedReason: MobileCallEndReason.normal,
          createdAt: base,
          endedAt: base.add(const Duration(minutes: 1)),
        ),
      );

      expect(controller.currentCall!.status, MobileCallStatus.ended);
    });
  });
}
