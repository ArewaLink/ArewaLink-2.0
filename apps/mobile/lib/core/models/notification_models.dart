enum MobileNotificationType {
  message,
  reply,
  reaction,
  mention,
  groupMessage,
  groupInvite,
  groupMemberJoined,
  groupAdminPromoted,
  connectionRequest,
  connectionAccepted,
  callIncoming,
  callMissed,
  statusReaction,
  statusReply,
  securityNewLogin,
  securityPasswordChanged,
  systemAnnouncement,
  unknown,
}

enum MobileNotificationCategory {
  all,
  message,
  group,
  mention,
  connection,
  call,
  status,
  security,
  system,
  unknown,
}

enum MobileNotificationPriority {
  critical,
  high,
  normal,
  low,
  unknown,
}

enum MobileNotificationDeliveryStatus {
  pending,
  processing,
  delivered,
  failed,
  skipped,
  unavailable,
  unknown,
}

class MobileNotificationItem {
  final String id;
  final String recipientId;
  final String? actorId;
  final MobileNotificationType type;
  final MobileNotificationCategory category;
  final MobileNotificationPriority priority;
  final String title;
  final String body;
  final Map<String, dynamic> metadata;
  final bool isRead;
  final DateTime? readAt;
  final DateTime createdAt;
  final DateTime? expiresAt;
  final MobileNotificationDeliveryStatus? deliveryStatus;
  final String? actorName;

  const MobileNotificationItem({
    required this.id,
    this.recipientId = '',
    this.actorId,
    this.type = MobileNotificationType.unknown,
    this.category = MobileNotificationCategory.unknown,
    this.priority = MobileNotificationPriority.unknown,
    required this.title,
    required this.body,
    this.metadata = const <String, dynamic>{},
    this.isRead = false,
    this.readAt,
    required this.createdAt,
    this.expiresAt,
    this.deliveryStatus,
    this.actorName,
  });

  static MobileNotificationType _parseType(dynamic raw) {
    final value = (raw ?? '').toString();
    switch (value) {
      case 'message':
        return MobileNotificationType.message;
      case 'reply':
        return MobileNotificationType.reply;
      case 'reaction':
        return MobileNotificationType.reaction;
      case 'mention':
        return MobileNotificationType.mention;
      case 'group_message':
        return MobileNotificationType.groupMessage;
      case 'group_invite':
        return MobileNotificationType.groupInvite;
      case 'group_member_joined':
        return MobileNotificationType.groupMemberJoined;
      case 'group_admin_promoted':
        return MobileNotificationType.groupAdminPromoted;
      case 'connection_request':
        return MobileNotificationType.connectionRequest;
      case 'connection_accepted':
        return MobileNotificationType.connectionAccepted;
      case 'call_incoming':
        return MobileNotificationType.callIncoming;
      case 'call_missed':
        return MobileNotificationType.callMissed;
      case 'status_reaction':
        return MobileNotificationType.statusReaction;
      case 'status_reply':
        return MobileNotificationType.statusReply;
      case 'security_new_login':
        return MobileNotificationType.securityNewLogin;
      case 'security_password_changed':
        return MobileNotificationType.securityPasswordChanged;
      case 'system_announcement':
        return MobileNotificationType.systemAnnouncement;
      default:
        return MobileNotificationType.unknown;
    }
  }

  static MobileNotificationCategory _parseCategory(dynamic raw) {
    final value = (raw ?? '').toString();
    switch (value) {
      case 'all':
        return MobileNotificationCategory.all;
      case 'message':
        return MobileNotificationCategory.message;
      case 'group':
        return MobileNotificationCategory.group;
      case 'mention':
        return MobileNotificationCategory.mention;
      case 'connection':
        return MobileNotificationCategory.connection;
      case 'call':
        return MobileNotificationCategory.call;
      case 'status':
        return MobileNotificationCategory.status;
      case 'security':
        return MobileNotificationCategory.security;
      case 'system':
        return MobileNotificationCategory.system;
      default:
        return MobileNotificationCategory.unknown;
    }
  }

  static MobileNotificationPriority _parsePriority(dynamic raw) {
    final value = (raw ?? '').toString();
    switch (value) {
      case 'critical':
        return MobileNotificationPriority.critical;
      case 'high':
        return MobileNotificationPriority.high;
      case 'normal':
        return MobileNotificationPriority.normal;
      case 'low':
        return MobileNotificationPriority.low;
      default:
        return MobileNotificationPriority.unknown;
    }
  }

