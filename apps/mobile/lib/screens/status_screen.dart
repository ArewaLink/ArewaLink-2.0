import 'dart:async';

import 'package:flutter/material.dart';

import '../design_system/tokens.dart';

class MobileStatusItem {
  final String id;
  final String name;
  final String? text;
  final bool viewed;
  final String audience;
  final DateTime expiresAt;

  const MobileStatusItem({
    required this.id,
    required this.name,
    this.text,
    this.viewed = false,
    this.audience = 'Contacts',
    required this.expiresAt,
  });
}

class StatusScreen extends StatefulWidget {
  const StatusScreen({super.key});

  @override
  State<StatusScreen> createState() => _StatusScreenState();
}

class _StatusScreenState extends State<StatusScreen> {
  final TextEditingController _composer = TextEditingController();
  String _audience = 'Contacts';
  final List<MobileStatusItem> _statuses = [
    MobileStatusItem(
      id: 'amina-status',
      name: 'Amina Yusuf',
      text: 'Building useful things for our communities.',
        expiresAt: DateTime.now().add(const Duration(hours: 22)),
    ),
    MobileStatusItem(
      id: 'ibrahim-status',
      name: 'Ibrahim Danladi',
      text: 'Kano tech meetup this evening.',
      viewed: true,
      expiresAt: DateTime(2099),
    ),
  ];

  @override
  void dispose() {
    _composer.dispose();
    super.dispose();
  }

