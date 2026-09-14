import 'dart:async';

import 'package:flutter/foundation.dart';

import '../models/call_models.dart';

class MobileCallController extends ChangeNotifier {
  MobileCallSession? _currentCall;
  MobileCallStatus _callState = MobileCallStatus.idle;
  final List<MobileCallHistoryItem> _history = <MobileCallHistoryItem>[];
  final StreamController<MobileCallSession> _stateController = StreamController<MobileCallSession>.broadcast();
  final Map<String, DateTime> _lastEventTimes = <String, DateTime>{};

  MobileCallSession? get currentCall => _currentCall;
  MobileCallStatus get callState => _callState;
  bool get isMuted => _currentCall?.isMuted ?? false;
  bool get isVideoEnabled => _currentCall?.isVideoEnabled ?? true;
  bool get isSpeakerEnabled => _currentCall?.isSpeakerEnabled ?? true;
  String get currentCallSummary => _currentCall == null ? '' : '${_currentCall!.callerName ?? 'Call'} ${_currentCall!.status.name}';
  List<MobileCallHistoryItem> get history => List<MobileCallHistoryItem>.unmodifiable(_history);
  Stream<MobileCallSession> get stateStream => _stateController.stream;

  bool _isTerminalStatus(MobileCallStatus status) => switch (status) {
        MobileCallStatus.ended || MobileCallStatus.declined || MobileCallStatus.missed || MobileCallStatus.busy || MobileCallStatus.cancelled || MobileCallStatus.failed || MobileCallStatus.timeout => true,
        _ => false,
      };

  bool _isValidTransition(MobileCallStatus current, MobileCallStatus next) {
    const validTransitions = <MobileCallStatus, Set<MobileCallStatus>>{
      MobileCallStatus.idle: {MobileCallStatus.initiating},
      MobileCallStatus.initiating: {
        MobileCallStatus.ringing,
        MobileCallStatus.accepted,
        MobileCallStatus.declined,
        MobileCallStatus.cancelled,
        MobileCallStatus.busy,
        MobileCallStatus.timeout,
        MobileCallStatus.failed,
        MobileCallStatus.ended,
      },
      MobileCallStatus.ringing: {
        MobileCallStatus.accepted,
        MobileCallStatus.declined,
        MobileCallStatus.cancelled,
        MobileCallStatus.busy,
        MobileCallStatus.timeout,
        MobileCallStatus.failed,
        MobileCallStatus.ended,
      },
      MobileCallStatus.accepted: {
        MobileCallStatus.connecting,
        MobileCallStatus.connected,
        MobileCallStatus.failed,
        MobileCallStatus.ended,
      },
      MobileCallStatus.connecting: {
        MobileCallStatus.connected,
        MobileCallStatus.failed,
        MobileCallStatus.ended,
      },
      MobileCallStatus.connected: {
        MobileCallStatus.ended,
        MobileCallStatus.failed,
      },
    };

    return validTransitions[current]?.contains(next) ?? false;
  }

  MobileCallEndReason _defaultTerminalReason(MobileCallStatus status) {
    switch (status) {
      case MobileCallStatus.declined:
        return MobileCallEndReason.declined;
      case MobileCallStatus.missed:
        return MobileCallEndReason.missed;
      case MobileCallStatus.busy:
        return MobileCallEndReason.busy;
      case MobileCallStatus.cancelled:
        return MobileCallEndReason.cancelled;
      case MobileCallStatus.timeout:
        return MobileCallEndReason.timeout;
      case MobileCallStatus.failed:
        return MobileCallEndReason.failed;
      case MobileCallStatus.ended:
        return MobileCallEndReason.normal;
      default:
        return MobileCallEndReason.normal;
    }
  }

  void setCurrentCall(MobileCallSession? call) {
    _currentCall = call;
    _callState = call?.status ?? MobileCallStatus.idle;
    if (call != null) {
      _stateController.add(call);
    }
    notifyListeners();
  }