  static MobileNotificationDeliveryStatus? _parseDeliveryStatus(dynamic raw) {
    final value = (raw ?? '').toString();
    switch (value) {
      case 'pending':
        return MobileNotificationDeliveryStatus.pending;
      case 'processing':
        return MobileNotificationDeliveryStatus.processing;
      case 'delivered':
        return MobileNotificationDeliveryStatus.delivered;
      case 'failed':
        return MobileNotificationDeliveryStatus.failed;
      case 'skipped':
        return MobileNotificationDeliveryStatus.skipped;
      case 'unavailable':
        return MobileNotificationDeliveryStatus.unavailable;
      default:
        return null;
    }
  }

  static DateTime? _parseDateTime(dynamic raw) {
    if (raw == null || raw.toString().isEmpty) return null;
    return DateTime.tryParse(raw.toString());
  }

  factory MobileNotificationItem.fromJson(Map<String, dynamic> json) {
    final metadata = json['metadata'];
    final parsedMetadata = metadata is Map ? Map<String, dynamic>.from(metadata) : <String, dynamic>{};

    return MobileNotificationItem(
      id: (json['id'] ?? '').toString(),
      recipientId: (json['recipientId'] ?? json['userId'] ?? '').toString(),
      actorId: json['actorId']?.toString(),
      type: _parseType(json['type']),
      category: _parseCategory(json['category']),
      priority: _parsePriority(json['priority']),
      title: (json['title'] ?? 'ArewaLink Notification').toString(),
      body: (json['body'] ?? '').toString(),
      metadata: parsedMetadata,
      isRead: json['isRead'] == true || json['read'] == true,
      readAt: _parseDateTime(json['readAt']),
      createdAt: _parseDateTime(json['createdAt']) ?? DateTime.now(),
      expiresAt: _parseDateTime(json['expiresAt']),
      deliveryStatus: _parseDeliveryStatus(json['deliveryStatus']),
      actorName: json['actorName']?.toString() ?? parsedMetadata['actorName']?.toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'recipientId': recipientId,
      'actorId': actorId,
      'type': type.name,
      'category': category.name,
      'priority': priority.name,
      'title': title,
      'body': body,
      'metadata': metadata,
      'isRead': isRead,
      'readAt': readAt?.toIso8601String(),
      'createdAt': createdAt.toIso8601String(),
      'expiresAt': expiresAt?.toIso8601String(),
      'deliveryStatus': deliveryStatus?.name,
      'actorName': actorName,
    };
  }
}

class MobileNotificationPreferences {
  final String userId;
  final bool messages;
  final bool groups;
  final bool mentions;
  final bool connections;
  final bool calls;
  final bool reactions;
  final bool security;
  final bool sound;
  final bool vibration;
  final bool messagePreviews;
  final bool quietHoursEnabled;
  final String quietHoursStart;
  final String quietHoursEnd;
  final String quietHoursTimezone;
  final String frequency;
  final Map<String, bool> deliveryChannels;
  final String updatedAt;

  const MobileNotificationPreferences({
    this.userId = '',
    this.messages = true,
    this.groups = true,
    this.mentions = true,
    this.connections = true,
    this.calls = true,
    this.reactions = true,
    this.security = true,
    this.sound = true,
    this.vibration = true,
    this.messagePreviews = true,
    this.quietHoursEnabled = false,
    this.quietHoursStart = '22:00',
    this.quietHoursEnd = '07:00',
    this.quietHoursTimezone = 'Africa/Lagos',
    this.frequency = 'immediate',
    this.deliveryChannels = const {'in_app': true, 'push': true},
    this.updatedAt = '',
  });

  factory MobileNotificationPreferences.defaults() => const MobileNotificationPreferences();

