import 'dart:async';

import 'package:flutter/foundation.dart';

import '../models/call_models.dart';

class MobileCallController extends ChangeNotifier {
  MobileCallSession? _currentCall;
  MobileCallStatus _callState = MobileCallStatus.idle;
  final List<MobileCallHistoryItem> _history = <MobileCallHistoryItem>[];
  final StreamController<MobileCallSession> _stateController = StreamController<MobileCallSession>.broadcast();

  MobileCallSession? get currentCall => _currentCall;
  MobileCallStatus get callState => _callState;
  bool get isMuted => _currentCall?.isMuted ?? false;
  bool get isVideoEnabled => _currentCall?.isVideoEnabled ?? true;
  bool get isSpeakerEnabled => _currentCall?.isSpeakerEnabled ?? true;
  String get currentCallSummary => _currentCall == null ? '' : '${_currentCall!.callerName ?? 'Call'} ${_currentCall!.status.name}';
  List<MobileCallHistoryItem> get history => List<MobileCallHistoryItem>.unmodifiable(_history);
  Stream<MobileCallSession> get stateStream => _stateController.stream;

  void setCurrentCall(MobileCallSession? call) {
    _currentCall = call;
    _callState = call?.status ?? MobileCallStatus.idle;
    if (call != null) {
      _stateController.add(call);
    }
    notifyListeners();
  }

  Future<void> initiateCall({
    required String callerId,
    required String recipientId,
    required String recipientName,
    required String recipientHandle,
    required MobileCallType type,
    String? conversationId,
  }) async {
    final call = MobileCallSession(
      id: 'call_${DateTime.now().microsecondsSinceEpoch}',
      conversationId: conversationId ?? 'conversation_${DateTime.now().microsecondsSinceEpoch}',
      callerId: callerId,
      recipientId: recipientId,
      recipientName: recipientName,
      recipientHandle: recipientHandle,
      type: type,
      status: MobileCallStatus.initiating,
      direction: MobileCallDirection.outgoing,
      createdAt: DateTime.now(),
      isMuted: isMuted,
      isVideoEnabled: isVideoEnabled,
      isSpeakerEnabled: isSpeakerEnabled,
    );

    setCurrentCall(call);
  }

  Future<void> acceptCall(String callId) async {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }

    final accepted = call.copyWith(
      status: MobileCallStatus.connected,
      answeredAt: DateTime.now(),
      endedReason: null,
    );
    setCurrentCall(accepted);
  }

  Future<void> declineCall(String callId) async {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }

    final declined = call.copyWith(
      status: MobileCallStatus.declined,
      endedReason: MobileCallEndReason.declined,
      endedAt: DateTime.now(),
    );
    setCurrentCall(declined);
  }

  Future<void> rejectBusy(String callId) async {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }

    final busy = call.copyWith(
      status: MobileCallStatus.busy,
      endedReason: MobileCallEndReason.busy,
      endedAt: DateTime.now(),
    );
    setCurrentCall(busy);
  }

  Future<void> cancelCall(String callId) async {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }

    final cancelled = call.copyWith(
      status: MobileCallStatus.cancelled,
      endedReason: MobileCallEndReason.cancelled,
      endedAt: DateTime.now(),
    );
    setCurrentCall(cancelled);
  }

  Future<void> endCall(String callId) async {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }

    final ended = call.copyWith(
      status: MobileCallStatus.ended,
      endedReason: MobileCallEndReason.normal,
      endedAt: DateTime.now(),
    );
    setCurrentCall(ended);
  }

  Future<void> markConnected(String callId) async {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }

    final connected = call.copyWith(
      status: MobileCallStatus.connected,
      answeredAt: call.answeredAt ?? DateTime.now(),
    );
    setCurrentCall(connected);
  }

  Future<void> updateMuteState({required bool isMuted}) async {
    final call = _currentCall;
    if (call == null) {
      return;
    }
    setCurrentCall(call.copyWith(isMuted: isMuted));
  }

  Future<void> updateVideoState({required bool isVideoOff}) async {
    final call = _currentCall;
    if (call == null) {
      return;
    }
    setCurrentCall(call.copyWith(isVideoEnabled: !isVideoOff));
  }

  Future<void> updateSpeakerState({required bool isSpeakerOn}) async {
    final call = _currentCall;
    if (call == null) {
      return;
    }
    setCurrentCall(call.copyWith(isSpeakerEnabled: isSpeakerOn));
  }

  void markMissed(String callId) {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }
    final missed = call.copyWith(
      status: MobileCallStatus.missed,
      endedReason: MobileCallEndReason.missed,
      endedAt: DateTime.now(),
    );
    setCurrentCall(missed);
  }

  void markFailed(String callId, {String? reason}) {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }
    final failed = call.copyWith(
      status: MobileCallStatus.failed,
      endedReason: MobileCallEndReason.failed,
      endedAt: DateTime.now(),
      failureReason: reason,
    );
    setCurrentCall(failed);
  }

  void markTimedOut(String callId) {
    final call = _currentCall;
    if (call == null || call.id != callId) {
      return;
    }
    final timeout = call.copyWith(
      status: MobileCallStatus.timeout,
      endedReason: MobileCallEndReason.timeout,
      endedAt: DateTime.now(),
    );
    setCurrentCall(timeout);
  }

  void updateHistory(MobileCallHistoryItem item) {
    final index = _history.indexWhere((entry) => entry.id == item.id);
    if (index >= 0) {
      _history[index] = item;
      notifyListeners();
      return;
    }
    _history.insert(0, item);
    notifyListeners();
  }

  @override
  void dispose() {
    _stateController.close();
    super.dispose();
  }
}
