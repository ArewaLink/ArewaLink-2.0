enum VoiceRoomType {
  voice,
  video,
}

enum VoiceRoomStatus {
  idle,
  joining,
  active,
  leaving,
  ended,
  failed,
  error,
}

enum VoiceRoomParticipantRole {
  participant,
  moderator,
  host,
}

enum VoiceRoomParticipantState {
  active,
  left,
  removed,
}

enum VoiceRoomEventType {
  roomCreated,
  roomJoined,
  participantJoined,
  participantLeft,
  participantUpdated,
  participantSpeakingChanged,
  participantMutedChanged,
  roleChanged,
  roomEnded,
  roomError,
  reconciliation,
}

enum VoiceRoomEventSource {
  local,
  server,
  resume,
}

class VoiceRoomParticipant {
  final String id;
  final String displayName;
  final String? avatarUrl;
  final VoiceRoomParticipantRole role;
  final VoiceRoomParticipantState state;
  final bool isMuted;
  final bool isSpeaking;
  final bool isActiveSpeaker;
  final DateTime joinedAt;
  final DateTime? leftAt;

  const VoiceRoomParticipant({
    required this.id,
    required this.displayName,
    this.avatarUrl,
    this.role = VoiceRoomParticipantRole.participant,
    this.state = VoiceRoomParticipantState.active,
    this.isMuted = false,
    this.isSpeaking = false,
    this.isActiveSpeaker = false,
    required this.joinedAt,
    this.leftAt,
  });

  bool get isHost => role == VoiceRoomParticipantRole.host;
  bool get isModerator => role == VoiceRoomParticipantRole.moderator;

  VoiceRoomParticipant copyWith({
    String? id,
    String? displayName,
    String? avatarUrl,
    VoiceRoomParticipantRole? role,
    VoiceRoomParticipantState? state,
    bool? isMuted,
    bool? isSpeaking,
    bool? isActiveSpeaker,
    DateTime? joinedAt,
    DateTime? leftAt,
  }) {
    return VoiceRoomParticipant(
      id: id ?? this.id,
      displayName: displayName ?? this.displayName,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      role: role ?? this.role,
      state: state ?? this.state,
      isMuted: isMuted ?? this.isMuted,
      isSpeaking: isSpeaking ?? this.isSpeaking,
      isActiveSpeaker: isActiveSpeaker ?? this.isActiveSpeaker,
      joinedAt: joinedAt ?? this.joinedAt,
      leftAt: leftAt ?? this.leftAt,
    );
  }
}

class VoiceRoomSession {
  final String id;
  final String conversationId;
  final String ownerId;
  final String? title;
  final VoiceRoomType type;
  final VoiceRoomStatus status;
  final DateTime createdAt;
  final DateTime? startedAt;
  final DateTime? endedAt;
  final List<VoiceRoomParticipant> participants;

  const VoiceRoomSession({
    required this.id,
    required this.conversationId,
    required this.ownerId,
    this.title,
    required this.type,
    this.status = VoiceRoomStatus.idle,
    required this.createdAt,
    this.startedAt,
    this.endedAt,
    this.participants = const [],
  });

  bool get isEnded => status == VoiceRoomStatus.ended;
  bool get isActive => status == VoiceRoomStatus.active;

  VoiceRoomSession copyWith({
    String? id,
    String? conversationId,
    String? ownerId,
    String? title,
    VoiceRoomType? type,
    VoiceRoomStatus? status,
    DateTime? createdAt,
    DateTime? startedAt,
    DateTime? endedAt,
    List<VoiceRoomParticipant>? participants,
  }) {
    return VoiceRoomSession(
      id: id ?? this.id,
      conversationId: conversationId ?? this.conversationId,
      ownerId: ownerId ?? this.ownerId,
      title: title ?? this.title,
      type: type ?? this.type,
      status: status ?? this.status,
      createdAt: createdAt ?? this.createdAt,
      startedAt: startedAt ?? this.startedAt,
      endedAt: endedAt ?? this.endedAt,
      participants: participants ?? this.participants,
    );
  }
}

class VoiceRoomEvent {
  final String roomId;
  final VoiceRoomEventType type;
  final DateTime eventTime;
  final String? participantId;
  final VoiceRoomSession? room;
  final VoiceRoomParticipant? participant;
  final String? errorMessage;
  final VoiceRoomEventSource source;

  VoiceRoomEvent({
    required this.roomId,
    required this.type,
    DateTime? eventTime,
    this.participantId,
    this.room,
    this.participant,
    this.errorMessage,
    this.source = VoiceRoomEventSource.server,
  }) : eventTime = eventTime ?? DateTime.now();
}
