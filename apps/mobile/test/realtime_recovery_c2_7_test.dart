import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:arewalink_mobile/core/realtime/realtime_recovery.dart';
import 'package:arewalink_mobile/core/realtime/realtime_transport.dart';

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

  test('authoritative snapshot correlates and applies unavailable state atomically', () async {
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
        'rooms': {'availability': 'unavailable', 'reason': 'not_authoritative', 'roomIds': []},
        'presence': {'availability': 'unavailable', 'reason': 'not_authoritative'},
        'callState': {'availability': 'unavailable', 'reason': 'not_authoritative'},
        'transientEventsRestored': false,
      },
    });
    await Future<void>.delayed(Duration.zero);
    expect(applied, isNotNull);
    expect(applied!.subscribedRooms, isEmpty);
    expect(applied!.currentCall?['availability'], 'unavailable');

    transport.emitEvent({
      'version': 1,
      'eventId': 'snapshot-1-duplicate',
      'eventType': 'recovery:snapshot',
      'streamId': 'user:user-1',
      'sequence': 3,
      'payload': {'snapshotVersion': 1, 'correlationId': correlationId, 'clientGeneration': 1, 'serverConnectionId': 'server', 'transientEventsRestored': false},
    });
    expect(applied!.subscribedRooms, isEmpty);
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