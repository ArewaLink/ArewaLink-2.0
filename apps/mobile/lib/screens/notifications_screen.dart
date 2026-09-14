import 'package:flutter/material.dart';

import '../core/models/notification_models.dart';
import '../core/services/notification_route_resolver.dart';
import '../core/services/notification_service.dart';
import '../design_system/tokens.dart';
import 'contacts_screen.dart';
import 'direct_chat_screen.dart';
import 'sessions_screen.dart';

class NotificationsScreen extends StatefulWidget {
  final NotificationService? service;

  const NotificationsScreen({super.key, this.service});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late final NotificationService _service;

  @override
  void initState() {
    super.initState();
    _service = widget.service ?? NotificationService();
    _load();
  }

  Future<void> _load() async {
    await _service.loadNotifications();
    await _service.loadUnreadCount();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return AnimatedBuilder(
      animation: _service,
      builder: (context, _) {
        if (_service.isLoading && _service.notifications.isEmpty) {
          return _buildLoadingState(isDark);
        }

        if (_service.hasError && _service.notifications.isEmpty) {
          return _buildErrorState(context, isDark, _service.errorMessage ?? 'Unable to load notifications.');
        }

        if (_service.notifications.isEmpty) {
          return _buildEmptyState(context, isDark);
        }

        return Scaffold(
          backgroundColor: isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground,
          body: SafeArea(
            child: RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(ArewaSpacing.md),
                children: [
                  _buildHeader(isDark),
                  const SizedBox(height: ArewaSpacing.md),
                  ..._groupNotifications(_service.notifications).entries.map((entry) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: ArewaSpacing.md),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(left: 4, bottom: 8),
                            child: Text(
                              entry.key,
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                letterSpacing: 0.8,
                                color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                              ),
                            ),
                          ),
                          ...entry.value.map((notification) => _buildNotificationCard(notification, isDark)),
                        ],
                      ),
                    );
                  }),
                ],
              ),
            ),
          ),
          floatingActionButton: _service.notifications.isNotEmpty
              ? FloatingActionButton.extended(
                  onPressed: () async {
                    try {
                      await _service.markAllAsRead();
                    } catch (_) {
                      if (!mounted) return;
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Unable to mark all notifications as read.')),
                      );
                    }
                  },
                  backgroundColor: ArewaColors.primary600,
                  icon: const Icon(Icons.done_all_outlined),
                  label: const Text('Mark all read'),
                )
              : null,
        );
      },
    );
  }

  Widget _buildHeader(bool isDark) {
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Notifications',
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w800,
                  color: isDark ? ArewaColors.darkTextPrimary : ArewaColors.lightTextPrimary,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                '${_service.unreadCount} unread',
                style: TextStyle(
                  color: _service.unreadCount > 0 ? ArewaColors.primary500 : ArewaColors.darkTextSecondary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
        if (_service.unreadCount > 0)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: ArewaColors.primary600,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(
              _service.unreadCount.toString(),
              style: const TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.bold,
                fontSize: 12,
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildNotificationCard(MobileNotificationItem notification, bool isDark) {
    final isUnread = !notification.isRead;
    final actor = notification.actorName ?? 'ArewaLink';

    return InkWell(
      borderRadius: BorderRadius.circular(ArewaRadius.md),
      onTap: () async {
        final metadata = notification.metadata;
        if (metadata.isNotEmpty) {
          await NotificationRouteResolver.open(context, metadata);
        }
      },
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(ArewaSpacing.md),
        decoration: BoxDecoration(
          color: isDark ? ArewaColors.darkCard : ArewaColors.lightCard,
          borderRadius: BorderRadius.circular(ArewaRadius.md),
          border: Border.all(
            color: isUnread ? ArewaColors.primary500.withValues(alpha: 0.35) : (isDark ? ArewaColors.darkBorder : ArewaColors.lightBorder),
          ),
          boxShadow: isUnread
              ? [
                  BoxShadow(
                    color: ArewaColors.primary500.withValues(alpha: 0.08),
                    blurRadius: 12,
                    offset: const Offset(0, 4),
                  ),
                ]
              : null,
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: _categoryColor(notification.category.name).withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(
                _categoryIcon(notification.category.name),
                color: _categoryColor(notification.category.name),
                size: 20,
              ),
            ),
            const SizedBox(width: ArewaSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          notification.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontWeight: isUnread ? FontWeight.w800 : FontWeight.w600,
                            fontSize: 15,
                            color: isDark ? ArewaColors.darkTextPrimary : ArewaColors.lightTextPrimary,
                          ),
                        ),
                      ),
                      if (isUnread)
                        Container(
                          width: 8,
                          height: 8,
                          decoration: const BoxDecoration(
                            color: ArewaColors.primary500,
                            shape: BoxShape.circle,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    actor,
                    style: TextStyle(
                      fontSize: 12,
                      color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    notification.body,
                    style: TextStyle(
                      fontSize: 13,
                      color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Text(
                        _formatTimestamp(notification.createdAt),
                        style: TextStyle(
                          fontSize: 11,
                          color: isDark ? ArewaColors.darkTextMuted : ArewaColors.lightTextMuted,
                        ),
                      ),
                      const Spacer(),
                      if (!notification.isRead)
                        TextButton(
                          onPressed: () async {
                            try {
                              await _service.markAsRead(notification.id);
                            } catch (_) {
                              if (!mounted) return;
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(content: Text('Unable to mark this notification as read.')),
                              );
                            }
                          },
                          child: const Text('Mark read'),
                        ),
                      TextButton(
                        onPressed: () async {
                          try {
                            await _service.deleteNotification(notification.id);
                            if (mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(content: Text('Notification deleted')),
                              );
                            }
                          } catch (_) {
                            if (!mounted) return;
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Unable to delete notification.')),
                            );
                          }
                        },
                        child: const Text('Delete'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildEmptyState(BuildContext context, bool isDark) {
    return Scaffold(
      backgroundColor: isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground,
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(ArewaSpacing.xl),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.notifications_none_outlined, size: 60, color: ArewaColors.primary500),
              const SizedBox(height: ArewaSpacing.md),
              const Text('No notifications yet', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
              const SizedBox(height: 8),
              Text(
                'Your alerts will appear here when your network activity or messages create updates.',
                textAlign: TextAlign.center,
                style: TextStyle(color: isDark ? ArewaColors.darkTextSecondary : ArewaColors.lightTextSecondary),
              ),
              const SizedBox(height: ArewaSpacing.md),
              ElevatedButton(
                onPressed: _load,
                child: const Text('Refresh'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildErrorState(BuildContext context, bool isDark, String message) {
    return Scaffold(
      backgroundColor: isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground,
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(ArewaSpacing.xl),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, size: 52),
              const SizedBox(height: ArewaSpacing.md),
              Text(message, textAlign: TextAlign.center),
              const SizedBox(height: ArewaSpacing.md),
              ElevatedButton(
                onPressed: _load,
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildLoadingState(bool isDark) {
    return Scaffold(
      backgroundColor: isDark ? ArewaColors.darkBackground : ArewaColors.lightBackground,
      body: const Center(
        child: CircularProgressIndicator(),
      ),
    );
  }

  Map<String, List<MobileNotificationItem>> _groupNotifications(List<MobileNotificationItem> items) {
    final Map<String, List<MobileNotificationItem>> grouped = {'Today': <MobileNotificationItem>[], 'Earlier': <MobileNotificationItem>[]};
    for (final item in items) {
      final now = DateTime.now();
      final isToday = item.createdAt.day == now.day && item.createdAt.month == now.month && item.createdAt.year == now.year;
      grouped[isToday ? 'Today' : 'Earlier']!.add(item);
    }
    return grouped;
  }

  Color _categoryColor(String category) {
    switch (category.toLowerCase()) {
      case 'message':
        return ArewaColors.primary500;
      case 'connection':
        return ArewaColors.success;
      case 'call':
        return ArewaColors.accent500;
      case 'security':
        return ArewaColors.error;
      case 'status':
        return ArewaColors.warning;
      case 'system':
        return ArewaColors.warning;
      default:
        return ArewaColors.primary600;
    }
  }

  IconData _categoryIcon(String category) {
    switch (category.toLowerCase()) {
      case 'message':
        return Icons.chat_bubble_outline;
      case 'connection':
        return Icons.person_add_alt_1_outlined;
      case 'call':
        return Icons.call_outlined;
      case 'security':
        return Icons.security_outlined;
      case 'status':
        return Icons.auto_awesome_outlined;
      case 'system':
        return Icons.campaign_outlined;
      default:
        return Icons.notifications_none_outlined;
    }
  }

  String _formatTimestamp(DateTime value) {
    final now = DateTime.now();
    final diff = now.difference(value);
    if (diff.inMinutes < 1) {
      return 'just now';
    }
    if (diff.inHours < 1) {
      return '${diff.inMinutes}m ago';
    }
    if (diff.inDays < 1) {
      return '${diff.inHours}h ago';
    }
    return '${diff.inDays}d ago';
  }
}

Future<void> openNotificationDeepLink(BuildContext context, Map<String, dynamic>? metadata) async {
  final rawRoute = (metadata?['deepLink'] ?? metadata?['route'] ?? '').toString();
  final route = rawRoute.trim();
  if (route.isEmpty) {
    return;
  }

  if (route.startsWith('/chats/')) {
    final conversationId = route.replaceFirst('/chats/', '');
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

  if (route == '/contacts') {
    Navigator.push(context, MaterialPageRoute(builder: (_) => const ContactsScreen()));
    return;
  }

  if (route == '/settings/sessions') {
    Navigator.push(context, MaterialPageRoute(builder: (_) => const SessionsScreen()));
    return;
  }
}
