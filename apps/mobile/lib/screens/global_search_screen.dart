import 'dart:async';

import 'package:flutter/material.dart';

import '../design_system/tokens.dart';

class GlobalSearchScreen extends StatefulWidget {
  const GlobalSearchScreen({super.key});

  @override
  State<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends State<GlobalSearchScreen> {
  final TextEditingController _controller = TextEditingController();
  Timer? _debounce;
  bool _isLoading = false;
  String? _error;
  String _query = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    super.dispose();
  }

  void _onQueryChanged(String value) {
    _debounce?.cancel();
    setState(() {
      _query = value.trim();
      _error = null;
      _isLoading = _query.length >= 2;
    });
    if (_query.length < 2) return;
    _debounce = Timer(const Duration(milliseconds: 250), () {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = 'Search is unavailable offline until the mobile API client is connected.';
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        title: const Text('Global Search', style: TextStyle(color: ArewaColors.darkTextPrimary, fontWeight: FontWeight.bold)),
      ),
      body: Padding(
        padding: const EdgeInsets.all(ArewaSpacing.md),
        child: Column(
          children: [
            Container(
              decoration: BoxDecoration(
                color: ArewaColors.darkCard,
                borderRadius: BorderRadius.circular(ArewaRadius.lg),
                border: Border.all(color: ArewaColors.darkBorder),
              ),
              child: TextField(
                controller: _controller,
                autofocus: true,
                onChanged: _onQueryChanged,
                style: const TextStyle(color: ArewaColors.darkTextPrimary),
                decoration: InputDecoration(
                  prefixIcon: const Icon(Icons.search, color: ArewaColors.accent500),
                  suffixIcon: _query.isEmpty
                      ? null
                      : IconButton(
                          onPressed: () {
                            _controller.clear();
                            _onQueryChanged('');
                          },
                          icon: const Icon(Icons.clear, color: ArewaColors.darkTextMuted),
                          tooltip: 'Clear search',
                        ),
                  hintText: 'Search people, chats, or messages',
                  hintStyle: const TextStyle(color: ArewaColors.darkTextMuted),
                  filled: true,
                  fillColor: ArewaColors.darkCard,
                  border: InputBorder.none,
                  contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                ),
              ),
            ),
            const SizedBox(height: ArewaSpacing.lg),
            Expanded(
              child: _isLoading
                  ? const Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          CircularProgressIndicator(color: ArewaColors.accent500),
                          SizedBox(height: ArewaSpacing.md),
                          Text(
                            'Searching...',
                            style: TextStyle(color: ArewaColors.darkTextSecondary, fontSize: 13),
                          ),
                        ],
                      ),
                    )
                  : _error != null
                      ? _SearchMessage(icon: Icons.cloud_off_outlined, text: _error!)
                      : _query.length < 2
                          ? const _SearchMessage(icon: Icons.manage_search, text: 'Enter at least 2 characters to search.')
                          : const _SearchMessage(icon: Icons.search_off, text: 'No results found.'),
            ),
          ],
        ),
      ),
    );
  }
}

class _SearchMessage extends StatelessWidget {
  final IconData icon;
  final String text;

  const _SearchMessage({required this.icon, required this.text});

  @override
  Widget build(BuildContext context) => Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 48, color: ArewaColors.darkTextMuted), const SizedBox(height: ArewaSpacing.md), Text(text, textAlign: TextAlign.center, style: const TextStyle(color: ArewaColors.darkTextSecondary, fontSize: 14))]));
}
