import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

enum PrivacyOption { everyone, contacts, nobody }

class PrivacySettingsScreen extends StatefulWidget {
  const PrivacySettingsScreen({super.key});

  @override
  State<PrivacySettingsScreen> createState() => _PrivacySettingsScreenState();
}

class _PrivacySettingsScreenState extends State<PrivacySettingsScreen> {
  PrivacyOption _phoneVisibility = PrivacyOption.contacts;
  PrivacyOption _lastSeenVisibility = PrivacyOption.everyone;
  PrivacyOption _onlineStatusVisibility = PrivacyOption.everyone;
  PrivacyOption _profilePhotoVisibility = PrivacyOption.everyone;
  PrivacyOption _whoCanAddGroups = PrivacyOption.everyone;
  PrivacyOption _whoCanCallMe = PrivacyOption.everyone;
  bool _readReceipts = true;
  bool _isSaving = false;

  void _savePrivacy() async {
    setState(() => _isSaving = true);
    await Future.delayed(const Duration(milliseconds: 500));
    if (!mounted) return;
    setState(() => _isSaving = false);

    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Privacy settings updated successfully.'),
        backgroundColor: ArewaColors.success,
      ),
    );
  }

  String _getOptionLabel(PrivacyOption opt) {
    switch (opt) {
      case PrivacyOption.everyone:
        return 'Everyone';
      case PrivacyOption.contacts:
        return 'My Contacts';
      case PrivacyOption.nobody:
        return 'Nobody';
    }
  }

  void _showOptionSelector({
    required String title,
    required PrivacyOption current,
    required ValueChanged<PrivacyOption> onSelected,
  }) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(ArewaRadius.lg)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: ArewaSpacing.md),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: ArewaSpacing.lg, vertical: ArewaSpacing.sm),
                  child: Text(
                    title,
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                  ),
                ),
                const Divider(),
                ...PrivacyOption.values.map(
                  (opt) => RadioListTile<PrivacyOption>(
                    title: Text(_getOptionLabel(opt)),
                    value: opt,
                    groupValue: current,
                    activeColor: ArewaColors.primary500,
                    onChanged: (val) {
                      if (val != null) {
                        onSelected(val);
                        Navigator.of(ctx).pop();
                        _savePrivacy();
                      }
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Privacy Settings', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(ArewaSpacing.md),
          children: [
            // Informational Header
            Container(
              padding: const EdgeInsets.all(ArewaSpacing.md),
              decoration: BoxDecoration(
                color: ArewaColors.primary600.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(ArewaRadius.md),
                border: Border.all(color: ArewaColors.primary600.withValues(alpha: 0.2)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.shield_outlined, color: ArewaColors.primary500, size: 24),
                  const SizedBox(width: ArewaSpacing.md),
                  Expanded(
                    child: Text(
                      'Control who can see your personal identity details, online presence, and reach out to you.',
                      style: TextStyle(
                        fontSize: 13,
                        color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: ArewaSpacing.lg),

            _buildSectionHeader('Visibility Controls', isDark),
            _buildPrivacyTile(
              title: 'Phone Number Visibility',
              description: 'Who can discover and see your phone number',
              currentValue: _getOptionLabel(_phoneVisibility),
              isDark: isDark,
              onTap: () => _showOptionSelector(
                title: 'Who can see my phone number?',
                current: _phoneVisibility,
                onSelected: (val) => setState(() => _phoneVisibility = val),
              ),
            ),
            _buildPrivacyTile(
              title: 'Last Seen & Online',
              description: 'Who can see when you were last active',
              currentValue: _getOptionLabel(_lastSeenVisibility),
              isDark: isDark,
              onTap: () => _showOptionSelector(
                title: 'Who can see my Last Seen?',
                current: _lastSeenVisibility,
                onSelected: (val) => setState(() => _lastSeenVisibility = val),
              ),
            ),
            _buildPrivacyTile(
              title: 'Online Status Visibility',
              description: 'Who can see when you are currently online',
              currentValue: _getOptionLabel(_onlineStatusVisibility),
              isDark: isDark,
              onTap: () => _showOptionSelector(
                title: 'Who can see when I am online?',
                current: _onlineStatusVisibility,
                onSelected: (val) => setState(() => _onlineStatusVisibility = val),
              ),
            ),
            _buildPrivacyTile(
              title: 'Profile Photo',
              description: 'Who can see your avatar image',
              currentValue: _getOptionLabel(_profilePhotoVisibility),
              isDark: isDark,
              onTap: () => _showOptionSelector(
                title: 'Who can see my Profile Photo?',
                current: _profilePhotoVisibility,
                onSelected: (val) => setState(() => _profilePhotoVisibility = val),
              ),
            ),

            const SizedBox(height: ArewaSpacing.lg),

            _buildSectionHeader('Interaction Permissions', isDark),
            _buildPrivacyTile(
              title: 'Who Can Add Me to Groups',
              description: 'Permission to add your account directly to channels & groups',
              currentValue: _getOptionLabel(_whoCanAddGroups),
              isDark: isDark,
              onTap: () => _showOptionSelector(
                title: 'Who can add me to groups?',
                current: _whoCanAddGroups,
                onSelected: (val) => setState(() => _whoCanAddGroups = val),
              ),
            ),
            _buildPrivacyTile(
              title: 'Who Can Call Me',
              description: 'Permission to start WebRTC voice and video calls',
              currentValue: _getOptionLabel(_whoCanCallMe),
              isDark: isDark,
              onTap: () => _showOptionSelector(
                title: 'Who can call me?',
                current: _whoCanCallMe,
                onSelected: (val) => setState(() => _whoCanCallMe = val),
              ),
            ),

            const SizedBox(height: ArewaSpacing.lg),

            _buildSectionHeader('Messaging Privacy', isDark),
            Container(
              decoration: BoxDecoration(
                color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                borderRadius: BorderRadius.circular(ArewaRadius.md),
                border: Border.all(
                  color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                ),
              ),
              child: SwitchListTile(
                title: const Text('Read Receipts', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                subtitle: Text(
                  'If turned off, you won\'t send or receive read receipts (two blue checks).',
                  style: TextStyle(
                    fontSize: 12,
                    color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                  ),
                ),
                value: _readReceipts,
                activeThumbColor: ArewaColors.primary500,
                onChanged: (val) {
                  setState(() => _readReceipts = val);
                  _savePrivacy();
                },
              ),
            ),

            const SizedBox(height: ArewaSpacing.xl),
          ],
        ),
      ),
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

  Widget _buildPrivacyTile({
    required String title,
    required String description,
    required String currentValue,
    required VoidCallback onTap,
    required bool isDark,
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
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
        subtitle: Text(
          description,
          style: TextStyle(
            fontSize: 12,
            color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
          ),
        ),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              currentValue,
              style: const TextStyle(
                color: ArewaColors.primary500,
                fontWeight: FontWeight.bold,
                fontSize: 13,
              ),
            ),
            const SizedBox(width: 4),
            Icon(
              Icons.chevron_right,
              size: 18,
              color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
            ),
          ],
        ),
        onTap: onTap,
      ),
    );
  }
}
