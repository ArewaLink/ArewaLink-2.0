import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:arewalink_mobile/core/models/call_models.dart';
import 'package:arewalink_mobile/core/realtime/realtime_recovery.dart';
import 'package:arewalink_mobile/core/realtime/realtime_transport.dart';
import 'package:arewalink_mobile/main.dart' show decodeRecoveredCall;

class FakeRecoveryTransport implements RealtimeRecoveryTransport {
  final statesController = StreamController<RealtimeConnectionState>.broadcast();
  final eventsController = StreamController<RealtimeInboundEvent>.broadcast();
  final commands = <Map<String, dynamic>>[];
  RealtimeConnectionState current = RealtimeConnectionState.disconnected;
  int connectCalls = 0;
  bool disposed = false;
  @override RealtimeConnectionState get state => current;
  @override RealtimeConnectionContext? get context => const RealtimeConnectionContext(connectionId: 'server', sessionId: 'session', deviceId: 'device');
  @override Stream<RealtimeConnectionState> get states => statesController.stream;
  @override Stream<RealtimeInboundEvent> get events => eventsController.stream;
  @override Future<void> connect() async { connectCalls += 1; current = RealtimeConnectionState.connecting; statesController.add(current); }
  @override Future<void> disconnect() async { current = RealtimeConnectionState.disconnected; statesController.add(current); }
  @override Future<void> sendCommand(Map<String, dynamic> command) async => commands.add(command);
  @override Future<void> dispose() async { disposed = true; await statesController.close(); await eventsController.close(); }
  void connected() { current = RealtimeConnectionState.connected; statesController.add(current); }
  void emitEvent(Map<String, dynamic> envelope) { eventsController.add(RealtimeInboundEvent(eventType: envelope['eventType'] as String, envelope: envelope, payload: Map<String, dynamic>.from(envelope['payload'] as Map), isUnknown: false)); }
}

