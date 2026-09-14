import 'dart:collection';

import 'package:flutter/foundation.dart';

import '../models/voice_room_models.dart';

class VoiceRoomController extends ChangeNotifier {
  VoiceRoomController({required this.currentUserId});

  final String currentUserId;

  VoiceRoomSession? _currentRoom;
  final Map<String, VoiceRoomParticipant> _participants = <String, VoiceRoomParticipant>{};
  final Map<String, DateTime> _lastRoomEventTimes = <String, DateTime>{};
  final Map<String, DateTime> _lastParticipantEventTimes = <String, DateTime>{};
  String? _currentSpeakerId;
  DateTime? _lastRoomEndedAt;

  VoiceRoomSession? get currentRoom => _currentRoom;
  Map<String, VoiceRoomParticipant> get participants => Map<String, VoiceRoomParticipant>.unmodifiable(_participants);
  String? get currentSpeakerId => _currentSpeakerId;
  bool get isMuted => _participants[currentUserId]?.isMuted ?? false;

  void initializeRoom({required String roomId, required String currentUserId, String? conversationId, String? title}) {
    _currentRoom = VoiceRoomSession(
      id: roomId,
      conversationId: conversationId ?? 'conversation_$roomId',
      ownerId: currentUserId,
      title: title ?? 'Room',
      type: VoiceRoomType.voice,
      status: VoiceRoomStatus.idle,
      createdAt: DateTime.now(),
      participants: const [],
    );
    _participants.clear();
    _currentSpeakerId = null;
    _lastRoomEventTimes.clear();
    _lastParticipantEventTimes.clear();
    _lastRoomEndedAt = null;
    notifyListeners();
  }

  void _mergeParticipant(VoiceRoomParticipant participant) {
    final current = _participants[participant.id];
    if (current == null) {
      _participants[participant.id] = participant;
      if (participant.isSpeaking || participant.isActiveSpeaker) {
        _currentSpeakerId = participant.id;
      }
      return;
    }

    final updated = current.copyWith(
      displayName: participant.displayName,
      avatarUrl: participant.avatarUrl ?? current.avatarUrl,
      role: participant.role,
      state: participant.state,
      isMuted: participant.isMuted,
      isSpeaking: participant.isSpeaking,
      isActiveSpeaker: participant.isActiveSpeaker,
      joinedAt: participant.joinedAt,
      leftAt: participant.leftAt ?? current.leftAt,
    );

    _participants[participant.id] = updated;
    if (updated.isSpeaking || updated.isActiveSpeaker) {
      _currentSpeakerId = updated.id;
    }
  }

  bool _isRelatedRoom(String roomId) => _currentRoom == null || roomId == _currentRoom!.id;

  bool _isParticipantUpdateStale(String participantId, DateTime eventTime) {
    final lastSeen = _lastParticipantEventTimes[participantId];
    return lastSeen != null && eventTime.isBefore(lastSeen);
  }

