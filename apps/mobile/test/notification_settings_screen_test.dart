import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:arewalink_mobile/core/models/notification_models.dart';
import 'package:arewalink_mobile/core/services/notification_service.dart';
import 'package:arewalink_mobile/screens/notification_settings_screen.dart';

class _SuccessfulNotificationService extends NotificationService {
  _SuccessfulNotificationService() : super();

  @override
  Future<void> loadPreferences() async {
    return;
  }

  @override
  MobileNotificationPreferences get preferences => const MobileNotificationPreferences(
        userId: 'test-user',
        messages: true,
        groups: true,
        mentions: true,
        connections: true,
        calls: true,
        reactions: true,
        security: true,
        sound: true,
        vibration: true,
        messagePreviews: true,
        quietHoursEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        quietHoursTimezone: 'Africa/Lagos',
        frequency: 'immediate',
        deliveryChannels: {'in_app': true, 'push': true},
        updatedAt: '2026-01-01T00:00:00Z',
      );

  @override
  Future<void> updatePreferences(MobileNotificationPreferences preferences) async {
    return;
  }
}

void main() {
  testWidgets('notification settings screen shows core controls', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: NotificationSettingsScreen(
          service: _SuccessfulNotificationService(),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Notification Settings'), findsOneWidget);
    expect(find.text('Messages'), findsOneWidget);
    expect(find.widgetWithText(SwitchListTile, 'Quiet Hours'), findsOneWidget);
  });
}
