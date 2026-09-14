import 'package:flutter/material.dart';

import '../core/models/voice_room_models.dart';
import '../core/services/voice_room_service.dart';

class VoiceRoomScreen extends StatelessWidget {
  const VoiceRoomScreen({
    super.key,
    required this.controller,
    required this.title,
  });

  final VoiceRoomController controller;
  final String title;

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        final room = controller.currentRoom;
        final participants = controller.participants.values.toList()
          ..sort((a, b) {
            final roleWeight = <VoiceRoomParticipantRole, int>{
              VoiceRoomParticipantRole.host: 0,
              VoiceRoomParticipantRole.moderator: 1,
              VoiceRoomParticipantRole.participant: 2,
            };
            final aWeight = roleWeight[a.role] ?? 99;
            final bWeight = roleWeight[b.role] ?? 99;
            if (aWeight != bWeight) {
              return aWeight.compareTo(bWeight);
            }
            return a.displayName.compareTo(b.displayName);
          });

        final activeText = room?.status == VoiceRoomStatus.active ? 'Voice room active' : room?.status == VoiceRoomStatus.ended ? 'Room ended' : room?.status == VoiceRoomStatus.error || room?.status == VoiceRoomStatus.failed ? 'Room error' : 'Joining room';

        return Scaffold(
          appBar: AppBar(
            title: Text(title),
            actions: [
              if (room != null && room.status != VoiceRoomStatus.ended)
                TextButton(
                  onPressed: () => controller.leaveRoom(),
                  child: const Text('Leave room'),
                ),
            ],
          ),
          body: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    activeText,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('${participants.length} participants'),
                      if (room != null)
                        Text(room.status.name),
                    ],
                  ),
                  const SizedBox(height: 20),
                  if (room != null && room.status == VoiceRoomStatus.ended)
                    const SizedBox.shrink()
                  else if (participants.isEmpty)
                    const Center(child: Text('No participants yet'))
                  else
                    Expanded(
                      child: ListView.builder(
                        itemCount: participants.length,
                        itemBuilder: (context, index) {
                          final participant = participants[index];
                          final activeSpeaker = participant.id == controller.currentSpeakerId;
                          final label = participant.role == VoiceRoomParticipantRole.host
                              ? 'Host'
                              : participant.role == VoiceRoomParticipantRole.moderator
                                  ? 'Moderator'
                                  : 'Participant';

                          return Card(
                            margin: const EdgeInsets.only(bottom: 12),
                            child: ListTile(
                              leading: CircleAvatar(
                                child: Text(participant.displayName.isNotEmpty ? participant.displayName.substring(0, 1).toUpperCase() : 'U'),
                              ),
                              title: Row(
                                children: [
                                  Expanded(child: Text(participant.displayName)),
                                  if (activeSpeaker) const Icon(Icons.volume_up, size: 16),
                                ],
                              ),
                              subtitle: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(label),
                                  if (participant.isMuted) const Text('Muted'),
                                  if (participant.isSpeaking) const Text('Speaking'),
                                ],
                              ),
                              trailing: participant.role == VoiceRoomParticipantRole.host
                                  ? const Icon(Icons.shield_outlined)
                                  : participant.role == VoiceRoomParticipantRole.moderator
                                      ? const Icon(Icons.admin_panel_settings_outlined)
                                      : null,
                            ),
                          );
                        },
                      ),
                    ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () => controller.toggleMute(muted: !controller.isMuted),
                          icon: Icon(controller.isMuted ? Icons.mic_off : Icons.mic),
                          label: Text(controller.isMuted ? 'Muted' : 'Mute'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: () => controller.toggleSpeaking(speaking: !(controller.participants[controller.currentUserId]?.isSpeaking ?? false)),
                          icon: const Icon(Icons.speaker),
                          label: const Text('Speaker'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
