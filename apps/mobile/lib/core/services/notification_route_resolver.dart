import 'package:flutter/material.dart';

import '../../screens/contacts_screen.dart';
import '../../screens/direct_chat_screen.dart';
import '../../screens/sessions_screen.dart';

class NotificationRouteTarget {
  final String route;
  final Map<String, String> params;

  const NotificationRouteTarget({
    required this.route,
    this.params = const <String, String>{},
  });
}

class NotificationRouteResolver {
  static NotificationRouteTarget? resolve(Map<String, dynamic>? metadata) {
    final routeValue = ((metadata?['deepLink'] ?? metadata?['route']) ?? '').toString().trim();
    if (routeValue.isEmpty) {
      return null;
    }

    if (routeValue.startsWith('/chats/')) {
      final conversationId = routeValue.replaceFirst('/chats/', '').trim();
      if (conversationId.isEmpty) {
        return null;
      }
      return NotificationRouteTarget(
        route: '/chats/:conversationId',
        params: {'conversationId': conversationId},
      );
    }

    if (routeValue == '/contacts') {
      return const NotificationRouteTarget(route: '/contacts');
    }

    if (routeValue == '/settings/sessions') {
      return const NotificationRouteTarget(route: '/settings/sessions');
    }

    return null;
  }

  static Future<void> open(BuildContext context, Map<String, dynamic>? metadata) async {
    final target = resolve(metadata);
    if (target == null) {
      return;
    }

    if (target.route == '/chats/:conversationId') {
      final conversationId = target.params['conversationId'] ?? '';
      if (conversationId.isEmpty) return;
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => DirectChatScreen(
            conversationId: conversationId,
            participantUserId: 'unknown-user',
            participantName: 'ArewaLink contact',
            participantHandle: '@contact',
          ),
        ),
      );
      return;
    }

    if (target.route == '/contacts') {
      Navigator.push(context, MaterialPageRoute(builder: (_) => const ContactsScreen()));
      return;
    }

    if (target.route == '/settings/sessions') {
      Navigator.push(context, MaterialPageRoute(builder: (_) => const SessionsScreen()));
    }
  }
}
