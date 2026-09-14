import 'package:flutter/material.dart';

import '../core/models/call_models.dart';
import '../core/services/call_service.dart';
import '../design_system/tokens.dart';

class CallsScreen extends StatelessWidget {
  final MobileCallController controller;

  const CallsScreen({super.key, required this.controller});

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        final call = controller.currentCall;
        final isDark = Theme.of(context).brightness == Brightness.dark;

        if (call == null) {
          return Scaffold(
            appBar: AppBar(title: const Text('Calls')),
            body: Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.call_outlined, size: 48, color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted),
                  const SizedBox(height: ArewaSpacing.md),
                  const Text('No active call'),
                  const SizedBox(height: ArewaSpacing.sm),
                  Text(
                    'Incoming and outgoing calls will appear here.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                    ),
                  ),
                ],
              ),
            ),
          );
        }

        final title = _stateTitle(call.status);
        final subtitle = _stateSubtitle(call);
        final callerName = call.callerName ?? 'Unknown contact';
        final isMuted = call.isMuted;
        final isVideoEnabled = call.isVideoEnabled;
        final isSpeakerEnabled = call.isSpeakerEnabled;

        return Scaffold(
          appBar: AppBar(title: const Text('Calls')),
          body: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(ArewaSpacing.md),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  CircleAvatar(
                    radius: 52,
                    backgroundColor: ArewaColors.primary600,
                    child: Text(
                      callerName.substring(0, callerName.length > 1 ? 2 : 1).toUpperCase(),
                      style: const TextStyle(fontSize: 30, color: Colors.white, fontWeight: FontWeight.bold),
                    ),
                  ),
                  const SizedBox(height: ArewaSpacing.lg),
                  Text(
                    title,
                    style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: ArewaSpacing.sm),
                  Text(
                    callerName,
                    style: TextStyle(
                      fontSize: 18,
                      color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                    ),
                  ),
                  const SizedBox(height: ArewaSpacing.xs),
                  Text(
                    subtitle,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                    ),
                  ),
                  const SizedBox(height: ArewaSpacing.xl),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      if (_allowsAccept(call.status))
                        _ActionButton(
                          icon: Icons.call,
                          label: 'Accept',
                          color: ArewaColors.success,
                          onPressed: () => controller.acceptCall(call.id),
                        ),
                      if (_allowsDecline(call.status))
                        _ActionButton(
                          icon: Icons.call_end,
                          label: 'Decline',
                          color: ArewaColors.error,
                          onPressed: () => controller.declineCall(call.id),
                        ),
                      if (_allowsCancel(call.status))
                        _ActionButton(
                          icon: Icons.close,
                          label: 'Cancel',
                          color: ArewaColors.accent500,
                          onPressed: () => controller.cancelCall(call.id),
                        ),
                      if (_allowsEnd(call.status))
                        _ActionButton(
                          icon: Icons.phone_disabled,
                          label: 'End',
                          color: ArewaColors.error,
                          onPressed: () => controller.endCall(call.id),
                        ),
                    ],
                  ),
                  const SizedBox(height: ArewaSpacing.lg),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      _CompactStateChip(
                        label: isMuted ? 'Mute: On' : 'Mute: Off',
                        icon: isMuted ? Icons.mic_off : Icons.mic,
                        active: isMuted,
                        onPressed: () => controller.updateMuteState(isMuted: !call.isMuted),
                      ),
                      const SizedBox(width: ArewaSpacing.sm),
                      if (call.type == MobileCallType.video)
                        _CompactStateChip(
                          label: isVideoEnabled ? 'Video: On' : 'Video: Off',
                          icon: isVideoEnabled ? Icons.videocam : Icons.videocam_off,
                          active: isVideoEnabled,
                          onPressed: () => controller.updateVideoState(isVideoOff: call.isVideoEnabled),
                        )
                      else
                        const SizedBox(width: 0),
                      if (call.type == MobileCallType.video) const SizedBox(width: ArewaSpacing.sm),
                      _CompactStateChip(
                        label: isSpeakerEnabled ? 'Speaker: On' : 'Speaker: Off',
                        icon: isSpeakerEnabled ? Icons.volume_up : Icons.volume_off,
                        active: isSpeakerEnabled,
                        onPressed: () => controller.updateSpeakerState(isSpeakerOn: !call.isSpeakerEnabled),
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

  String _stateTitle(MobileCallStatus status) {
    switch (status) {
      case MobileCallStatus.idle:
        return 'No active call';
      case MobileCallStatus.initiating:
        return 'Calling';
      case MobileCallStatus.ringing:
        return 'Incoming call';
      case MobileCallStatus.accepted:
        return 'Call accepted';
      case MobileCallStatus.connecting:
        return 'Connecting';
      case MobileCallStatus.connected:
        return 'Call connected';
      case MobileCallStatus.ended:
        return 'Call ended';
      case MobileCallStatus.declined:
        return 'Call declined';
      case MobileCallStatus.missed:
        return 'Missed call';
      case MobileCallStatus.busy:
        return 'Busy';
      case MobileCallStatus.cancelled:
        return 'Call cancelled';
      case MobileCallStatus.failed:
        return 'Call failed';
      case MobileCallStatus.timeout:
        return 'Call timed out';
    }
  }

  String _stateSubtitle(MobileCallSession call) {
    switch (call.status) {
      case MobileCallStatus.initiating:
        return 'Initiating ${call.type.name} call';
      case MobileCallStatus.ringing:
        return call.direction == MobileCallDirection.incoming ? 'Incoming ${call.type.name} call' : 'Ringing ${call.type.name} call';
      case MobileCallStatus.connecting:
        return 'Establishing secure call state';
      case MobileCallStatus.connected:
        return 'Connected • ${call.durationSeconds}s';
      case MobileCallStatus.ended:
        return 'Session ended normally';
      case MobileCallStatus.declined:
        return 'The call was declined';
      case MobileCallStatus.missed:
        return 'The call was not answered';
      case MobileCallStatus.busy:
        return 'The recipient is busy';
      case MobileCallStatus.cancelled:
        return 'The call was cancelled';
      case MobileCallStatus.failed:
        return call.failureReason ?? 'Call failed';
      case MobileCallStatus.timeout:
        return 'No response before timeout';
      default:
        return 'Ready for call';
    }
  }

  bool _allowsAccept(MobileCallStatus status) => status == MobileCallStatus.ringing;
  bool _allowsDecline(MobileCallStatus status) => status == MobileCallStatus.ringing || status == MobileCallStatus.initiating;
  bool _allowsCancel(MobileCallStatus status) => status == MobileCallStatus.initiating || status == MobileCallStatus.ringing;
  bool _allowsEnd(MobileCallStatus status) => status == MobileCallStatus.connected || status == MobileCallStatus.connecting || status == MobileCallStatus.accepted;
}

class _ActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onPressed;

  const _ActionButton({
    required this.icon,
    required this.label,
    required this.color,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8),
      child: ElevatedButton.icon(
        onPressed: onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: color,
          foregroundColor: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        ),
        icon: Icon(icon),
        label: Text(label),
      ),
    );
  }
}

class _CompactStateChip extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final VoidCallback onPressed;

  const _CompactStateChip({
    required this.label,
    required this.icon,
    required this.active,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(ArewaRadius.md),
      onTap: onPressed,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: BoxDecoration(
          color: active ? ArewaColors.primary50 : ArewaColors.darkCard,
          borderRadius: BorderRadius.circular(ArewaRadius.md),
          border: Border.all(color: active ? ArewaColors.primary400 : ArewaColors.darkBorder),
        ),
        child: Row(
          children: [
            Icon(icon, size: 16, color: active ? ArewaColors.primary600 : null),
            const SizedBox(width: 6),
            Text(label),
          ],
        ),
      ),
    );
  }
}
