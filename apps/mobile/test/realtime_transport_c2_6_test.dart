import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:arewalink_mobile/core/realtime/realtime_connection_manager.dart';
import 'package:arewalink_mobile/core/realtime/realtime_transport.dart';
import 'package:arewalink_mobile/core/services/mobile_api_client.dart';

class FakeSocket implements RealtimeSocket {
  final controller = StreamController<dynamic>.broadcast();
  final sent = <String>[];
  @override Stream<dynamic> get messages => controller.stream;
  @override Future<void> send(String text) async => sent.add(text);
  @override Future<void> close() async => controller.close();
  Future<void> emit(dynamic value) async => controller.add(value);
}

class InMemorySessionStore extends MobileSessionStore {
  MobileAuthSession? session;

  @override
  Future<void> saveSession(MobileAuthSession value) async {
    session = value;
  }

  @override
  Future<MobileAuthSession?> loadSession() async => session;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('protocol decoding rejects malformed, unknown, version, and oversized messages', () {
    const context = RealtimeConnectionContext(connectionId: 'conn', sessionId: 'session', deviceId: 'device');
    expect(() => RealtimeProtocol.decode('{bad', context: context), throwsFormatException);
    expect(() => RealtimeProtocol.decode('null', context: context), throwsFormatException);
    expect(() => RealtimeProtocol.decode('[]', context: context), throwsFormatException);
    expect(() => RealtimeProtocol.decode(jsonEncode({'version': 99, 'eventType': 'heartbeat:ack', 'payload': {}, 'connectionId': 'conn', 'sessionId': 'session', 'deviceId': 'device'}), context: context), throwsFormatException);
    expect(() => RealtimeProtocol.decode('x' * (realtimeMaxFrameBytes + 1), context: context), throwsFormatException);
    expect(RealtimeProtocol.decode(jsonEncode({'version': 1, 'eventType': 'unknown:event', 'payload': {}, 'connectionId': 'conn', 'sessionId': 'session', 'deviceId': 'device'}), context: context).isUnknown, isTrue);
  });

  test('manager connects with bearer auth and preserves server connection identity', () async {
    final store = InMemorySessionStore();
    await store.saveSession(const MobileAuthSession(accessToken: 'secret-token', refreshToken: 'refresh', userId: 'user-1', deviceId: 'device-1'));
    final socket = FakeSocket();
    Uri? uri;
    Map<String, String>? headers;
    final manager = RealtimeConnectionManager(sessionStore: store, connector: (value, sentHeaders) async { uri = value; headers = sentHeaders; return socket; });
    await manager.connect();
    expect(manager.state, RealtimeConnectionState.authenticating);
    expect(uri.toString(), 'wss://api.arewalink.com/realtime');
    expect(uri.toString(), isNot(contains('token')));
    expect(headers?['Authorization'], 'Bearer secret-token');
    await socket.emit(jsonEncode({'version': 1, 'eventId': 'evt-1', 'eventType': 'connection:ack', 'occurredAt': DateTime.now().toIso8601String(), 'streamId': 'user:user-1', 'sequence': 1, 'connectionId': 'server-connection', 'sessionId': 'session-1', 'deviceId': 'device-1', 'payload': {'connectionId': 'server-connection', 'sessionId': 'session-1', 'deviceId': 'device-1'}}));
    await Future<void>.delayed(Duration.zero);
    expect(manager.state, RealtimeConnectionState.connected);
    expect(manager.context?.connectionId, 'server-connection');
    expect(socket.sent.join(), isNot(contains('secret-token')));
    await manager.dispose();
  });

  test('manager handles unknown events and cleans heartbeat on disconnect', () async {
    final store = InMemorySessionStore();
    await store.saveSession(const MobileAuthSession(accessToken: 'token', refreshToken: 'refresh', userId: 'user-1', deviceId: 'device-1'));
    final socket = FakeSocket();
    final manager = RealtimeConnectionManager(sessionStore: store, connector: (_, __) async => socket, heartbeatInterval: const Duration(milliseconds: 10));
    final errors = <RealtimeTransportError>[];
    final subscription = manager.errors.listen(errors.add);
    await manager.connect();
    await socket.emit(jsonEncode({'version': 1, 'eventId': 'evt-1', 'eventType': 'unknown:event', 'occurredAt': DateTime.now().toIso8601String(), 'streamId': 'user:user-1', 'sequence': 1, 'connectionId': 'server', 'sessionId': 'session', 'deviceId': 'device', 'payload': {}}));
    await Future<void>.delayed(Duration.zero);
    expect(errors, isNotEmpty);
    await manager.disconnect();
    expect(manager.state, RealtimeConnectionState.disconnected);
    await subscription.cancel();
    await manager.dispose();
  });
}