import 'dart:async';

import 'realtime_transport.dart';

typedef RealtimeRecoverySnapshot = Map<String, dynamic>;

abstract interface class RealtimeRecoveryTransport {
  RealtimeConnectionState get state;
  RealtimeConnectionContext? get context;
  Stream<RealtimeConnectionState> get states;
  Stream<RealtimeInboundEvent> get events;
  Future<void> connect();
  Future<void> disconnect();
  Future<void> sendCommand(Map<String, dynamic> command);
  Future<void> dispose();
}

class RealtimeManagerTransportAdapter implements RealtimeRecoveryTransport {
  final dynamic manager;
  RealtimeManagerTransportAdapter(this.manager);
  @override RealtimeConnectionState get state => manager.state as RealtimeConnectionState;
  @override RealtimeConnectionContext? get context => manager.context as RealtimeConnectionContext?;
  @override Stream<RealtimeConnectionState> get states => manager.states as Stream<RealtimeConnectionState>;
  @override Stream<RealtimeInboundEvent> get events => manager.events as Stream<RealtimeInboundEvent>;
  @override Future<void> connect() => manager.connect() as Future<void>;
  @override Future<void> disconnect() => manager.disconnect() as Future<void>;
  @override Future<void> sendCommand(Map<String, dynamic> command) => manager.sendCommand(command) as Future<void>;
  @override Future<void> dispose() => manager.dispose() as Future<void>;
}

class RealtimeAuthoritativeSnapshot {
  final RealtimeConnectionState connectionState;
  final RealtimeConnectionContext? context;
  final Set<String> subscribedRooms;
  final Map<String, dynamic>? currentCall;
  final Map<String, dynamic>? presence;
  final bool transientEventsRestored;
  final List<Map<String, dynamic>> recoveryResults;

  const RealtimeAuthoritativeSnapshot({required this.connectionState, this.context, this.subscribedRooms = const {}, this.currentCall, this.presence, this.transientEventsRestored = false, this.recoveryResults = const []});
}

typedef RealtimeSnapshotReconciler = Future<void> Function(RealtimeAuthoritativeSnapshot snapshot);

class RealtimeRecoveryCoordinator {
  final RealtimeRecoveryTransport transport;
  final RealtimeSnapshotReconciler? reconcile;
  final int maxAttempts;
  final Duration initialDelay;
  final Duration maxDelay;
  final int maxSeenEventIds;
  final _states = StreamController<RealtimeConnectionState>.broadcast();
  final _errors = StreamController<RealtimeTransportError>.broadcast();
  StreamSubscription<RealtimeConnectionState>? _stateSubscription;
  StreamSubscription<RealtimeInboundEvent>? _eventSubscription;
  Timer? _retryTimer;
  final Set<String> _seenEventIds = <String>{};
  final Map<String, int> _streamSequences = <String, int>{};
  int _attempt = 0;
  int _generation = 0;
  String? _pendingCorrelationId;
  int? _pendingGeneration;
  int _latestSnapshotVersion = 0;
  bool _recovering = false;
  bool _disposed = false;
  bool _paused = false;

  RealtimeRecoveryCoordinator({required this.transport, this.reconcile, this.maxAttempts = 3, this.initialDelay = const Duration(seconds: 1), this.maxDelay = const Duration(seconds: 8), this.maxSeenEventIds = 512});

  Stream<RealtimeConnectionState> get states => _states.stream;
  Stream<RealtimeTransportError> get errors => _errors.stream;
  int get attempt => _attempt;
  int get generation => _generation;

  Future<void> start() async {
    if (_disposed) return;
    _stateSubscription ??= transport.states.listen(_handleState);
    _eventSubscription ??= transport.events.listen(_handleEvent);
    await transport.connect();
  }

  Future<void> pause() async {
    _paused = true;
    _cancelRetry();
    _attempt = 0;
    await transport.disconnect();
  }

  Future<void> resume() async {
    if (_disposed) return;
    _paused = false;
    if (transport.state == RealtimeConnectionState.disconnected || transport.state == RealtimeConnectionState.failed) await start();
  }

  Future<void> cancelRecovery() async {
    _cancelRetry();
    _attempt = 0;
    await transport.disconnect();
  }

  Future<void> dispose() async {
    _disposed = true;
    _cancelRetry();
    await _stateSubscription?.cancel();
    await _eventSubscription?.cancel();
    await _states.close();
    await _errors.close();
    await transport.dispose();
  }