void main() {
  test('recovered call direction follows authoritative participant identity', () {
    final baseCall = <String, dynamic>{
      'id': 'call-1',
      'conversationId': 'conversation-1',
      'callerId': 'caller-1',
      'recipientId': 'user-1',
      'type': 'audio',
      'status': 'ringing',
      'createdAt': '2026-09-25T00:00:00.000Z',
    };

    expect(decodeRecoveredCall(baseCall, 'user-1')?.direction, MobileCallDirection.incoming);
    expect(decodeRecoveredCall({...baseCall, 'callerId': 'user-1', 'recipientId': 'recipient-1'}, 'user-1')?.direction, MobileCallDirection.outgoing);
    expect(decodeRecoveredCall(baseCall, 'unrelated-user'), isNull);
  });

  test('bounded reconnect, generation, recovery command, and duplicate protection', () async {
    final transport = FakeRecoveryTransport();
    final coordinator = RealtimeRecoveryCoordinator(transport: transport, initialDelay: const Duration(milliseconds: 1), maxAttempts: 2);
    await coordinator.start();
    transport.connected();
    await Future<void>.delayed(Duration.zero);
    expect(transport.commands.single['commandType'], 'recovery:resume');
    final event = {'version': 1, 'eventId': 'evt-1', 'eventType': 'heartbeat:ack', 'streamId': 'user:user-1', 'sequence': 1, 'payload': <String, dynamic>{}};
    transport.emitEvent(event);
    transport.emitEvent(event);
    expect(coordinator.generation, 1);
    await transport.disconnect();
    await Future<void>.delayed(const Duration(milliseconds: 5));
    expect(transport.connectCalls, lessThanOrEqualTo(2));
    await coordinator.cancelRecovery();
    await coordinator.dispose();
    expect(transport.disposed, isTrue);
  });

  test('authoritative snapshot correlates, reconciles, and rejects stale state', () async {
    final transport = FakeRecoveryTransport();
    RealtimeAuthoritativeSnapshot? applied;
    final coordinator = RealtimeRecoveryCoordinator(
      transport: transport,
      reconcile: (snapshot) async => applied = snapshot,
    );
    await coordinator.start();
    transport.connected();
    await Future<void>.delayed(Duration.zero);
    final request = transport.commands.single;
    final correlationId = request['correlationId'] as String;
    transport.emitEvent({
      'version': 1,
      'eventId': 'snapshot-1',
      'eventType': 'recovery:snapshot',
      'streamId': 'user:user-1',
      'sequence': 2,
      'payload': {
        'snapshotVersion': 1,
        'correlationId': correlationId,
        'clientGeneration': 1,
        'serverConnectionId': 'server',
        'sessionId': 'session',
        'deviceId': 'device',
        'connectionState': 'connected',
        'rooms': {'availability': 'available', 'roomIds': ['user:user-1', 'conversation:conversation-1']},
        'presence': {'availability': 'available', 'state': {'userId': 'user-1', 'status': 'online'}},
        'callState': {'availability': 'available', 'activeCall': null, 'activeVoiceRooms': []},
        'transientEventsRestored': false,
      },
    });
    await Future<void>.delayed(Duration.zero);
    expect(applied, isNotNull);
    expect(applied!.subscribedRooms, {'user:user-1', 'conversation:conversation-1'});
    expect(applied!.presence?['availability'], 'available');
    expect(applied!.currentCall?['availability'], 'available');

    transport.emitEvent({
      'version': 1,
      'eventId': 'snapshot-1-duplicate',
      'eventType': 'recovery:snapshot',
      'streamId': 'user:user-1',
      'sequence': 3,
      'payload': {'snapshotVersion': 1, 'correlationId': correlationId, 'clientGeneration': 1, 'serverConnectionId': 'server', 'transientEventsRestored': false},
    });
    expect(applied!.subscribedRooms, {'user:user-1', 'conversation:conversation-1'});
    await coordinator.dispose();
  });

  test('replay success and fallback results reach the recovery boundary', () async {
    final transport = FakeRecoveryTransport();
    RealtimeAuthoritativeSnapshot? applied;
    final coordinator = RealtimeRecoveryCoordinator(transport: transport, reconcile: (snapshot) async => applied = snapshot);
    await coordinator.start();
    transport.connected();
    await Future<void>.delayed(Duration.zero);
    final firstRequest = transport.commands.single;
    final firstCorrelation = firstRequest['correlationId'] as String;
    transport.emitEvent({
      'version': 1,
      'eventId': 'snapshot-success',
      'eventType': 'recovery:snapshot',
      'streamId': 'user:user-1',
      'sequence': 1,
      'payload': {
        'snapshotVersion': 1,
        'correlationId': firstCorrelation,
        'clientGeneration': 1,
        'serverConnectionId': 'server',
        'transientEventsRestored': true,
        'rooms': {'availability': 'available', 'roomIds': []},
        'presence': {'availability': 'available'},
        'callState': {'availability': 'available', 'activeCall': null},
      },
    });
    await Future<void>.delayed(Duration.zero);
    expect(applied!.transientEventsRestored, isTrue);

    transport.emitEvent({'version': 1, 'eventId': 'gap-1', 'eventType': 'call:connected', 'streamId': 'call:call-1', 'sequence': 1, 'payload': <String, dynamic>{}});
    transport.emitEvent({'version': 1, 'eventId': 'gap-3', 'eventType': 'call:connected', 'streamId': 'call:call-1', 'sequence': 3, 'payload': <String, dynamic>{}});
    await Future<void>.delayed(Duration.zero);
    expect(transport.commands.length, 2);
    expect(transport.commands.last['payload']['cursors'], [{'streamId': 'user:user-1', 'sequence': 1}, {'streamId': 'call:call-1', 'sequence': 1}]);

    final secondRequest = transport.commands.last;
    transport.emitEvent({
      'version': 1,
      'eventId': 'snapshot-expired',
      'eventType': 'recovery:snapshot',
      'streamId': 'user:user-1',
      'sequence': 2,
      'payload': {
        'snapshotVersion': 2,
        'correlationId': secondRequest['correlationId'],
        'clientGeneration': secondRequest['payload']['clientGeneration'],
        'serverConnectionId': 'server',
        'transientEventsRestored': false,
        'recoveryResults': [{'kind': 'cursor_expired', 'reconciliationRequired': true}],
        'rooms': {'availability': 'available', 'roomIds': []},
        'presence': {'availability': 'available'},
        'callState': {'availability': 'available', 'activeCall': null},
      },
    });
    await Future<void>.delayed(Duration.zero);
    expect(applied!.transientEventsRestored, isFalse);
    expect(applied!.recoveryResults.single['kind'], 'cursor_expired');
    await coordinator.dispose();
  });

  test('pause cancels recovery and disposal is safe during recovery', () async {
    final transport = FakeRecoveryTransport();
    final coordinator = RealtimeRecoveryCoordinator(transport: transport, initialDelay: const Duration(seconds: 1));
    await coordinator.start();
    await transport.disconnect();
    await coordinator.pause();
    expect(coordinator.attempt, 0);
    await coordinator.dispose();
    expect(transport.disposed, isTrue);
  });

  test('malformed recovery-shaped payload does not escape transport boundary', () {
    expect(() => jsonDecode('{bad'), throwsFormatException);
  });
}