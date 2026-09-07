import 'package:flutter/material.dart';
import 'design_system/theme.dart';
import 'design_system/tokens.dart';
import 'screens/settings_screen.dart';
import 'screens/contacts_screen.dart';
import 'screens/chat_list_screen.dart';
import 'screens/global_search_screen.dart';
import 'core/presence_lifecycle_coordinator.dart';

void main() {
  runApp(const ArewaLinkApp());
}

class ArewaLinkApp extends StatefulWidget {
  const ArewaLinkApp({super.key});

  @override
  State<ArewaLinkApp> createState() => _ArewaLinkAppState();
}

class _ArewaLinkAppState extends State<ArewaLinkApp> {
  ThemeMode _themeMode = ThemeMode.dark;

  void _toggleTheme() {
    setState(() {
      _themeMode = _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ArewaLink 2.0',
      debugShowCheckedModeBanner: false,
      theme: ArewaLinkTheme.lightTheme,
      darkTheme: ArewaLinkTheme.darkTheme,
      themeMode: _themeMode,
      home: MobileShellScreen(
        themeMode: _themeMode,
        onToggleTheme: _toggleTheme,
      ),
    );
  }
}

class MobileShellScreen extends StatefulWidget {
  final ThemeMode themeMode;
  final VoidCallback onToggleTheme;

  const MobileShellScreen({
    super.key,
    required this.themeMode,
    required this.onToggleTheme,
  });

  @override
  State<MobileShellScreen> createState() => _MobileShellScreenState();
}

class _MobileShellScreenState extends State<MobileShellScreen> {
  int _currentIndex = 0;
  late final PresenceLifecycleCoordinator _presenceLifecycle;

  @override
  void initState() {
    super.initState();
    _presenceLifecycle = PresenceLifecycleCoordinator(
      onResume: () async {},
      onPause: () async {},
    )..attach();
  }

  @override
  void dispose() {
    _presenceLifecycle.detach();
    super.dispose();
  }

  final List<String> _titles = [
    'Chats & Channels',
    'Contacts & People',
    'Voice & Video Calls',
    'Settings & Privacy',
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: ArewaColors.primary600,
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Center(
                child: Text(
                  'AL',
                  style: TextStyle(
                    color: ArewaColors.accent500,
                    fontWeight: FontWeight.bold,
                    fontSize: 12,
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Text(
              _titles[_currentIndex],
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: Icon(
              widget.themeMode == ThemeMode.dark ? Icons.light_mode : Icons.dark_mode,
              color: ArewaColors.accent500,
            ),
            tooltip: 'Toggle Light/Dark Theme',
            onPressed: widget.onToggleTheme,
          ),
          IconButton(
            icon: const Icon(Icons.search),
            tooltip: 'Global Search',
            onPressed: () {
              Navigator.push(context, MaterialPageRoute(builder: (_) => const GlobalSearchScreen()));
            },
          ),
          IconButton(
            icon: const Icon(Icons.more_vert),
            onPressed: () {},
          ),
        ],
      ),
      body: SafeArea(
        child: IndexedStack(
          index: _currentIndex,
          children: [
            const ChatListScreen(),
            const ContactsScreen(),
            const _ShellPlaceholderTab(
              icon: Icons.call_outlined,
              title: 'Calls Ready',
              subtitle: 'WebRTC audio/video calling shell prepared.',
            ),
            SettingsScreen(
              themeMode: widget.themeMode,
              onToggleTheme: widget.onToggleTheme,
            ),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _currentIndex,
        onDestinationSelected: (index) => setState(() => _currentIndex = index),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.chat_bubble_outline),
            selectedIcon: Icon(Icons.chat_bubble, color: ArewaColors.primary600),
            label: 'Chats',
          ),
          NavigationDestination(
            icon: Icon(Icons.contacts_outlined),
            selectedIcon: Icon(Icons.contacts, color: ArewaColors.primary600),
            label: 'Contacts',
          ),
          NavigationDestination(
            icon: Icon(Icons.call_outlined),
            selectedIcon: Icon(Icons.call, color: ArewaColors.primary600),
            label: 'Calls',
          ),
          NavigationDestination(
            icon: Icon(Icons.settings_outlined),
            selectedIcon: Icon(Icons.settings, color: ArewaColors.primary600),
            label: 'Settings',
          ),
        ],
      ),
    );
  }
}

class _ShellPlaceholderTab extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;

  const _ShellPlaceholderTab({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24.0),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: ArewaColors.primary600.withValues(alpha: 0.15),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 40, color: ArewaColors.primary600),
            ),
            const SizedBox(height: 16),
            Text(
              title,
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
            ),
            const SizedBox(height: 8),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: Colors.grey),
            ),
          ],
        ),
      ),
    );
  }
}
