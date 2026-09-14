import 'package:flutter/material.dart';

import '../core/services/notification_service.dart';
import '../design_system/tokens.dart';

class NotificationSettingsScreen extends StatefulWidget {
  final NotificationService? service;

  const NotificationSettingsScreen({super.key, this.service});

  @override
  State<NotificationSettingsScreen> createState() => _NotificationSettingsScreenState();
}

class _NotificationSettingsScreenState extends State<NotificationSettingsScreen> {
  late final NotificationService _service;
  bool _saving = false;
  bool _loading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _service = widget.service ?? NotificationService();
    _loadPreferences();
  }

  Future<void> _loadPreferences() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      await _service.loadPreferences();
      if (!mounted) return;
      setState(() => _loading = false);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _errorMessage = error.toString();
      });
    }
  }

  Future<void> _updateSetting(String field, bool value) async {
    final updated = _service.preferences.copyWith(
      messages: field == 'messages' ? value : _service.preferences.messages,
      groups: field == 'groups' ? value : _service.preferences.groups,
      mentions: field == 'mentions' ? value : _service.preferences.mentions,
      connections: field == 'connections' ? value : _service.preferences.connections,
      calls: field == 'calls' ? value : _service.preferences.calls,
      reactions: field == 'reactions' ? value : _service.preferences.reactions,
      security: field == 'security' ? value : _service.preferences.security,
      sound: field == 'sound' ? value : _service.preferences.sound,
      vibration: field == 'vibration' ? value : _service.preferences.vibration,
      messagePreviews: field == 'messagePreviews' ? value : _service.preferences.messagePreviews,
      quietHoursEnabled: field == 'quietHoursEnabled' ? value : _service.preferences.quietHoursEnabled,
    );

    setState(() => _saving = true);
    try {
      await _service.updatePreferences(updated);
      if (!mounted) return;
      setState(() => _saving = false);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _errorMessage = error.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final preferences = _service.preferences;

    if (_loading) {
      return Scaffold(
        appBar: AppBar(title: const Text('Notification Settings')),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_errorMessage != null && !_saving) {
      return Scaffold(
        appBar: AppBar(title: const Text('Notification Settings')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(ArewaSpacing.md),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline, size: 42),
                const SizedBox(height: ArewaSpacing.md),
                Text(_errorMessage!, textAlign: TextAlign.center),
                const SizedBox(height: ArewaSpacing.md),
                ElevatedButton(
                  onPressed: _loadPreferences,
                  child: const Text('Retry'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Notification Settings'),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(ArewaSpacing.md),
          children: [
            if (_saving)
              const Padding(
                padding: EdgeInsets.only(bottom: ArewaSpacing.md),
                child: LinearProgressIndicator(),
              ),
            _buildSectionHeader('Alert Channels', isDark),
            _buildToggleRow('Messages', preferences.messages, (value) => _updateSetting('messages', value), isDark),
            _buildToggleRow('Groups', preferences.groups, (value) => _updateSetting('groups', value), isDark),
            _buildToggleRow('Mentions', preferences.mentions, (value) => _updateSetting('mentions', value), isDark),
            _buildToggleRow('Connections', preferences.connections, (value) => _updateSetting('connections', value), isDark),
            _buildToggleRow('Calls', preferences.calls, (value) => _updateSetting('calls', value), isDark),
            _buildToggleRow('Reactions', preferences.reactions, (value) => _updateSetting('reactions', value), isDark),
            _buildToggleRow('Security', preferences.security, (value) => _updateSetting('security', value), isDark),
            const SizedBox(height: ArewaSpacing.lg),
            _buildSectionHeader('Quiet Hours', isDark),
            _buildToggleRow('Quiet Hours', preferences.quietHoursEnabled, (value) => _updateSetting('quietHoursEnabled', value), isDark),
            _buildInfoRow('Time Window', '${preferences.quietHoursStart} – ${preferences.quietHoursEnd}', isDark),
            _buildInfoRow('Timezone', preferences.quietHoursTimezone, isDark),
            const SizedBox(height: ArewaSpacing.lg),
            _buildSectionHeader('Delivery Preferences', isDark),
            _buildToggleRow('Sound', preferences.sound, (value) => _updateSetting('sound', value), isDark),
            _buildToggleRow('Vibration', preferences.vibration, (value) => _updateSetting('vibration', value), isDark),
            _buildToggleRow('Message Previews', preferences.messagePreviews, (value) => _updateSetting('messagePreviews', value), isDark),
            _buildInfoRow('Frequency', preferences.frequency, isDark),
          ],
        ),
      ),
    );
  }

  Widget _buildSectionHeader(String title, bool isDark) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        title,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.bold,
          letterSpacing: 0.8,
          color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
        ),
      ),
    );
  }

  Widget _buildToggleRow(
    String title,
    bool value,
    ValueChanged<bool> onChanged,
    bool isDark,
  ) {
    return Container(
      margin: const EdgeInsets.only(bottom: 6),
      decoration: BoxDecoration(
        color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
        borderRadius: BorderRadius.circular(ArewaRadius.md),
        border: Border.all(
          color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
        ),
      ),
      child: SwitchListTile.adaptive(
        title: Text(title),
        value: value,
        onChanged: onChanged,
        activeThumbColor: ArewaColors.primary500,
      ),
    );
  }

  Widget _buildInfoRow(String label, String value, bool isDark) {
    return Container(
      margin: const EdgeInsets.only(bottom: 6),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
        borderRadius: BorderRadius.circular(ArewaRadius.md),
        border: Border.all(
          color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
              ),
            ),
          ),
          Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}
