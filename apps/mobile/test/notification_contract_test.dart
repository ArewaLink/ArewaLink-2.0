import 'package:flutter_test/flutter_test.dart';

import 'package:arewalink_mobile/core/models/notification_models.dart';
import 'package:arewalink_mobile/core/services/notification_route_resolver.dart';

void main() {
  group('notification model contract', () {
    test('parses notification payload and metadata from backend shape', () {
      final json = <String, dynamic>{
        'id': 'n_123',
        'recipientId': 'u_1',
        'actorId': 'u_2',
        'type': 'mention',
        'category': 'message',
        'priority': 'high',
        'title': 'New mention',
        'body': 'Amina mentioned you in chat',
        'metadata': {
          'conversationId': 'c_42',
          'messageId': 'm_99',
          'actorName': 'Amina',
          'route': '/chats/c_42',
          'deepLink': '/chats/c_42',
        },
        'isRead': false,
        'readAt': null,
        'createdAt': '2026-09-13T10:00:00Z',
        'deliveryStatus': 'delivered',
      };

      final item = MobileNotificationItem.fromJson(json);

      expect(item.id, 'n_123');
      expect(item.recipientId, 'u_1');
      expect(item.type, MobileNotificationType.mention);
      expect(item.category, MobileNotificationCategory.message);
      expect(item.priority, MobileNotificationPriority.high);
      expect(item.metadata['conversationId'], 'c_42');
      expect(item.metadata['deepLink'], '/chats/c_42');
      expect(item.createdAt.isUtc, isTrue);
      expect(item.deliveryStatus, MobileNotificationDeliveryStatus.delivered);
    });

    test('unknown enum values do not crash and resolve to safe enums', () {
      final item = MobileNotificationItem.fromJson({
        'id': 'n_2',
        'title': 'Unknown',
        'body': 'Body',
        'category': 'mystery',
        'type': 'mystery-type',
        'priority': 'urgent',
        'createdAt': '2026-09-13T08:30:00Z',
      });

      expect(item.category, MobileNotificationCategory.unknown);
      expect(item.type, MobileNotificationType.unknown);
      expect(item.priority, MobileNotificationPriority.unknown);
    });

    test('pagination and unread count map from backend envelope', () {
      final envelope = <String, dynamic>{
        'notifications': [
          {
            'id': 'n_1',
            'title': 'Hi',
            'body': 'Hello',
            'category': 'message',
            'type': 'message',
            'isRead': true,
            'createdAt': '2026-09-13T09:00:00Z',
          },
        ],
        'nextCursor': 'cursor-2',
        'totalUnread': 3,
        'hasMore': true,
      };

      final result = PaginatedNotificationsResult.fromJson(envelope);

      expect(result.notifications.length, 1);
      expect(result.notifications.single.isRead, isTrue);
      expect(result.totalUnread, 3);
      expect(result.hasMore, isTrue);
      expect(result.nextCursor, 'cursor-2');
    });

    test('notification preferences parse backend keys', () {
      final prefs = MobileNotificationPreferences.fromJson({
        'userId': 'u_123',
        'messages': true,
        'groups': false,
        'mentions': true,
        'connections': true,
        'calls': false,
        'reactions': true,
        'security': true,
        'sound': true,
        'vibration': false,
        'messagePreviews': true,
        'quietHoursEnabled': true,
        'quietHoursStart': '22:00',
        'quietHoursEnd': '07:00',
        'quietHoursTimezone': 'Africa/Lagos',
        'frequency': 'reduced',
        'deliveryChannels': {
          'in_app': true,
          'push': false,
        },
        'updatedAt': '2026-09-13T11:00:00Z',
      });

      expect(prefs.userId, 'u_123');
      expect(prefs.groups, isFalse);
      expect(prefs.calls, isFalse);
      expect(prefs.quietHoursEnabled, isTrue);
      expect(prefs.deliveryChannels['push'], isFalse);
      expect(prefs.frequency, 'reduced');
    });
  });

  group('route resolver', () {
    test('supports known notification deep links', () {
      final target = NotificationRouteResolver.resolve({'route': '/chats/chat_42'});
      expect(target, isNotNull);
      expect(target!.route, '/chats/:conversationId');
      expect(target.params['conversationId'], 'chat_42');
    });

    test('rejects unsupported routes without crashing', () {
      final target = NotificationRouteResolver.resolve({'route': '/unknown/path'});
      expect(target, isNull);
    });
  });
}
