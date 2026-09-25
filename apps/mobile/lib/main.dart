import 'dart:async';

import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'design_system/theme.dart';
import 'design_system/tokens.dart';
import 'onboarding_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/contacts_screen.dart';
import 'screens/chat_list_screen.dart';
import 'screens/global_search_screen.dart';
import 'screens/notifications_screen.dart';
import 'screens/calls_screen.dart';
import 'core/services/call_service.dart';
import 'core/models/call_models.dart';
import 'core/services/mobile_api_client.dart';
import 'core/presence_lifecycle_coordinator.dart';
import 'core/realtime/realtime_connection_manager.dart';
import 'core/realtime/realtime_recovery.dart';

void main() {
  runApp(const ArewaLinkApp());
}

class ArewaLinkApp extends StatefulWidget {
  const ArewaLinkApp({super.key});

  @override
  State<ArewaLinkApp> createState() => _ArewaLinkAppState();
}

class _ArewaLinkAppState extends State<ArewaLinkApp> {
  static const String _onboardingCompletedKey = 'arewalink_onboarding_completed';

  ThemeMode _themeMode = ThemeMode.dark;
  bool _showSplash = true;
  bool _showOnboarding = false;
  bool _onboardingCompleted = false;
  Timer? _splashTimer;

  @override
  void initState() {
    super.initState();
    _loadOnboardingCompletion();
  }

  Future<void> _loadOnboardingCompletion() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) {
      return;
    }

    setState(() {
      _onboardingCompleted = prefs.getBool(_onboardingCompletedKey) ?? false;
    });

    _splashTimer?.cancel();
    _splashTimer = Timer(const Duration(milliseconds: 1500), _handleSplashComplete);
  }

  void _toggleTheme() {
    setState(() {
      _themeMode = _themeMode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    });
  }

  void _handleSplashComplete() {
    setState(() {
      _showSplash = false;
      _showOnboarding = !_onboardingCompleted;
    });
  }

  Future<void> _handleOnboardingComplete() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_onboardingCompletedKey, true);
    if (!mounted) {
      return;
    }

    setState(() {
      _onboardingCompleted = true;
      _showOnboarding = false;
    });
  }

  @override
  void dispose() {
    _splashTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final home = _showSplash
        ? const SplashScreen()
        : _showOnboarding
            ? OnboardingScreen(onComplete: _handleOnboardingComplete)
            : MobileShellScreen(
                themeMode: _themeMode,
                onToggleTheme: _toggleTheme,
              );

    return MaterialApp(
      title: 'ArewaLink 2.0',
      debugShowCheckedModeBanner: false,
      theme: ArewaLinkTheme.lightTheme,
      darkTheme: ArewaLinkTheme.darkTheme,
      themeMode: _themeMode,
      home: home,
    );
  }
}

