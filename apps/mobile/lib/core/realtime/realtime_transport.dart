import 'dart:convert';
import 'dart:io';

const int realtimeProtocolVersion = 1;
const int realtimeMaxFrameBytes = 64 * 1024;
const int realtimeMaxPayloadBytes = 48 * 1024;

enum RealtimeConnectionState { disconnected, connecting, authenticating, connected, reconnecting, failed }
enum RealtimeTransportErrorKind { malformedMessage, protocolError, authentication, disconnected, timeout, socket }

class RealtimeTransportError {
  final RealtimeTransportErrorKind kind;
  final String message;
  const RealtimeTransportError(this.kind, this.message);
}

class RealtimeConnectionContext {
  final String connectionId;
  final String sessionId;
  final String deviceId;
  const RealtimeConnectionContext({required this.connectionId, required this.sessionId, required this.deviceId});
}

class RealtimeInboundEvent {
  final String eventType;
  final Map<String, dynamic> envelope;
  final Map<String, dynamic> payload;
  final bool isUnknown;
  const RealtimeInboundEvent({required this.eventType, required this.envelope, required this.payload, required this.isUnknown});
}

abstract interface class RealtimeSocket {
  Stream<dynamic> get messages;
  Future<void> send(String text);
  Future<void> close();
}

typedef RealtimeSocketConnector = Future<RealtimeSocket> Function(Uri uri, Map<String, String> headers);

class IoRealtimeSocket implements RealtimeSocket {
  final WebSocket socket;
  IoRealtimeSocket(this.socket);
  @override Stream<dynamic> get messages => socket;
  @override Future<void> send(String text) async => socket.add(text);
  @override Future<void> close() => socket.close();
}

Future<RealtimeSocket> connectIoRealtimeSocket(Uri uri, Map<String, String> headers) async => IoRealtimeSocket(await WebSocket.connect(uri.toString(), headers: headers));

class RealtimeProtocol {
  static const knownEvents = {
    'connection:ack', 'connection:error', 'connection:reauthenticate', 'heartbeat:ack',
    'room:joined', 'room:left', 'room:state', 'room:participant-updated', 'room:terminated',
    'recovery:snapshot',
    'call:incoming', 'call:ringing', 'call:accepted', 'call:connecting', 'call:connected',
    'call:ended', 'call:busy', 'call:timeout', 'call:signal',
  };

  static RealtimeInboundEvent decode(dynamic raw, {RealtimeConnectionContext? context}) {
    if (raw is List<int>) throw const FormatException('Binary realtime frames are unsupported');
    if (raw is! String) throw const FormatException('Realtime frame must be text');
    if (utf8.encode(raw).length > realtimeMaxFrameBytes) throw const FormatException('Realtime frame is too large');
    final decoded = jsonDecode(raw);
    if (decoded is! Map) throw const FormatException('Realtime frame root must be an object');
    final envelope = Map<String, dynamic>.from(decoded);
    if (envelope['version'] != realtimeProtocolVersion) throw const FormatException('Unsupported realtime protocol version');
    final eventType = envelope['eventType'];
    if (eventType is! String || eventType.length > 96) throw const FormatException('Invalid realtime event type');
    final payload = envelope['payload'];
    if (payload is! Map) throw const FormatException('Realtime event payload must be an object');
    if (utf8.encode(jsonEncode(payload)).length > realtimeMaxPayloadBytes) throw const FormatException('Realtime payload is too large');
    if (context != null) {
      if (envelope['connectionId'] != null && envelope['connectionId'] != context.connectionId) throw const FormatException('Realtime connection identity mismatch');
      if (envelope['sessionId'] != null && envelope['sessionId'] != context.sessionId) throw const FormatException('Realtime session identity mismatch');
      if (envelope['deviceId'] != null && envelope['deviceId'] != context.deviceId) throw const FormatException('Realtime device identity mismatch');
    }
    return RealtimeInboundEvent(eventType: eventType, envelope: envelope, payload: Map<String, dynamic>.from(payload), isUnknown: !knownEvents.contains(eventType));
  }

  static String encodeCommand(Map<String, dynamic> command) {
    final encoded = jsonEncode(command);
    if (utf8.encode(encoded).length > realtimeMaxFrameBytes) throw const FormatException('Realtime frame is too large');
    final payload = command['payload'];
    if (payload != null && utf8.encode(jsonEncode(payload)).length > realtimeMaxPayloadBytes) throw const FormatException('Realtime payload is too large');
    return encoded;
  }
}