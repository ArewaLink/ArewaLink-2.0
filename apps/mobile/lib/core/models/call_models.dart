enum MobileCallType {
  audio,
  video,
}

enum MobileCallStatus {
  idle,
  initiating,
  ringing,
  accepted,
  connecting,
  connected,
  ended,
  declined,
  missed,
  busy,
  cancelled,
  failed,
  timeout,
}

enum MobileCallEndReason {
  normal,
  declined,
  missed,
  busy,
  cancelled,
  failed,
  timeout,
  networkError,
}

enum MobileCallDirection {
  incoming,
  outgoing,
}

enum MobileCallEventSource {
  local,
  server,
  resume,
}

enum MobileCallEventType {
  initiating,
  ringing,
  accepted,
  connecting,
  connected,
  ended,
  declined,
  missed,
  busy,
  cancelled,
  failed,
  timeout,
}

class MobileCallEvent {
  final String callId;
  final MobileCallStatus status;
  final MobileCallDirection direction;
  final MobileCallEndReason? endedReason;
  final DateTime eventTime;
  final String? failureReason;
  final MobileCallEventSource source;
  final bool? isMuted;
  final bool? isVideoEnabled;
  final bool? isSpeakerEnabled;

  MobileCallEvent({
    required this.callId,
    required this.status,
    this.direction = MobileCallDirection.outgoing,
    this.endedReason,
    DateTime? eventTime,
    this.failureReason,
    this.source = MobileCallEventSource.local,
    this.isMuted,
    this.isVideoEnabled,
    this.isSpeakerEnabled,
  }) : eventTime = eventTime ?? DateTime.now();

  bool get isTerminal => _terminalStatuses.contains(status);

  static const Set<MobileCallStatus> _terminalStatuses = {
    MobileCallStatus.ended,
    MobileCallStatus.declined,
    MobileCallStatus.missed,
    MobileCallStatus.busy,
    MobileCallStatus.cancelled,
    MobileCallStatus.failed,
    MobileCallStatus.timeout,
  };
}

class MobileCallSession {
  static const Object _sentinel = Object();

  final String id;
  final String conversationId;
  final String callerId;
  final String recipientId;
  final String? callerName;
  final String? callerHandle;
  final String? recipientName;
  final String? recipientHandle;
  final MobileCallType type;
  final MobileCallStatus status;
  final MobileCallDirection direction;
  final MobileCallEndReason? endedReason;
  final DateTime createdAt;
  final DateTime? answeredAt;
  final DateTime? endedAt;
  final int durationSeconds;
  final String? failureReason;
  final bool isMuted;
  final bool isVideoEnabled;
  final bool isSpeakerEnabled;

  const MobileCallSession({
    required this.id,
    required this.conversationId,
    required this.callerId,
    required this.recipientId,
    this.callerName,
    this.callerHandle,
    this.recipientName,
    this.recipientHandle,
    required this.type,
    required this.status,
    this.direction = MobileCallDirection.outgoing,
    this.endedReason,
    required this.createdAt,
    this.answeredAt,
    this.endedAt,
    this.durationSeconds = 0,
    this.failureReason,
    this.isMuted = false,
    this.isVideoEnabled = true,
    this.isSpeakerEnabled = true,
  });

  MobileCallSession copyWith({
    Object? id = _sentinel,
    Object? conversationId = _sentinel,
    Object? callerId = _sentinel,
    Object? recipientId = _sentinel,
    Object? callerName = _sentinel,
    Object? callerHandle = _sentinel,
    Object? recipientName = _sentinel,
    Object? recipientHandle = _sentinel,
    Object? type = _sentinel,
    Object? status = _sentinel,
    Object? direction = _sentinel,
    Object? endedReason = _sentinel,
    Object? createdAt = _sentinel,
    Object? answeredAt = _sentinel,
    Object? endedAt = _sentinel,
    Object? durationSeconds = _sentinel,
    Object? failureReason = _sentinel,
    bool? isMuted,
    bool? isVideoEnabled,
    bool? isSpeakerEnabled,
  }) {
    return MobileCallSession(
      id: id == _sentinel ? this.id : id as String,
      conversationId: conversationId == _sentinel ? this.conversationId : conversationId as String,
      callerId: callerId == _sentinel ? this.callerId : callerId as String,
      recipientId: recipientId == _sentinel ? this.recipientId : recipientId as String,
      callerName: callerName == _sentinel ? this.callerName : callerName as String?,
      callerHandle: callerHandle == _sentinel ? this.callerHandle : callerHandle as String?,
      recipientName: recipientName == _sentinel ? this.recipientName : recipientName as String?,
      recipientHandle: recipientHandle == _sentinel ? this.recipientHandle : recipientHandle as String?,
      type: type == _sentinel ? this.type : type as MobileCallType,
      status: status == _sentinel ? this.status : status as MobileCallStatus,
      direction: direction == _sentinel ? this.direction : direction as MobileCallDirection,
      endedReason: endedReason == _sentinel ? this.endedReason : endedReason as MobileCallEndReason?,
      createdAt: createdAt == _sentinel ? this.createdAt : createdAt as DateTime,
      answeredAt: answeredAt == _sentinel ? this.answeredAt : answeredAt as DateTime?,
      endedAt: endedAt == _sentinel ? this.endedAt : endedAt as DateTime?,
      durationSeconds: durationSeconds == _sentinel ? this.durationSeconds : durationSeconds as int,
      failureReason: failureReason == _sentinel ? this.failureReason : failureReason as String?,
      isMuted: isMuted ?? this.isMuted,
      isVideoEnabled: isVideoEnabled ?? this.isVideoEnabled,
      isSpeakerEnabled: isSpeakerEnabled ?? this.isSpeakerEnabled,
    );
  }
}

class MobileCallHistoryItem {
  final String id;
  final String peerId;
  final String peerName;
  final String peerHandle;
  final MobileCallType type;
  final MobileCallStatus status;
  final MobileCallDirection direction;
  final DateTime createdAt;
  final int durationSeconds;

  const MobileCallHistoryItem({
    required this.id,
    required this.peerId,
    required this.peerName,
    required this.peerHandle,
    required this.type,
    required this.status,
    required this.direction,
    required this.createdAt,
    this.durationSeconds = 0,
  });
}
