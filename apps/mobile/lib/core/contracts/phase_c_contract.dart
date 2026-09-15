import '../models/call_models.dart';
import '../models/voice_room_models.dart';

class PhaseCSessionIdentity {
  final String conversationId;
  final String userId;
  final String? callId;
  final String? roomId;

  const PhaseCSessionIdentity({
    required this.conversationId,
    required this.userId,
    this.callId,
    this.roomId,
  });

  bool get hasCall => callId != null && callId!.isNotEmpty;
  bool get hasRoom => roomId != null && roomId!.isNotEmpty;
}

class PhaseCLifecycleContext {
  final bool isTerminal;
  final bool isReconciled;
  final DateTime observedAt;
  final DateTime? lastEventTime;
  final String? source;

  const PhaseCLifecycleContext({
    required this.isTerminal,
    required this.isReconciled,
    required this.observedAt,
    this.lastEventTime,
    this.source,
  });

  bool get hasEventTime => lastEventTime != null;
}

class PhaseCParticipantContext {
  final String participantId;
  final String displayName;
  final VoiceRoomParticipantRole role;
  final VoiceRoomParticipantState state;
  final bool isMuted;
  final bool isSpeaking;
  final bool isActiveSpeaker;
  final DateTime joinedAt;
  final DateTime? leftAt;

  const PhaseCParticipantContext({
    required this.participantId,
    required this.displayName,
    required this.role,
    required this.state,
    required this.isMuted,
    required this.isSpeaking,
    required this.isActiveSpeaker,
    required this.joinedAt,
    this.leftAt,
  });

  factory PhaseCParticipantContext.fromVoiceRoomParticipant(VoiceRoomParticipant participant) {
    return PhaseCParticipantContext(
      participantId: participant.id,
      displayName: participant.displayName,
      role: participant.role,
      state: participant.state,
      isMuted: participant.isMuted,
      isSpeaking: participant.isSpeaking,
      isActiveSpeaker: participant.isActiveSpeaker,
      joinedAt: participant.joinedAt,
      leftAt: participant.leftAt,
    );
  }

  bool get isAvailable => state != VoiceRoomParticipantState.removed;
}

class PhaseCCallSnapshot {
  final MobileCallSession session;
  final PhaseCSessionIdentity identity;
  final PhaseCLifecycleContext lifecycle;
  final DateTime capturedAt;

  const PhaseCCallSnapshot({
    required this.session,
    required this.identity,
    required this.lifecycle,
    required this.capturedAt,
  });

  factory PhaseCCallSnapshot.fromCall(
    MobileCallSession session, {
    required String userId,
    bool isReconciled = false,
    DateTime? observedAt,
    DateTime? lastEventTime,
    String? source,
  }) {
    final snapshotTime = observedAt ?? DateTime.now();
    final terminal = switch (session.status) {
      MobileCallStatus.ended || MobileCallStatus.declined || MobileCallStatus.missed || MobileCallStatus.busy || MobileCallStatus.cancelled || MobileCallStatus.failed || MobileCallStatus.timeout => true,
      _ => false,
    };

    return PhaseCCallSnapshot(
      session: session,
      identity: PhaseCSessionIdentity(
        conversationId: session.conversationId,
        userId: userId,
        callId: session.id,
      ),
      lifecycle: PhaseCLifecycleContext(
        isTerminal: terminal,
        isReconciled: isReconciled,
        observedAt: snapshotTime,
        lastEventTime: lastEventTime,
        source: source ?? 'orchestration',
      ),
      capturedAt: snapshotTime,
    );
  }
}

class PhaseCVoiceRoomSnapshot {
  final VoiceRoomSession room;
  final PhaseCSessionIdentity identity;
  final List<PhaseCParticipantContext> participants;
  final PhaseCLifecycleContext lifecycle;
  final DateTime capturedAt;

  const PhaseCVoiceRoomSnapshot({
    required this.room,
    required this.identity,
    required this.participants,
    required this.lifecycle,
    required this.capturedAt,
  });

  factory PhaseCVoiceRoomSnapshot.fromRoom(
    VoiceRoomSession room, {
    required String userId,
    bool isReconciled = false,
    DateTime? observedAt,
    DateTime? lastEventTime,
    String? source,
  }) {
    final snapshotTime = observedAt ?? DateTime.now();
    final terminal = room.status == VoiceRoomStatus.ended;

    return PhaseCVoiceRoomSnapshot(
      room: room,
      identity: PhaseCSessionIdentity(
        conversationId: room.conversationId,
        userId: userId,
        roomId: room.id,
      ),
      participants: room.participants.map(PhaseCParticipantContext.fromVoiceRoomParticipant).toList(),
      lifecycle: PhaseCLifecycleContext(
        isTerminal: terminal,
        isReconciled: isReconciled,
        observedAt: snapshotTime,
        lastEventTime: lastEventTime,
        source: source ?? 'orchestration',
      ),
      capturedAt: snapshotTime,
    );
  }
}

abstract final class PhaseCBoundary {
  const PhaseCBoundary._();

  static PhaseCCallSnapshot callSnapshot(
    MobileCallSession session, {
    required String userId,
    bool isReconciled = false,
    DateTime? observedAt,
    DateTime? lastEventTime,
    String? source,
  }) {
    return PhaseCCallSnapshot.fromCall(
      session,
      userId: userId,
      isReconciled: isReconciled,
      observedAt: observedAt,
      lastEventTime: lastEventTime,
      source: source,
    );
  }

  static PhaseCVoiceRoomSnapshot roomSnapshot(
    VoiceRoomSession room, {
    required String userId,
    bool isReconciled = false,
    DateTime? observedAt,
    DateTime? lastEventTime,
    String? source,
  }) {
    return PhaseCVoiceRoomSnapshot.fromRoom(
      room,
      userId: userId,
      isReconciled: isReconciled,
      observedAt: observedAt,
      lastEventTime: lastEventTime,
      source: source,
    );
  }
}
