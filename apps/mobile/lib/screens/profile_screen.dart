import 'package:flutter/material.dart';
import '../design_system/tokens.dart';
import 'edit_profile_screen.dart';

class MyProfileScreen extends StatelessWidget {
  const MyProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('My Profile', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
        actions: [
          IconButton(
            icon: const Icon(Icons.edit_outlined),
            tooltip: 'Edit Profile',
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const EditProfileScreen()),
              );
            },
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(ArewaSpacing.md),
          children: [
            Center(
              child: Column(
                children: [
                  Stack(
                    children: [
                      CircleAvatar(
                        radius: 46,
                        backgroundColor: ArewaColors.primary600,
                        child: const Text(
                          'AY',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 32,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                      Positioned(
                        bottom: 0,
                        right: 0,
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: BoxDecoration(
                            color: ArewaColors.primary600,
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground,
                              width: 2,
                            ),
                          ),
                          child: const Icon(Icons.photo_camera, size: 14, color: Colors.white),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: ArewaSpacing.md),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Text(
                        'Amina Yusuf',
                        style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: ArewaColors.primary600.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: const Text(
                          'VERIFIED',
                          style: TextStyle(
                            color: ArewaColors.primary500,
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '@amina_yusuf',
                    style: TextStyle(
                      fontSize: 14,
                      color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                    ),
                  ),
                  const SizedBox(height: ArewaSpacing.md),
                  Text(
                    'Software engineer & community lead based in Kano, Nigeria. Building high-performance software for the Sahel region.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 15,
                      color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: ArewaSpacing.xl),

            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const EditProfileScreen()),
                      );
                    },
                    icon: const Icon(Icons.edit, color: Colors.white),
                    label: const Text('Edit Profile', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: ArewaColors.primary600,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(ArewaRadius.md),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: ArewaSpacing.sm),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () {},
                    icon: const Icon(Icons.share_outlined, color: ArewaColors.primary500),
                    label: const Text('Share', style: TextStyle(color: ArewaColors.primary500, fontWeight: FontWeight.bold)),
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      side: const BorderSide(color: ArewaColors.primary500),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(ArewaRadius.md),
                      ),
                    ),
                  ),
                ),
              ],
            ),

            const SizedBox(height: ArewaSpacing.xl),

            _buildInfoCard(
              isDark: isDark,
              icon: Icons.chat_bubble_outline,
              label: 'Status Message',
              value: 'Ina aiki a sabon aiki 💻',
            ),
            const SizedBox(height: ArewaSpacing.sm),
            _buildInfoCard(
              isDark: isDark,
              icon: Icons.info_outline,
              label: 'Bio / About',
              value: 'Software engineer & community lead based in Kano, Nigeria. Building high-performance software for the Sahel region.',
            ),
            const SizedBox(height: ArewaSpacing.sm),
            _buildInfoCard(
              isDark: isDark,
              icon: Icons.phone_outlined,
              label: 'Phone Number',
              value: '+234 801 234 5678',
              badge: 'Private (Contacts Only)',
            ),
            const SizedBox(height: ArewaSpacing.sm),
            _buildInfoCard(
              isDark: isDark,
              icon: Icons.email_outlined,
              label: 'Email Address',
              value: 'amina.yusuf@arewalink.ng',
              badge: 'Confirmed',
            ),
            const SizedBox(height: ArewaSpacing.sm),
            _buildInfoCard(
              isDark: isDark,
              icon: Icons.calendar_today_outlined,
              label: 'Member Since',
              value: 'August 1, 2026',
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInfoCard({
    required bool isDark,
    required IconData icon,
    required String label,
    required String value,
    String? badge,
  }) {
    return Container(
      padding: const EdgeInsets.all(ArewaSpacing.md),
      decoration: BoxDecoration(
        color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
        borderRadius: BorderRadius.circular(ArewaRadius.md),
        border: Border.all(
          color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: ArewaColors.primary600.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, color: ArewaColors.primary500, size: 18),
          ),
          const SizedBox(width: ArewaSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 12,
                        color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    if (badge != null) ...[
                      const Spacer(),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: ArewaColors.primary600.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          badge,
                          style: const TextStyle(
                            fontSize: 10,
                            color: ArewaColors.primary500,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  value,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