  void _handleState(RealtimeConnectionState state) {
    if (_disposed) return;
    _states.add(state);
    if (state == RealtimeConnectionState.connected) {
      _attempt = 0;
      _generation += 1;
      _recovering = false;
      _cancelRetry();
      _sendRecoveryRequest();
    } else if (state == RealtimeConnectionState.disconnected && !_paused) {
      _scheduleReconnect();
    }
  }

  void _handleEvent(RealtimeInboundEvent event) {
    if (_disposed || _paused) return;
    final eventId = event.envelope['eventId'];
    if (eventId is String && eventId.isNotEmpty) {
      if (!_seenEventIds.add(eventId)) return;
      if (_seenEventIds.length > maxSeenEventIds) _seenEventIds.remove(_seenEventIds.first);
    }
    final streamId = event.envelope['streamId'];
    final sequence = event.envelope['sequence'];
    if (streamId is String && sequence is int) {
      final last = _streamSequences[streamId];
      if (last != null && sequence <= last) return;
      if (last != null && sequence > last + 1) {
        _requestRecoveryForGap();
        return;
      }
      _streamSequences[streamId] = sequence;
    }
    if (event.eventType == 'recovery:snapshot') _applyRecoverySnapshot(event);
  }

  void _scheduleReconnect() {
    if (_disposed || _paused || _recovering || _retryTimer != null || _attempt >= maxAttempts) return;
    _recovering = true;
    _attempt += 1;
    final multiplier = 1 << (_attempt - 1);
    final delay = Duration(milliseconds: (initialDelay.inMilliseconds * multiplier).clamp(0, maxDelay.inMilliseconds));
    _retryTimer = Timer(delay, () async {
      _retryTimer = null;
      _recovering = false;
      if (!_disposed && !_paused) await transport.connect();
    });
  }

  Future<void> _sendRecoveryRequest() async {
    if (_disposed || _paused || transport.state != RealtimeConnectionState.connected) return;
    final cursors = _streamSequences.entries.map((entry) => <String, dynamic>{'streamId': entry.key, 'sequence': entry.value}).toList();
    try {
      final correlationId = 'recovery_${_generation}';
      _pendingCorrelationId = correlationId;
      _pendingGeneration = _generation;
      await transport.sendCommand({'version': realtimeProtocolVersion, 'commandType': 'recovery:resume', 'correlationId': correlationId, 'payload': {'clientGeneration': _generation, 'previousConnectionId': transport.context?.connectionId, 'cursors': cursors, 'reason': 'transport_disconnect'}});
    } catch (_) {
      _errors.add(const RealtimeTransportError(RealtimeTransportErrorKind.socket, 'Recovery request could not be sent'));
    }
  }

  void _applyRecoverySnapshot(RealtimeInboundEvent event) {
    if (_disposed || _pendingCorrelationId == null || _pendingGeneration == null) return;
    final payload = event.payload;
    if (payload['correlationId'] != _pendingCorrelationId || payload['clientGeneration'] != _pendingGeneration) return;
    final serverConnectionId = payload['serverConnectionId'];
    if (serverConnectionId is! String || transport.context?.connectionId != serverConnectionId) return;
    final version = payload['snapshotVersion'];
    if (version is! int || version <= _latestSnapshotVersion) return;
    final transientEventsRestored = payload['transientEventsRestored'];
    if (transientEventsRestored is! bool) return;
    _latestSnapshotVersion = version;
    _pendingCorrelationId = null;
    _pendingGeneration = null;
    final snapshot = RealtimeAuthoritativeSnapshot(
      connectionState: RealtimeConnectionState.connected,
      context: transport.context,
      subscribedRooms: ((payload['rooms'] as Map?)?['roomIds'] as List?)?.whereType<String>().toSet() ?? const {},
      presence: (payload['presence'] as Map?)?.cast<String, dynamic>(),
      currentCall: (payload['callState'] as Map?)?.cast<String, dynamic>(),
      transientEventsRestored: transientEventsRestored,
      recoveryResults: ((payload['recoveryResults'] as List?) ?? const [])
          .whereType<Map>()
          .map((result) => Map<String, dynamic>.from(result))
          .toList(growable: false),
    );
    if (reconcile != null) unawaited(reconcile!(snapshot));
  }

  void _requestRecoveryForGap() {
    if (_disposed || _paused || _pendingCorrelationId != null || transport.state != RealtimeConnectionState.connected) return;
    _generation += 1;
    unawaited(_sendRecoveryRequest());
  }

  void _cancelRetry() {
    _retryTimer?.cancel();
    _retryTimer = null;
    _recovering = false;
  }
}