  void applyEvent(VoiceRoomEvent event) {
    if (event.roomId.isEmpty || !_isRelatedRoom(event.roomId)) {
      return;
    }

    if (_currentRoom != null && _currentRoom!.status == VoiceRoomStatus.ended) {
      if (event.type == VoiceRoomEventType.roomEnded) {
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        _lastRoomEndedAt = event.eventTime;
        notifyListeners();
        return;
      }
      if (event.eventTime.isBefore(_lastRoomEndedAt ?? event.eventTime)) {
        return;
      }
    }

    final lastRoomEventTime = _lastRoomEventTimes[event.roomId];
    if (lastRoomEventTime != null && event.eventTime.isBefore(lastRoomEventTime)) {
      return;
    }

    switch (event.type) {
      case VoiceRoomEventType.roomCreated:
      case VoiceRoomEventType.roomJoined:
        final room = event.room ?? _currentRoom ?? VoiceRoomSession(
          id: event.roomId,
          conversationId: 'conversation_${event.roomId}',
          ownerId: currentUserId,
          title: 'Room',
          type: VoiceRoomType.voice,
          status: VoiceRoomStatus.active,
          createdAt: DateTime.now(),
        );
        if (_currentRoom != null && _currentRoom!.status == VoiceRoomStatus.ended) {
          return;
        }
        _currentRoom = room.copyWith(
          status: room.status == VoiceRoomStatus.ended ? VoiceRoomStatus.ended : VoiceRoomStatus.active,
          participants: room.participants,
        );
        for (final participant in room.participants) {
          _mergeParticipant(participant);
        }
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.participantJoined:
        if (_currentRoom == null) {
          return;
        }
        if (event.participantId == null || event.participant == null) {
          return;
        }
        if (_isParticipantUpdateStale(event.participantId!, event.eventTime)) {
          return;
        }
        _mergeParticipant(event.participant!);
        _lastParticipantEventTimes[event.participantId!] = event.eventTime;
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.participantUpdated:
        if (_currentRoom == null || event.participantId == null || event.participant == null) {
          return;
        }
        if (_isParticipantUpdateStale(event.participantId!, event.eventTime)) {
          return;
        }
        final existing = _participants[event.participantId!];
        if (existing == null) {
          return;
        }
        final updated = existing.copyWith(
          displayName: event.participant!.displayName,
          avatarUrl: event.participant!.avatarUrl ?? existing.avatarUrl,
          role: event.participant!.role,
          state: event.participant!.state,
          isMuted: event.participant!.isMuted,
          isSpeaking: event.participant!.isSpeaking,
          isActiveSpeaker: event.participant!.isActiveSpeaker,
          joinedAt: event.participant!.joinedAt,
          leftAt: event.participant!.leftAt ?? existing.leftAt,
        );
        _participants[event.participantId!] = updated;
        if (updated.isSpeaking || updated.isActiveSpeaker) {
          _currentSpeakerId = updated.id;
        }
        _lastParticipantEventTimes[event.participantId!] = event.eventTime;
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.participantLeft:
        if (_currentRoom == null || event.participantId == null) {
          return;
        }
        if (_isParticipantUpdateStale(event.participantId!, event.eventTime)) {
          return;
        }
        final existing = _participants[event.participantId!];
        final next = event.participant ?? existing;
        if (next == null) {
          return;
        }
        _participants[event.participantId!] = next.copyWith(
          state: next.state,
          isSpeaking: false,
          isActiveSpeaker: false,
          leftAt: next.leftAt ?? DateTime.now(),
        );
        if (_currentSpeakerId == event.participantId) {
          _currentSpeakerId = null;
        }
        _lastParticipantEventTimes[event.participantId!] = event.eventTime;
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.participantSpeakingChanged:
      case VoiceRoomEventType.participantMutedChanged:
        if (_currentRoom == null || event.participantId == null || event.participant == null) {
          return;
        }
        if (_isParticipantUpdateStale(event.participantId!, event.eventTime)) {
          return;
        }
        final current = _participants[event.participantId!];
        if (current == null) {
          return;
        }
        final changed = current.copyWith(
          isMuted: event.participant!.isMuted,
          isSpeaking: event.participant!.isSpeaking,
          isActiveSpeaker: event.participant!.isActiveSpeaker,
          state: event.participant!.state,
        );
        _participants[event.participantId!] = changed;
        if (changed.isSpeaking || changed.isActiveSpeaker) {
          _currentSpeakerId = changed.id;
        }
        _lastParticipantEventTimes[event.participantId!] = event.eventTime;
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.roleChanged:
        if (_currentRoom == null || event.participantId == null || event.participant == null) {
          return;
        }
        if (_isParticipantUpdateStale(event.participantId!, event.eventTime)) {
          return;
        }
        final updatedRole = _participants[event.participantId!]?.copyWith(role: event.participant!.role) ?? event.participant!;
        _participants[event.participantId!] = updatedRole;
        _lastParticipantEventTimes[event.participantId!] = event.eventTime;
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.roomEnded:
        if (_currentRoom == null) {
          return;
        }
        if (_currentRoom!.status == VoiceRoomStatus.ended) {
          _lastRoomEventTimes[event.roomId] = event.eventTime;
          _lastRoomEndedAt = event.eventTime;
          notifyListeners();
          return;
        }
        _currentRoom = _currentRoom!.copyWith(
          status: VoiceRoomStatus.ended,
          endedAt: event.eventTime,
          participants: _participants.values.toList(),
        );
        for (final entry in _participants.entries) {
          _participants[entry.key] = entry.value.copyWith(
            state: VoiceRoomParticipantState.left,
            isSpeaking: false,
            isActiveSpeaker: false,
          );
        }
        _currentSpeakerId = null;
        _lastRoomEndedAt = event.eventTime;
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.roomError:
        _currentRoom = (_currentRoom ?? VoiceRoomSession(
          id: event.roomId,
          conversationId: 'conversation_${event.roomId}',
          ownerId: currentUserId,
          title: 'Room',
          type: VoiceRoomType.voice,
          status: VoiceRoomStatus.error,
          createdAt: DateTime.now(),
        )).copyWith(status: VoiceRoomStatus.error);
        _lastRoomEventTimes[event.roomId] = event.eventTime;
        notifyListeners();
        return;
      case VoiceRoomEventType.reconciliation:
        if (event.room == null) {
          return;
        }
        reconcileWithServerState(event.room!);
        return;
    }
  }

