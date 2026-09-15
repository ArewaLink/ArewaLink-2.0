import 'dart:async';

import '../constants/app_constants.dart';
import '../services/mobile_api_client.dart';
import 'realtime_transport.dart';

class RealtimeConnectionManager {
  final MobileSessionStore sessionStore;
  final RealtimeSocketConnector connector;
  final Duration heartbeatInterval;
  final Duration reconnectDelay;
  final bool autoReconnect;
  final _states = StreamController<RealtimeConnectionState>.broadcast();
  final _events = StreamController<RealtimeInboundEvent>.broadcast();
  final _errors = StreamController<RealtimeTransportError>.broadcast();
  RealtimeConnectionState _state = RealtimeConnectionState.disconnected;
  RealtimeSocket? _socket;
  StreamSubscription<dynamic>? _subscription;
  Timer? _heartbeat;
  RealtimeConnectionContext? _context;
  bool _disposed = false;
  bool _manualDisconnect = false;

  RealtimeConnectionManager({MobileSessionStore? sessionStore, RealtimeSocketConnector? connector, this.heartbeatInterval = const Duration(seconds: 30), this.reconnectDelay = const Duration(seconds: 1), this.autoReconnect = true})
      : sessionStore = sessionStore ?? MobileSessionStore(), connector = connector ?? connectIoRealtimeSocket;

  RealtimeConnectionState get state => _state;
  RealtimeConnectionContext? get context => _context;
  Stream<RealtimeConnectionState> get states => _states.stream;
  Stream<RealtimeInboundEvent> get events => _events.stream;
  Stream<RealtimeTransportError> get errors => _errors.stream;

  Future<void> connect() async {
    if (_disposed || _state == RealtimeConnectionState.connected || _state == RealtimeConnectionState.connecting || _state == RealtimeConnectionState.authenticating) return;
    _manualDisconnect = false;
    _setState(_state == RealtimeConnectionState.failed ? RealtimeConnectionState.reconnecting : RealtimeConnectionState.connecting);
    final session = await sessionStore.loadSession();
    if (session == null || session.accessToken.isEmpty) {
      _error(const RealtimeTransportError(RealtimeTransportErrorKind.authentication, 'Authenticated session is required'));
      _setState(RealtimeConnectionState.failed);
      return;
    }
    _setState(RealtimeConnectionState.authenticating);
    try {
      final socket = await connector(_realtimeUri(MobileConstants.defaultApiBaseUrl), {'Authorization': 'Bearer ${session.accessToken}'}).timeout(const Duration(seconds: 15));
      _socket = socket;
      _subscription = socket.messages.listen(_message, onError: (_) => _error(const RealtimeTransportError(RealtimeTransportErrorKind.socket, 'Realtime socket error')), onDone: _done);
      _heartbeat?.cancel();
      _heartbeat = Timer.periodic(heartbeatInterval, (_) => _state == RealtimeConnectionState.connected ? unawaited(sendHeartbeat(correlationId: 'heartbeat_${DateTime.now().millisecondsSinceEpoch}')) : null);
    } catch (_) {
      _error(const RealtimeTransportError(RealtimeTransportErrorKind.socket, 'Realtime connection failed'));
      _setState(RealtimeConnectionState.failed);
    }
  }

  Future<void> disconnect() async { _manualDisconnect = true; await _close(); if (!_disposed) _setState(RealtimeConnectionState.disconnected); }
  Future<void> onResume() async { if (_state == RealtimeConnectionState.disconnected || _state == RealtimeConnectionState.failed) await connect(); }
  Future<void> onPause() => disconnect();

  Future<void> sendCommand(Map<String, dynamic> command) async {
    if (_state != RealtimeConnectionState.connected || _socket == null) throw StateError('Realtime transport is not connected');
    await _socket!.send(RealtimeProtocol.encodeCommand(command));
  }

  Future<void> sendHeartbeat({required String correlationId}) => sendCommand({'version': realtimeProtocolVersion, 'commandType': 'heartbeat', 'correlationId': correlationId, 'payload': <String, dynamic>{}});

  Future<void> dispose() async { _disposed = true; await _close(); await _states.close(); await _events.close(); await _errors.close(); }

  void _message(dynamic raw) {
    try {
      final event = RealtimeProtocol.decode(raw, context: _context);
      if (event.eventType == 'connection:ack') {
        final p = event.payload;
        final id = p['connectionId'] ?? event.envelope['connectionId'];
        final session = p['sessionId'] ?? event.envelope['sessionId'];
        final device = p['deviceId'] ?? event.envelope['deviceId'];
        if (id is! String || session is! String || device is! String) throw const FormatException('Incomplete connection acknowledgement');
        _context = RealtimeConnectionContext(connectionId: id, sessionId: session, deviceId: device);
        _setState(RealtimeConnectionState.connected);
      }
      if (event.isUnknown) _error(const RealtimeTransportError(RealtimeTransportErrorKind.protocolError, 'Unknown realtime event ignored'));
      _events.add(event);
    } catch (_) { _error(const RealtimeTransportError(RealtimeTransportErrorKind.malformedMessage, 'Malformed realtime message ignored')); }
  }

  void _done() {
    unawaited(_close());
    if (!_manualDisconnect && !_disposed && autoReconnect) {
      _setState(RealtimeConnectionState.reconnecting);
      Future<void>.delayed(reconnectDelay, connect);
    } else if (!_disposed) {
      _setState(RealtimeConnectionState.disconnected);
    }
  }
  Future<void> _close() async { _heartbeat?.cancel(); _heartbeat = null; await _subscription?.cancel(); _subscription = null; await _socket?.close(); _socket = null; _context = null; }
  Uri _realtimeUri(String baseUrl) { final base = Uri.parse(baseUrl); final scheme = base.scheme == 'https' ? 'wss' : 'ws'; final path = base.path.replaceFirst(RegExp(r'/api/v1/?$'), ''); return base.replace(scheme: scheme, path: '${path.isEmpty ? '' : path}/realtime', query: null, fragment: null); }
  void _setState(RealtimeConnectionState value) { if (!_disposed && _state != value) { _state = value; _states.add(value); } }
  void _error(RealtimeTransportError error) { if (!_disposed) _errors.add(error); }
}