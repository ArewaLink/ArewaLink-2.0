import 'dart:async';

import 'package:flutter/widgets.dart';

/// Coordinates foreground/background presence without owning transport details.
/// A future realtime client can provide the callbacks without changing screens.
class PresenceLifecycleCoordinator with WidgetsBindingObserver {
  final Future<void> Function() onResume;
  final Future<void> Function() onPause;
  final Duration heartbeatInterval;
  Timer? _heartbeatTimer;
  bool _active = false;

  PresenceLifecycleCoordinator({
    required this.onResume,
    required this.onPause,
    this.heartbeatInterval = const Duration(seconds: 30),
  });

  void attach() {
    WidgetsBinding.instance.addObserver(this);
  }

  void detach() {
    WidgetsBinding.instance.removeObserver(this);
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _active = true;
      _heartbeatTimer?.cancel();
      _heartbeatTimer = Timer.periodic(heartbeatInterval, (_) => onResume());
      onResume();
    } else if (state == AppLifecycleState.paused || state == AppLifecycleState.detached) {
      _active = false;
      _heartbeatTimer?.cancel();
      _heartbeatTimer = null;
      onPause();
    }
  }

  bool get isActive => _active;
}