  void reconcileWithServerState(VoiceRoomSession authoritativeRoom) {
    if (authoritativeRoom.id.isEmpty) {
      return;
    }

    if (_currentRoom != null && _currentRoom!.id != authoritativeRoom.id) {
      _currentRoom = authoritativeRoom;
      _participants.clear();
      for (final participant in authoritativeRoom.participants) {
        _participants[participant.id] = participant;
      }
      _currentSpeakerId = authoritativeRoom.participants.where((participant) => participant.isSpeaking || participant.isActiveSpeaker).firstOrNull?.id;
      notifyListeners();
      return;
    }

    if (_currentRoom == null) {
      _currentRoom = authoritativeRoom;
      _participants.clear();
      for (final participant in authoritativeRoom.participants) {
        _participants[participant.id] = participant;
      }
      _currentSpeakerId = authoritativeRoom.participants.where((participant) => participant.isSpeaking || participant.isActiveSpeaker).firstOrNull?.id;
      notifyListeners();
      return;
    }

    if (_currentRoom!.status == VoiceRoomStatus.ended && authoritativeRoom.status != VoiceRoomStatus.ended) {
      return;
    }

    _currentRoom = authoritativeRoom.copyWith(
      status: authoritativeRoom.status,
      participants: authoritativeRoom.participants,
    );

    _participants.clear();
    for (final participant in authoritativeRoom.participants) {
      _participants[participant.id] = participant;
    }
    _currentSpeakerId = authoritativeRoom.participants.where((participant) => participant.isSpeaking || participant.isActiveSpeaker).firstOrNull?.id;
    _lastRoomEventTimes[authoritativeRoom.id] = DateTime.now();
    notifyListeners();
  }

  void leaveRoom() {
    if (_currentRoom == null) {
      return;
    }
    _currentRoom = _currentRoom!.copyWith(status: VoiceRoomStatus.leaving);
    notifyListeners();
  }

  void toggleMute({required bool muted}) {
    final participant = _participants[currentUserId];
    if (participant == null) {
      return;
    }
    _participants[currentUserId] = participant.copyWith(isMuted: muted);
    notifyListeners();
  }

  void toggleSpeaking({required bool speaking}) {
    final participant = _participants[currentUserId];
    if (participant == null) {
      return;
    }
    _participants[currentUserId] = participant.copyWith(isSpeaking: speaking, isActiveSpeaker: speaking);
    if (speaking) {
      _currentSpeakerId = currentUserId;
    }
    notifyListeners();
  }
}