class SplashScreen extends StatelessWidget {
  const SplashScreen({
    super.key,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final background = isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground;
    final textPrimary = isDark ? ArewaColors.darkTextPrimary : ArewaColors.lightTextPrimary;
    final textSecondary = isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary;

    return Scaffold(
      backgroundColor: background,
      body: SafeArea(
        child: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 112,
                height: 112,
                padding: const EdgeInsets.all(ArewaSpacing.md),
                decoration: BoxDecoration(
                  color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
                  borderRadius: BorderRadius.circular(ArewaRadius.xl),
                  border: Border.all(
                    color: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                    width: 1,
                  ),
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(ArewaRadius.lg),
                  child: Image.asset(
                    'assets/branding/arewalink-logo.png',
                    fit: BoxFit.cover,
                  ),
                ),
              ),
              const SizedBox(height: ArewaSpacing.lg),
              Text(
                'ArewaLink 2.0',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      color: textPrimary,
                      fontSize: 28,
                    ) ??
                    TextStyle(
                      color: textPrimary,
                      fontSize: 28,
                      fontWeight: FontWeight.w700,
                    ),
              ),
              const SizedBox(height: ArewaSpacing.xs),
              Text(
                'Connecting people, communities and ideas.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: textSecondary,
                  fontSize: 14,
                  letterSpacing: 0.12,
                ),
              ),
              const SizedBox(height: ArewaSpacing.lg),
              SizedBox(
                width: 120,
                child: LinearProgressIndicator(
                  minHeight: 4,
                  borderRadius: BorderRadius.circular(ArewaRadius.round),
                  backgroundColor: isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder,
                  valueColor: AlwaysStoppedAnimation<Color>(isDark ? ArewaColors.primary500 : ArewaColors.primary600),
                ),
              ),
            ],
          ),
        ),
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
  late final MobileCallController _callController;
  late final MobileSessionStore _sessionStore;
  late final RealtimeConnectionManager _realtimeManager;
  late final RealtimeRecoveryCoordinator _recoveryCoordinator;
  String? _authenticatedUserId;

  @override
  void initState() {
    super.initState();
    _callController = MobileCallController();
    _sessionStore = MobileSessionStore();
    _realtimeManager = RealtimeConnectionManager(sessionStore: _sessionStore);
    _recoveryCoordinator = RealtimeRecoveryCoordinator(
      transport: RealtimeManagerTransportAdapter(_realtimeManager),
      reconcile: _reconcileRecoverySnapshot,
    );
    _presenceLifecycle = PresenceLifecycleCoordinator(
      onResume: _recoveryCoordinator.resume,
      onPause: _recoveryCoordinator.pause,
    )..attach();
    unawaited(_startRealtime());
  }

  @override
  void dispose() {
    _callController.dispose();
    unawaited(_recoveryCoordinator.dispose());
    _presenceLifecycle.detach();
    super.dispose();
  }

  Future<void> _reconcileRecoverySnapshot(RealtimeAuthoritativeSnapshot snapshot) async {
    final activeCall = snapshot.currentCall?['activeCall'];
    _callController.reconcileWithServerState(activeCall is Map && _authenticatedUserId != null
        ? decodeRecoveredCall(activeCall, _authenticatedUserId!)
        : null);
  }

  Future<void> _loadAuthenticatedUserId() async {
    final session = await _sessionStore.loadSession();
    _authenticatedUserId = session?.userId;
  }

  Future<void> _startRealtime() async {
    await _loadAuthenticatedUserId();
    if (mounted) await _recoveryCoordinator.start();
  }

  final List<String> _titles = [
    'Chats & Channels',
    'Notifications',
    'Contacts & People',
    'Voice & Video Calls',
    'Settings & Privacy',
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        titleSpacing: 0,
        title: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.asset('assets/branding/arewalink-logo.png', width: 32, height: 32, fit: BoxFit.cover),
            ),
            const SizedBox(width: 10),
            Text(
              _titles[_currentIndex],
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: ArewaColors.darkTextPrimary),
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
            icon: const Icon(Icons.search, color: ArewaColors.accent500),
            tooltip: 'Global Search',
            onPressed: () {
              Navigator.push(context, MaterialPageRoute(builder: (_) => const GlobalSearchScreen()));
            },
          ),
          IconButton(
            icon: const Icon(Icons.more_vert, color: ArewaColors.accent500),
            onPressed: () {},
          ),
        ],
      ),
      body: SafeArea(
        child: IndexedStack(
          index: _currentIndex,
          children: [
            const ChatListScreen(),
            const NotificationsScreen(),
            const ContactsScreen(),
            CallsScreen(controller: _callController),
            SettingsScreen(
              themeMode: widget.themeMode,
              onToggleTheme: widget.onToggleTheme,
            ),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        height: 72,
        elevation: 0,
        backgroundColor: ArewaColors.darkCard,
        selectedIndex: _currentIndex,
        onDestinationSelected: (index) => setState(() => _currentIndex = index),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.chat_bubble_outline, color: ArewaColors.darkTextMuted),
            selectedIcon: Icon(Icons.chat_bubble, color: ArewaColors.primary500),
            label: 'Chats',
          ),
          NavigationDestination(
            icon: Icon(Icons.notifications_none_outlined, color: ArewaColors.darkTextMuted),
            selectedIcon: Icon(Icons.notifications, color: ArewaColors.primary500),
            label: 'Alerts',
          ),
          NavigationDestination(
            icon: Icon(Icons.contacts_outlined, color: ArewaColors.darkTextMuted),
            selectedIcon: Icon(Icons.contacts, color: ArewaColors.primary500),
            label: 'Contacts',
          ),
          NavigationDestination(
            icon: Icon(Icons.call_outlined, color: ArewaColors.darkTextMuted),
            selectedIcon: Icon(Icons.call, color: ArewaColors.primary500),
            label: 'Calls',
          ),
          NavigationDestination(
            icon: Icon(Icons.settings_outlined, color: ArewaColors.darkTextMuted),
            selectedIcon: Icon(Icons.settings, color: ArewaColors.primary500),
            label: 'Settings',
          ),
        ],
      ),
    );
  }
}

MobileCallSession? decodeRecoveredCall(Map<dynamic, dynamic> value, String authenticatedUserId) {
  final id = value['id'];
  final conversationId = value['conversationId'];
  final callerId = value['callerId'];
  final recipientId = value['recipientId'];
  final status = _decodeCallStatus(value['status']);
  final type = _decodeCallType(value['type']);
  final createdAt = DateTime.tryParse(value['createdAt']?.toString() ?? '');
  if ([id, conversationId, callerId, recipientId, status, type, createdAt].any((item) => item == null)) return null;

  final direction = callerId == authenticatedUserId
      ? MobileCallDirection.outgoing
      : recipientId == authenticatedUserId
          ? MobileCallDirection.incoming
          : null;
  if (direction == null) return null;

  return MobileCallSession(
    id: id.toString(),
    conversationId: conversationId.toString(),
    callerId: callerId.toString(),
    recipientId: recipientId.toString(),
    callerName: (value['caller'] as Map?)?['displayName']?.toString(),
    callerHandle: (value['caller'] as Map?)?['handle']?.toString(),
    recipientName: (value['recipient'] as Map?)?['displayName']?.toString(),
    recipientHandle: (value['recipient'] as Map?)?['handle']?.toString(),
    type: type!,
    status: status!,
    direction: direction,
    createdAt: createdAt!,
    answeredAt: DateTime.tryParse(value['answeredAt']?.toString() ?? ''),
    durationSeconds: (value['durationSeconds'] as num?)?.toInt() ?? 0,
  );
}

MobileCallStatus? _decodeCallStatus(Object? value) => MobileCallStatus.values.where((item) => item.name == value?.toString()).firstOrNull;

MobileCallType? _decodeCallType(Object? value) => switch (value?.toString()) {
      'video' => MobileCallType.video,
      'audio' => MobileCallType.audio,
      _ => null,
    };
