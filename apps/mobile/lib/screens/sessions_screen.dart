import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

class MobileDeviceSessionItem {
  final String id;
  final String deviceName;
  final String platform;
  final String ipAddress;
  final String lastActive;
  final bool isCurrent;

  MobileDeviceSessionItem({
    required this.id,
    required this.deviceName,
    required this.platform,
    required this.ipAddress,
    required this.lastActive,
    required this.isCurrent,
  });
}

class SessionsScreen extends StatefulWidget {
  const SessionsScreen({super.key});

  @override
  State<SessionsScreen> createState() => _SessionsScreenState();
}

class _SessionsScreenState extends State<SessionsScreen> {
  final List<MobileDeviceSessionItem> _sessions = [
    MobileDeviceSessionItem(
      id: 'sess_1',
      deviceName: 'Pixel 8 Pro (Android 15)',
      platform: 'android',
      ipAddress: '197.210.28.12 (MTN Kano)',
      lastActive: 'Active now',
      isCurrent: true,
    ),
    MobileDeviceSessionItem(
      id: 'sess_2',
      deviceName: 'Chrome 128 / macOS Sonoma',
      platform: 'web',
      ipAddress: '102.89.44.20 (Airtel Nigeria)',
      lastActive: '2 hours ago',
      isCurrent: false,
    ),
    MobileDeviceSessionItem(
      id: 'sess_3',
      deviceName: 'iPad Air 5th Gen (iPadOS 18)',
      platform: 'ios',
      ipAddress: '197.210.28.99 (Spectranet Kano)',
      lastActive: '3 days ago',
      isCurrent: false,
    ),
  ];

  void _revokeSession(String id) {
    setState(() {
      _sessions.removeWhere((s) => s.id == id);
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Session revoked successfully.'),
        backgroundColor: ArewaColors.success,
      ),
    );
  }

  void _revokeAllOtherSessions() {
    setState(() {
      _sessions.removeWhere((s) => !s.isCurrent);
    });
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('All other device sessions have been revoked.'),
        backgroundColor: ArewaColors.success,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Linked Devices', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(ArewaSpacing.md),
          children: [
            // Current Device Header Card
            Container(
              padding: const EdgeInsets.all(ArewaSpacing.md),
              decoration: BoxDecoration(
                color: ArewaColors.primary600.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(ArewaRadius.md),
                border: Border.all(color: ArewaColors.primary600.withValues(alpha: 0.2)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.devices, color: ArewaColors.primary500, size: 28),
                  const SizedBox(width: ArewaSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Multi-Device Security',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'You are signed in to ${_sessions.length} active devices. Revoking a session will immediately log out that device.',
                          style: TextStyle(
                            fontSize: 12,
                            color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: ArewaSpacing.lg),

            // Active Sessions List
            Text(
              'ACTIVE SESSIONS',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                letterSpacing: 0.8,
                color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
              ),
            ),
            const SizedBox(height: 8),

            ..._sessions.map((sess) => _buildSessionCard(sess, isDark)),

            const SizedBox(height: ArewaSpacing.xl),

            // Revoke All Others Action
            if (_sessions.where((s) => !s.isCurrent).isNotEmpty)
              OutlinedButton.icon(
                onPressed: () {
                  _showRevokeAllDialog(context);
                },
                icon: const Icon(Icons.phonelink_erase, color: ArewaColors.error),
                label: const Text(
                  'Log Out All Other Devices',
                  style: TextStyle(color: ArewaColors.error, fontWeight: FontWeight.bold),
                ),
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: ArewaColors.error),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(ArewaRadius.md),
                  ),
                ),
              ),

            const SizedBox(height: ArewaSpacing.xl),
          ],
        ),
      ),
    );
  }

  Widget _buildSessionCard(MobileDeviceSessionItem sess, bool isDark) {
    IconData iconData = Icons.smartphone;
    if (sess.platform == 'web') iconData = Icons.laptop;
    if (sess.platform == 'ios') iconData = Icons.tablet_mac;

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(ArewaSpacing.md),
      decoration: BoxDecoration(
        color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
        borderRadius: BorderRadius.circular(ArewaRadius.md),
        border: Border.all(
          color: sess.isCurrent
              ? ArewaColors.primary500.withValues(alpha: 0.5)
              : (isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder),
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: sess.isCurrent
                  ? ArewaColors.primary600.withValues(alpha: 0.15)
                  : (isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(
              iconData,
              color: sess.isCurrent ? ArewaColors.primary500 : (isDark ? Colors.white70 : Colors.black87),
              size: 20,
            ),
          ),
          const SizedBox(width: ArewaSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        sess.deviceName,
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                      ),
                    ),
                    if (sess.isCurrent)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: ArewaColors.primary600.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: const Text(
                          'THIS DEVICE',
                          style: TextStyle(
                            fontSize: 10,
                            color: ArewaColors.primary500,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  'IP: ${sess.ipAddress}',
                  style: TextStyle(
                    fontSize: 12,
                    color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  sess.lastActive,
                  style: TextStyle(
                    fontSize: 11,
                    color: sess.isCurrent ? ArewaColors.success : (isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted),
                    fontWeight: sess.isCurrent ? FontWeight.bold : FontWeight.normal,
                  ),
                ),
              ],
            ),
          ),
          if (!sess.isCurrent)
            IconButton(
              icon: const Icon(Icons.close, size: 18, color: ArewaColors.error),
              tooltip: 'Revoke session',
              onPressed: () => _revokeSession(sess.id),
            ),
        ],
      ),
    );
  }

  void _showRevokeAllDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Log Out All Other Devices?'),
        content: const Text(
          'All other sessions will be revoked immediately. Those devices will need to sign in again.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.error),
            onPressed: () {
              Navigator.of(ctx).pop();
              _revokeAllOtherSessions();
            },
            child: const Text('Log Out Others', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }
}