  void _publishTextStatus() {
    final text = _composer.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _statuses.insert(
        0,
        MobileStatusItem(
          id: 'my-${DateTime.now().millisecondsSinceEpoch}',
          name: 'My Status',
          text: text,
          audience: _audience,
          expiresAt: DateTime.now().add(const Duration(hours: 24)),
        ),
      );
      _composer.clear();
    });
    Navigator.pop(context);
  }

  void _openStatus(MobileStatusItem status) {
    setState(() {
      final index = _statuses.indexWhere((item) => item.id == status.id);
      if (index >= 0) {
        _statuses[index] = MobileStatusItem(
          id: status.id,
          name: status.name,
          text: status.text,
          viewed: true,
          audience: status.audience,
          expiresAt: status.expiresAt,
        );
      }
    });
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => StatusViewerScreen(status: status)),
    );
  }

  void _showComposer() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: ArewaColors.darkCard,
      builder: (context) => Padding(
        padding: EdgeInsets.fromLTRB(
          ArewaSpacing.md,
          ArewaSpacing.md,
          ArewaSpacing.md,
          MediaQuery.of(context).viewInsets.bottom + ArewaSpacing.md,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('New Status', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: ArewaSpacing.md),
            TextField(
              controller: _composer,
              autofocus: true,
              maxLength: 700,
              maxLines: 5,
              style: const TextStyle(color: ArewaColors.darkTextPrimary),
              decoration: const InputDecoration(hintText: 'Share an update...', hintStyle: TextStyle(color: ArewaColors.darkTextMuted)),
            ),
            const SizedBox(height: ArewaSpacing.sm),
            DropdownButtonFormField<String>(
              initialValue: _audience,
              dropdownColor: ArewaColors.darkCard,
              style: const TextStyle(color: ArewaColors.darkTextPrimary),
              decoration: const InputDecoration(
                labelText: 'Who can view this?',
                labelStyle: TextStyle(color: ArewaColors.darkTextMuted),
              ),
              items: const [
                DropdownMenuItem(value: 'Contacts', child: Text('Contacts')),
                DropdownMenuItem(value: 'Public', child: Text('Public')),
                DropdownMenuItem(value: 'Custom', child: Text('Custom')),
              ],
              onChanged: (value) => setState(() => _audience = value ?? 'Contacts'),
            ),
            if (_audience == 'Custom')
              const Padding(
                padding: EdgeInsets.only(top: ArewaSpacing.sm),
                child: Text('Custom audience selection is validated by the server.', style: TextStyle(color: ArewaColors.darkTextMuted, fontSize: 12)),
              ),
            const SizedBox(height: ArewaSpacing.sm),
            FilledButton.icon(
              onPressed: _publishTextStatus,
              icon: const Icon(Icons.send),
              label: const Text('Publish for 24 hours'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final activeStatuses = _statuses.where((status) => status.expiresAt.isAfter(DateTime.now())).toList();
    final recent = activeStatuses.where((status) => !status.viewed).toList();
    final viewed = activeStatuses.where((status) => status.viewed).toList();

    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        title: const Text('Status', style: TextStyle(color: ArewaColors.darkTextPrimary, fontWeight: FontWeight.bold)),
        actions: [
          IconButton(onPressed: _showComposer, icon: const Icon(Icons.edit_outlined, color: ArewaColors.accent500), tooltip: 'Create status'),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        backgroundColor: ArewaColors.primary600,
        foregroundColor: ArewaColors.accent500,
        onPressed: _showComposer,
        tooltip: 'Create status',
        child: const Icon(Icons.add),
      ),
      body: RefreshIndicator(
        onRefresh: () async => setState(() {}),
        child: ListView(
          padding: const EdgeInsets.all(ArewaSpacing.md),
          children: [
            Container(
              margin: const EdgeInsets.only(bottom: ArewaSpacing.md),
              padding: const EdgeInsets.all(ArewaSpacing.md),
              decoration: BoxDecoration(
                color: ArewaColors.darkCard,
                borderRadius: BorderRadius.circular(ArewaRadius.xl),
                border: Border.all(color: ArewaColors.darkBorder),
              ),
              child: _StatusTile(
                name: 'My Status',
                subtitle: activeStatuses.any((status) => status.name == 'My Status')
                    ? 'Visible to ${activeStatuses.firstWhere((status) => status.name == 'My Status').audience}'
                    : 'Tap to add status update',
                viewed: false,
                onTap: _showComposer,
                isMine: true,
              ),
            ),
            const SizedBox(height: ArewaSpacing.sm),
            _SectionLabel(title: 'Recent updates', action: recent.isEmpty ? 'All caught up' : '${recent.length} new'),
            if (recent.isEmpty)
              const _EmptyState(message: 'No new status updates right now.')
            else
              ...recent.map((status) => _StatusTile(name: status.name, subtitle: status.text ?? 'Media status', viewed: status.viewed, onTap: () => _openStatus(status))),
            const SizedBox(height: ArewaSpacing.lg),
            if (viewed.isNotEmpty) ...[
              const _SectionLabel(title: 'Viewed updates', action: 'Recent'),
              ...viewed.map((status) => _StatusTile(name: status.name, subtitle: status.text ?? 'Media status', viewed: true, onTap: () => _openStatus(status))),
            ],
          ],
        ),
      ),
    );
  }
}

class StatusViewerScreen extends StatefulWidget {
  final MobileStatusItem status;

  const StatusViewerScreen({super.key, required this.status});

  @override
  State<StatusViewerScreen> createState() => _StatusViewerScreenState();
}

class _StatusViewerScreenState extends State<StatusViewerScreen> {
  Timer? _timer;
  double _progress = 0;
  bool _paused = false;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(milliseconds: 100), (_) {
      if (!_paused && mounted) {
        setState(() => _progress += 0.01);
        if (_progress >= 1) Navigator.pop(context);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      body: SafeArea(
        child: GestureDetector(
          onLongPressStart: (_) => setState(() => _paused = true),
          onLongPressEnd: (_) => setState(() => _paused = false),
          child: Stack(
            children: [
              Center(child: Padding(padding: const EdgeInsets.all(ArewaSpacing.xl), child: Text(widget.status.text ?? 'Media status', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w600)))),
              Positioned(top: 12, left: 16, right: 16, child: LinearProgressIndicator(value: _progress, backgroundColor: Colors.white24, color: ArewaColors.accent500)),
              Positioned(top: 32, left: 16, child: Text(widget.status.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold))),
              Positioned(top: 20, right: 8, child: IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close, color: Colors.white), tooltip: 'Close status')),
            ],
          ),
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  final String title;
  final String action;

  const _SectionLabel({required this.title, required this.action});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: ArewaSpacing.sm),
    child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(title, style: const TextStyle(color: ArewaColors.darkTextPrimary, fontWeight: FontWeight.bold)), Text(action, style: const TextStyle(color: ArewaColors.darkTextMuted, fontSize: 12))]),
  );
}

class _StatusTile extends StatelessWidget {
  final String name;
  final String subtitle;
  final bool viewed;
  final bool isMine;
  final VoidCallback onTap;

  const _StatusTile({required this.name, required this.subtitle, required this.viewed, required this.onTap, this.isMine = false});

  @override
  Widget build(BuildContext context) => ListTile(
    onTap: onTap,
    contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    leading: Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: viewed ? ArewaColors.darkTextMuted : ArewaColors.accent500, width: 2)),
      child: CircleAvatar(backgroundColor: ArewaColors.primary600, child: Icon(isMine ? Icons.person : Icons.person_outline, color: ArewaColors.accent500)),
    ),
    title: Text(name, style: const TextStyle(color: ArewaColors.darkTextPrimary, fontWeight: FontWeight.w600)),
    subtitle: Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: ArewaColors.darkTextSecondary)),
    trailing: const Icon(Icons.chevron_right, color: ArewaColors.darkTextMuted),
  );
}

class _EmptyState extends StatelessWidget {
  final String message;

  const _EmptyState({required this.message});

  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.all(ArewaSpacing.lg), child: Text(message, textAlign: TextAlign.center, style: const TextStyle(color: ArewaColors.darkTextMuted)));
}