  void applyEvent(MobileCallEvent event) {
    if (event.callId.isEmpty) {
      return;
    }

    final current = _currentCall;

    if (current != null && current.id != event.callId) {
      return;
    }

    final lastSeen = _lastEventTimes[event.callId];
    if (lastSeen != null && event.eventTime.isBefore(lastSeen)) {
      return;
    }

    if (current != null) {
      if (_isTerminalStatus(current.status)) {
        _lastEventTimes[event.callId] = event.eventTime;
        return;
      }

      if (current.status == event.status) {
        if (event.endedReason == null || event.endedReason == current.endedReason) {
          _lastEventTimes[event.callId] = event.eventTime;
          return;
        }
      }

      if (!_isValidTransition(current.status, event.status)) {
        return;
      }
    } else if (!{
      MobileCallStatus.initiating,
      MobileCallStatus.ringing,
      MobileCallStatus.accepted,
      MobileCallStatus.connecting,
      MobileCallStatus.connected,
    }.contains(event.status)) {
      return;
    }

    final baseCall = current ?? MobileCallSession(
      id: event.callId,
      conversationId: 'conversation_${event.callId}',
      callerId: 'unknown_caller',
      recipientId: 'unknown_recipient',
      callerName: 'Unknown contact',
      type: MobileCallType.audio,
      status: event.status,
      direction: event.direction,
      createdAt: event.eventTime,
    );

    final nextStatus = event.status;
    final baseEndedReason = _isTerminalStatus(nextStatus)
        ? (event.endedReason ?? _defaultTerminalReason(nextStatus))
        : current?.endedReason;

    final updated = baseCall.copyWith(
      id: event.callId,
      status: nextStatus,
      direction: event.direction,
      endedReason: baseEndedReason,
      answeredAt: nextStatus == MobileCallStatus.connected
          ? (current?.answeredAt ?? event.eventTime)
          : current?.answeredAt,
      endedAt: _isTerminalStatus(nextStatus)
          ? (current?.endedAt ?? event.eventTime)
          : current?.endedAt,
      failureReason: event.failureReason ?? current?.failureReason,
      isMuted: event.isMuted ?? current?.isMuted ?? baseCall.isMuted,
      isVideoEnabled: event.isVideoEnabled ?? current?.isVideoEnabled ?? baseCall.isVideoEnabled,
      isSpeakerEnabled: event.isSpeakerEnabled ?? current?.isSpeakerEnabled ?? baseCall.isSpeakerEnabled,
    );

    _lastEventTimes[event.callId] = event.eventTime;
    setCurrentCall(updated);
  }

  void reconcileWithServerState(MobileCallSession? authoritativeCall) {
    final current = _currentCall;

    if (authoritativeCall == null) {
      if (current != null && _isTerminalStatus(current.status)) {
        setCurrentCall(null);
      }
      return;
    }

    if (current == null) {
      setCurrentCall(authoritativeCall);
      return;
    }

    if (current.id != authoritativeCall.id) {
      setCurrentCall(authoritativeCall);
      return;
    }

    final shouldAdoptServerState = switch (current.status) {
      MobileCallStatus.idle => authoritativeCall.status != MobileCallStatus.idle,
      MobileCallStatus.initiating => authoritativeCall.status == MobileCallStatus.ringing || authoritativeCall.status == MobileCallStatus.connected || _isTerminalStatus(authoritativeCall.status),
      MobileCallStatus.ringing => authoritativeCall.status == MobileCallStatus.connected || _isTerminalStatus(authoritativeCall.status),
      MobileCallStatus.accepted => authoritativeCall.status == MobileCallStatus.connecting || authoritativeCall.status == MobileCallStatus.connected || _isTerminalStatus(authoritativeCall.status),
      MobileCallStatus.connecting => authoritativeCall.status == MobileCallStatus.connected || _isTerminalStatus(authoritativeCall.status),
      MobileCallStatus.connected => _isTerminalStatus(authoritativeCall.status),
      _ => false,
    };

    if (shouldAdoptServerState) {
      setCurrentCall(authoritativeCall);
    }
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
