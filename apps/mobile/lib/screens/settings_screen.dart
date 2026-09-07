import 'package:flutter/material.dart';
import '../design_system/tokens.dart';
import 'profile_screen.dart';
import 'edit_profile_screen.dart';
import 'privacy_screen.dart';
import 'sessions_screen.dart';
import 'account_security_screen.dart';

class SettingsScreen extends StatelessWidget {
  final ThemeMode themeMode;
  final VoidCallback onToggleTheme;

  const SettingsScreen({
    super.key,
    required this.themeMode,
    required this.onToggleTheme,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return ListView(
      padding: const EdgeInsets.symmetric(horizontal: ArewaSpacing.md, vertical: ArewaSpacing.md),
      children: [
        // Profile Summary Card
        InkWell(
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const MyProfileScreen()),
            );
          },
          borderRadius: BorderRadius.circular(ArewaRadius.lg),
          child: Container(
            padding: const EdgeInsets.all(ArewaSpacing.md),
            decoration: BoxDecoration(
              color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
              borderRadius: BorderRadius.circular(ArewaRadius.lg),
              border: Border.all(
                color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
              ),
            ),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 28,
                  backgroundColor: ArewaColors.primary600,
                  child: const Text(
                    'AY',
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                      fontSize: 18,
                    ),
                  ),
                ),
                const SizedBox(width: ArewaSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Text(
                            'Amina Yusuf',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 16,
                            ),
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
                      const SizedBox(height: 2),
                      Text(
                        '@amina_yusuf • +234 801 234 5678',
                        style: TextStyle(
                          fontSize: 13,
                          color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Ina aiki a sabon aiki 💻',
                        style: TextStyle(
                          fontSize: 12,
                          color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                          fontStyle: FontStyle.italic,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(
                  Icons.chevron_right,
                  color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                ),
              ],
            ),
          ),
        ),

        const SizedBox(height: ArewaSpacing.lg),

        // Section: Personal & Account
        _buildSectionHeader('Account & Identity', isDark),
        _buildSettingsTile(
          context: context,
          icon: Icons.person_outline,
          title: 'My Profile',
          subtitle: 'Display name, bio, status & avatar',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const MyProfileScreen()),
            );
          },
          isDark: isDark,
        ),
        _buildSettingsTile(
          context: context,
          icon: Icons.edit_outlined,
          title: 'Edit Profile Details',
          subtitle: 'Update your name and biography',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const EditProfileScreen()),
            );
          },
          isDark: isDark,
        ),
        _buildSettingsTile(
          context: context,
          icon: Icons.security_outlined,
          title: 'Security & Credentials',
          subtitle: 'Password change & account management',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const AccountSecurityScreen()),
            );
          },
          isDark: isDark,
        ),

        const SizedBox(height: ArewaSpacing.lg),

        // Section: Privacy & Security
        _buildSectionHeader('Privacy & Permissions', isDark),
        _buildSettingsTile(
          context: context,
          icon: Icons.lock_outline,
          title: 'Privacy Controls',
          subtitle: 'Last seen, phone visibility & read receipts',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const PrivacySettingsScreen()),
            );
          },
          isDark: isDark,
        ),
        _buildSettingsTile(
          context: context,
          icon: Icons.devices_outlined,
          title: 'Linked Devices & Sessions',
          subtitle: 'Manage active logins and remote logout',
          onTap: () {
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const SessionsScreen()),
            );
          },
          isDark: isDark,
        ),

        const SizedBox(height: ArewaSpacing.lg),

        // Section: Preferences & System
        _buildSectionHeader('Preferences', isDark),
        _buildSettingsTile(
          context: context,
          icon: isDark ? Icons.dark_mode_outlined : Icons.light_mode_outlined,
          title: 'Appearance',
          subtitle: isDark ? 'Dark Mode (Sahel Night)' : 'Light Mode (Desert Sun)',
          trailing: Switch(
            value: isDark,
            activeThumbColor: ArewaColors.primary500,
            onChanged: (_) => onToggleTheme(),
          ),
          onTap: onToggleTheme,
          isDark: isDark,
        ),
        _buildSettingsTile(
          context: context,
          icon: Icons.language_outlined,
          title: 'Language',
          subtitle: 'English (UK / NG) • Hausa & Arabic support',
          onTap: () {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Language selection: English, Hausa, Arabic available.'),
                duration: Duration(seconds: 2),
              ),
            );
          },
          isDark: isDark,
        ),
        _buildSettingsTile(
          context: context,
          icon: Icons.notifications_none_outlined,
          title: 'Notifications & Sounds',
          subtitle: 'Push alerts, tones & message previews',
          onTap: () {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Notification preferences configured according to Step 04 specification.'),
                duration: Duration(seconds: 2),
              ),
            );
          },
          isDark: isDark,
        ),

        const SizedBox(height: ArewaSpacing.xl),

        // Logout Action
        OutlinedButton.icon(
          onPressed: () {
            _showLogoutDialog(context);
          },
          icon: const Icon(Icons.logout, color: ArewaColors.error),
          label: const Text(
            'Log Out',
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

        const SizedBox(height: ArewaSpacing.xxl),
      ],
    );
  }

  Widget _buildSectionHeader(String title, bool isDark) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(
        title.toUpperCase(),
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.bold,
          letterSpacing: 0.8,
          color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
        ),
      ),
    );
  }

  Widget _buildSettingsTile({
    required BuildContext context,
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
    required bool isDark,
    Widget? trailing,
  }) {
    return Container(
      margin: const EdgeInsets.only(bottom: 6),
      decoration: BoxDecoration(
        color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
        borderRadius: BorderRadius.circular(ArewaRadius.md),
        border: Border.all(
          color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
        ),
      ),
      child: ListTile(
        leading: Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: ArewaColors.primary600.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(icon, color: ArewaColors.primary500, size: 20),
        ),
        title: Text(
          title,
          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
        ),
        subtitle: Text(
          subtitle,
          style: TextStyle(
            fontSize: 12,
            color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
          ),
        ),
        trailing: trailing ?? Icon(
          Icons.chevron_right,
          size: 20,
          color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
        ),
        onTap: onTap,
      ),
    );
  }

  void _showLogoutDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Log Out of ArewaLink?'),
        content: const Text('You will need to re-authenticate with your credentials or OTP to access your account.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: ArewaColors.error),
            onPressed: () {
              Navigator.of(ctx).pop();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Logged out successfully.')),
              );
            },
            child: const Text('Log Out', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }
}
