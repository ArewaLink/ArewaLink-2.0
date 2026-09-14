import 'package:flutter/foundation.dart';

import '../models/notification_models.dart';
import 'mobile_api_client.dart';

class NotificationService extends ChangeNotifier {
  final MobileApiClient apiClient;

  NotificationService({MobileApiClient? apiClient})
      : apiClient = apiClient ?? MobileApiClient();

  bool _isLoading = false;
  bool get isLoading => _isLoading;

  bool _hasError = false;
  bool get hasError => _hasError;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  List<MobileNotificationItem> _notifications = const [];
  List<MobileNotificationItem> get notifications => _notifications;

  int _unreadCount = 0;
  int get unreadCount => _unreadCount;

  MobileNotificationPreferences _preferences = MobileNotificationPreferences.defaults();
  MobileNotificationPreferences get preferences => _preferences;

  Map<String, List<String>> _categories = const <String, List<String>>{};
  List<String> get categories => _categories.keys.toList();

  Map<String, dynamic> _decodeEnvelope(Map<String, dynamic> response) {
    final dynamic rawData = response['data'];
    if (rawData is Map) {
      return Map<String, dynamic>.from(rawData);
    }
    return response;
  }

  Future<void> loadNotifications({String? category, bool unreadOnly = false}) async {
    _isLoading = true;
    _hasError = false;
    _errorMessage = null;
    notifyListeners();

    try {
      final queryParams = <String, String?>{
        if (category != null && category != 'all') 'category': category,
        if (unreadOnly) 'unreadOnly': 'true',
      };

      final response = await apiClient.get('/notifications', queryParams: queryParams);
      final data = _decodeEnvelope(response);
      final result = PaginatedNotificationsResult.fromJson(data);
      _notifications = result.notifications;
      _unreadCount = result.totalUnread;
    } on MobileApiException catch (error) {
      _notifications = const [];
      _unreadCount = 0;
      _hasError = true;
      _errorMessage = error.message;
    } catch (_) {
      _notifications = const [];
      _unreadCount = 0;
      _hasError = true;
      _errorMessage = 'Unable to load notifications.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<int> loadUnreadCount() async {
    try {
      final response = await apiClient.get('/notifications/unread-count');
      final data = _decodeEnvelope(response);
      final unreadValue = data['unreadCount'];
      final unreadCount = unreadValue is num ? unreadValue.toInt() : 0;
      _unreadCount = unreadCount;
      _hasError = false;
      _errorMessage = null;
      notifyListeners();
      return unreadCount;
    } on MobileApiException {
      return _unreadCount;
    } catch (_) {
      return _unreadCount;
    }
  }

  Future<List<String>> loadCategories() async {
    try {
      final response = await apiClient.get('/notifications/categories');
      final data = _decodeEnvelope(response);
      final rawCategories = data['categories'] ?? data['data'] ?? data;
      if (rawCategories is List) {
        final values = rawCategories
            .whereType<Map>()
            .map((entry) => (entry['value'] ?? entry['name'] ?? '').toString())
            .where((value) => value.isNotEmpty)
            .toList();
        _categories = {'all': values};
        return values;
      }
      return const <String>[];
    } catch (_) {
      return const <String>[];
    }
  }

  Future<void> loadPreferences() async {
    _hasError = false;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await apiClient.get('/notification-preferences');
      final data = _decodeEnvelope(response);
      _preferences = MobileNotificationPreferences.fromJson(data);
    } on MobileApiException catch (error) {
      _preferences = MobileNotificationPreferences.defaults();
      _hasError = true;
      _errorMessage = error.message;
    } catch (_) {
      _preferences = MobileNotificationPreferences.defaults();
      _hasError = true;
      _errorMessage = 'Unable to load notification preferences.';
    }
    notifyListeners();
  }

  Future<void> updatePreferences(MobileNotificationPreferences preferences) async {
    _hasError = false;
    _errorMessage = null;
    notifyListeners();

    try {
      final response = await apiClient.patch(
        '/notification-preferences',
        body: preferences.toJson(),
      );
      final data = _decodeEnvelope(response);
      _preferences = MobileNotificationPreferences.fromJson(data);
    } on MobileApiException catch (error) {
      _hasError = true;
      _errorMessage = error.message;
      rethrow;
    } catch (_) {
      _hasError = true;
      _errorMessage = 'Unable to save notification preferences.';
      rethrow;
    }
    notifyListeners();
  }

  Future<void> markAsRead(String notificationId) async {
    try {
      final response = await apiClient.patch('/notifications/$notificationId/read');
      final data = _decodeEnvelope(response);
      final unreadValue = data['unreadCount'];
      if (unreadValue is int) {
        _unreadCount = unreadValue;
      }
      final notificationEntry = data['notification'];
      if (notificationEntry is Map) {
        final index = _notifications.indexWhere((item) => item.id == notificationId);
        if (index >= 0) {
          _notifications[index] = MobileNotificationItem.fromJson(Map<String, dynamic>.from(notificationEntry));
        }
      }
      notifyListeners();
    } on MobileApiException {
      rethrow;
    } catch (_) {
      rethrow;
    }
  }

  Future<void> markAllAsRead() async {
    try {
      final response = await apiClient.post('/notifications/read-all');
      final data = _decodeEnvelope(response);
      final unreadValue = data['unreadCount'];
      if (unreadValue is num) {
        _unreadCount = unreadValue.toInt();
      }
      for (var i = 0; i < _notifications.length; i++) {
        _notifications[i] = MobileNotificationItem(
          id: _notifications[i].id,
          recipientId: _notifications[i].recipientId,
          actorId: _notifications[i].actorId,
          type: _notifications[i].type,
          category: _notifications[i].category,
          priority: _notifications[i].priority,
          title: _notifications[i].title,
          body: _notifications[i].body,
          metadata: _notifications[i].metadata,
          isRead: true,
          readAt: DateTime.now(),
          createdAt: _notifications[i].createdAt,
          expiresAt: _notifications[i].expiresAt,
          deliveryStatus: _notifications[i].deliveryStatus,
          actorName: _notifications[i].actorName,
        );
      }
      notifyListeners();
    } on MobileApiException {
      rethrow;
    } catch (_) {
      rethrow;
    }
  }

  Future<void> deleteNotification(String notificationId) async {
    try {
      final response = await apiClient.delete('/notifications/$notificationId');
      final data = _decodeEnvelope(response);
      final unreadValue = data['unreadCount'];
      if (unreadValue is int) {
        _unreadCount = unreadValue;
      }
      _notifications.removeWhere((item) => item.id == notificationId);
      notifyListeners();
    } on MobileApiException {
      rethrow;
    } catch (_) {
      rethrow;
    }
  }
}
