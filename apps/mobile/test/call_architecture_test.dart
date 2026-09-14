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
  });
}