  factory MobileNotificationPreferences.fromJson(Map<String, dynamic> json) {
    final deliveryChannelsMap = json['deliveryChannels'];
    final parsedChannels = <String, bool>{};
    if (deliveryChannelsMap is Map) {
      for (final entry in deliveryChannelsMap.entries) {
        if (entry.key is String) {
          parsedChannels[entry.key.toString()] = entry.value == true;
        }
      }
    }

    return MobileNotificationPreferences(
      userId: (json['userId'] ?? '').toString(),
      messages: json['messages'] == false ? false : true,
      groups: json['groups'] == false ? false : true,
      mentions: json['mentions'] == false ? false : true,
      connections: json['connections'] == false ? false : true,
      calls: json['calls'] == false ? false : true,
      reactions: json['reactions'] == false ? false : true,
      security: json['security'] == false ? false : true,
      sound: json['sound'] == false ? false : true,
      vibration: json['vibration'] == false ? false : true,
      messagePreviews: json['messagePreviews'] == false ? false : true,
      quietHoursEnabled: json['quietHoursEnabled'] == true,
      quietHoursStart: (json['quietHoursStart'] ?? '22:00').toString(),
      quietHoursEnd: (json['quietHoursEnd'] ?? '07:00').toString(),
      quietHoursTimezone: (json['quietHoursTimezone'] ?? 'Africa/Lagos').toString(),
      frequency: (json['frequency'] ?? 'immediate').toString(),
      deliveryChannels: parsedChannels.isEmpty ? const {'in_app': true, 'push': true} : parsedChannels,
      updatedAt: (json['updatedAt'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'userId': userId,
      'messages': messages,
      'groups': groups,
      'mentions': mentions,
      'connections': connections,
      'calls': calls,
      'reactions': reactions,
      'security': security,
      'sound': sound,
      'vibration': vibration,
      'messagePreviews': messagePreviews,
      'quietHoursEnabled': quietHoursEnabled,
      'quietHoursStart': quietHoursStart,
      'quietHoursEnd': quietHoursEnd,
      'quietHoursTimezone': quietHoursTimezone,
      'frequency': frequency,
      'deliveryChannels': deliveryChannels,
      'updatedAt': updatedAt,
    };
  }

  MobileNotificationPreferences copyWith({
    String? userId,
    bool? messages,
    bool? groups,
    bool? mentions,
    bool? connections,
    bool? calls,
    bool? reactions,
    bool? security,
    bool? sound,
    bool? vibration,
    bool? messagePreviews,
    bool? quietHoursEnabled,
    String? quietHoursStart,
    String? quietHoursEnd,
    String? quietHoursTimezone,
    String? frequency,
    Map<String, bool>? deliveryChannels,
    String? updatedAt,
  }) {
    return MobileNotificationPreferences(
      userId: userId ?? this.userId,
      messages: messages ?? this.messages,
      groups: groups ?? this.groups,
      mentions: mentions ?? this.mentions,
      connections: connections ?? this.connections,
      calls: calls ?? this.calls,
      reactions: reactions ?? this.reactions,
      security: security ?? this.security,
      sound: sound ?? this.sound,
      vibration: vibration ?? this.vibration,
      messagePreviews: messagePreviews ?? this.messagePreviews,
      quietHoursEnabled: quietHoursEnabled ?? this.quietHoursEnabled,
      quietHoursStart: quietHoursStart ?? this.quietHoursStart,
      quietHoursEnd: quietHoursEnd ?? this.quietHoursEnd,
      quietHoursTimezone: quietHoursTimezone ?? this.quietHoursTimezone,
      frequency: frequency ?? this.frequency,
      deliveryChannels: deliveryChannels ?? this.deliveryChannels,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}

class PaginatedNotificationsResult {
  final List<MobileNotificationItem> notifications;
  final String? nextCursor;
  final int totalUnread;
  final bool hasMore;

  const PaginatedNotificationsResult({
    required this.notifications,
    this.nextCursor,
    required this.totalUnread,
    required this.hasMore,
  });

  factory PaginatedNotificationsResult.fromJson(Map<String, dynamic> json) {
    final rawNotifications = json['notifications'];
    final notificationsList = rawNotifications is List ? rawNotifications : const <dynamic>[];

    final totalUnreadValue = json['totalUnread'];

    return PaginatedNotificationsResult(
      notifications: notificationsList
          .whereType<Map>()
          .map((item) => MobileNotificationItem.fromJson(Map<String, dynamic>.from(item)))
          .toList(),
      nextCursor: json['nextCursor']?.toString(),
      totalUnread: totalUnreadValue is num ? totalUnreadValue.toInt() : 0,
      hasMore: json['hasMore'] == true,
    );
  }
}

enum NotificationCategoryFilter {
  all,
  message,
  group,
  mention,
  connection,
  call,
  status,
  security,
  system,
}
