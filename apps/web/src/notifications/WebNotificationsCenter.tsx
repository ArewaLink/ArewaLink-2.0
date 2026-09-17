import React, { useState, useEffect } from 'react';
import {
  Bell,
  CheckCheck,
  Trash2,
  Settings,
  ShieldAlert,
  MessageSquare,
  Users,
  UserPlus,
  Sparkles,
  ExternalLink,
  Moon,
  Filter,
  Check,
  Send,
  Smartphone,
  Info,
} from 'lucide-react';
import {
  Button,
  Badge,
  Card,
  Avatar,
  EmptyState,
} from '../../../../packages/design-system/src/index.ts';
import {
  Notification,
  NotificationCategory,
  NotificationPriority,
  NotificationType,
} from '../../../../packages/shared-types/src/index.ts';
import { WebNotificationPreferencesModal } from './WebNotificationPreferencesModal.tsx';
import { BrowserNotificationsService } from '../../../../src/lib/browserApi.ts';

interface WebNotificationsCenterProps {
  userId: string;
  onNavigate?: (deepLink: string) => void;
  onClose?: () => void;
  isDrawer?: boolean;
}

export const WebNotificationsCenter: React.FC<WebNotificationsCenterProps> = ({
  userId,
  onNavigate,
  onClose,
  isDrawer = false,
}) => {
  // Browser-safe: notifications fetched via API
  const notifService = BrowserNotificationsService.getInstance();
  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory>(NotificationCategory.ALL);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [quietHoursActive, setQuietHoursActive] = useState(false);
  const [activeDeviceTokensCount, setActiveDeviceTokensCount] = useState(0);

  const loadNotifications = async () => {
    if (!localStorage.getItem('arewalink_auth_tokens')) {
      setNotifications([]);
      setTotalUnread(0);
      setQuietHoursActive(false);
      return;
    }
    try {
      const result = await notifService.getNotifications(undefined, { category: selectedCategory });
      const preferences = await notifService.getPreferences(undefined);
      const data = result.data && typeof result.data === 'object' ? result.data : result;
      const loadedNotifications = Array.isArray(data.notifications) ? data.notifications : [];
      const deviceTokens = await notifService.getDeviceTokens(undefined);
      setNotifications(unreadOnly ? loadedNotifications.filter((notification: Notification) => !notification.isRead) : loadedNotifications);
      setTotalUnread(Number(data.totalUnread || loadedNotifications.filter((notification: Notification) => !notification.isRead).length));
      setQuietHoursActive(Boolean(preferences.quietHoursEnabled));
      setActiveDeviceTokensCount(Array.isArray(deviceTokens.data) ? deviceTokens.data.length : 0);
    } catch {
      setNotifications([]);
      setTotalUnread(0);
      setQuietHoursActive(false);
      setActiveDeviceTokensCount(0);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [userId, selectedCategory, unreadOnly]);

  const handleMarkAsRead = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    void notifService.markAsRead(undefined, id).finally(() => void loadNotifications());
  };

  const handleMarkAllAsRead = () => {
    void notifService.markAllAsRead(undefined, selectedCategory).finally(() => void loadNotifications());
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    void notifService.deleteNotification(undefined, id).finally(() => void loadNotifications());
  };

  const handleItemClick = (notif: Notification) => {
    if (!notif.isRead) {
      handleMarkAsRead(notif.id);
    }
    if (notif.metadata?.deepLink && onNavigate) {
      onNavigate(notif.metadata.deepLink);
    }
  };

  const getCategoryIcon = (type: NotificationType, category: NotificationCategory) => {
    switch (type) {
      case NotificationType.SECURITY_NEW_LOGIN:
      case NotificationType.SECURITY_PASSWORD_CHANGED:
        return <ShieldAlert className="w-4 h-4 text-[#E76F51]" />;
      case NotificationType.REACTION:
        return <span className="text-sm">👍</span>;
      case NotificationType.CONNECTION_REQUEST:
      case NotificationType.CONNECTION_ACCEPTED:
        return <UserPlus className="w-4 h-4 text-[#D4AF37]" />;
      case NotificationType.GROUP_INVITE:
      case NotificationType.GROUP_MEMBER_JOINED:
        return <Users className="w-4 h-4 text-[#419E70]" />;
      case NotificationType.SYSTEM_ANNOUNCEMENT:
        return <Sparkles className="w-4 h-4 text-[#D4AF37]" />;
      default:
        return <MessageSquare className="w-4 h-4 text-[#10B981]" />;
    }
  };

  const getPriorityBadge = (priority: NotificationPriority) => {
    switch (priority) {
      case NotificationPriority.CRITICAL:
        return (
          <Badge variant="error" size="sm" className="font-mono font-bold tracking-wider">
            CRITICAL
          </Badge>
        );
      case NotificationPriority.HIGH:
        return (
          <Badge variant="warning" size="sm">
            HIGH
          </Badge>
        );
      case NotificationPriority.LOW:
        return (
          <Badge variant="neutral" size="sm">
            INFO
          </Badge>
        );
      default:
        return null;
    }
  };

  const formatTimestamp = (isoString: string) => {
    const diff = Math.max(0, Date.now() - new Date(isoString).getTime());
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  // Quick Dispatch Simulation for Demo / Verification
  const simulateNotification = async (scenario: 'message' | 'reaction' | 'security' | 'connection') => {
    const dispatch = {
      message: {
        type: NotificationType.MESSAGE,
        category: NotificationCategory.MESSAGE,
        title: 'Abubakar Sadiq',
        body: 'Muna shirin fara sabon taron karfe biyu!',
        actorId: 'a2222222-2222-4222-8222-222222222222',
        actorName: 'Abubakar Sadiq',
        conversationId: 'conv_demo_sample',
        deepLink: '/chats/conv_demo_sample',
      },
      reaction: {
        type: NotificationType.REACTION,
        category: NotificationCategory.MESSAGE,
        priority: NotificationPriority.LOW,
        title: 'Abubakar Sadiq reacted to your message',
        body: 'Abubakar Sadiq reacted with 🔥: "Awesome progress on the engine..."',
        actorId: 'a2222222-2222-4222-8222-222222222222',
        actorName: 'Abubakar Sadiq',
        conversationId: 'conv_demo_sample',
        deepLink: '/chats/conv_demo_sample',
      },
      security: {
        type: NotificationType.SECURITY_NEW_LOGIN,
        category: NotificationCategory.SECURITY,
        priority: NotificationPriority.CRITICAL,
        title: 'Security Alert: New Sign-In Detected',
        body: 'A new session was authenticated for your account from Firefox on MacOS near Abuja, Nigeria.',
        deepLink: '/settings/sessions',
      },
      connection: {
        type: NotificationType.CONNECTION_REQUEST,
        category: NotificationCategory.CONNECTION,
        priority: NotificationPriority.HIGH,
        title: 'New Connection Request',
        body: 'Fatima Bello (@fatima_bello) wants to connect with you on ArewaLink.',
        actorId: 'a3333333-3333-4333-8333-333333333333',
        actorName: 'Fatima Bello',
        actorHandle: 'fatima_bello',
        deepLink: '/contacts',
      },
    }[scenario];
    switch (scenario) {
      default:
        await notifService.dispatchNotification(undefined, dispatch);
        break;
    }
    void loadNotifications();
  };

  return (
    <div className={`flex flex-col h-full bg-[#0F1411] ${isDrawer ? 'w-full max-w-md' : 'w-full'}`}>
      {/* Header */}
      <div className="p-4 border-b border-[#24322B] bg-[#161E1A] shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="relative p-2 rounded-xl bg-[#0F5A38]/30 border border-[#0F5A38]/60 text-[#D4AF37]">
              <Bell className="w-5 h-5" />
              {totalUnread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#D4AF37] text-[#0F1411] text-[10px] font-bold flex items-center justify-center">
                  {totalUnread}
                </span>
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                Alert Center
                {totalUnread > 0 && (
                  <span className="text-[11px] font-normal text-[#9AAFA5]">
                    ({totalUnread} unread)
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-[#9AAFA5]">
                Realtime notifications, alerts & device tokens
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowPreferencesModal(true)}
              leftIcon={<Settings className="w-3.5 h-3.5" />}
              className="!text-xs text-[#9AAFA5] hover:text-white"
            >
              Preferences
            </Button>
            {onClose && (
              <button
                onClick={onClose}
                className="p-1 rounded text-[#9AAFA5] hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Quiet Hours Banner */}
        {quietHoursActive && (
          <div className="mb-3 flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#1B2720] border border-[#2B4235] text-[11px] text-[#9AAFA5]">
            <div className="flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Quiet hours enabled (push alerts silenced during bedtime)</span>
            </div>
            <span className="text-[#D4AF37] font-semibold text-[10px]">ACTIVE</span>
          </div>
        )}

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: NotificationCategory.ALL, label: 'All' },
            { id: NotificationCategory.MESSAGE, label: 'Messages' },
            { id: NotificationCategory.GROUP, label: 'Groups' },
            { id: NotificationCategory.CONNECTION, label: 'Contacts' },
            { id: NotificationCategory.SECURITY, label: 'Security' },
            { id: NotificationCategory.SYSTEM, label: 'System' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-[#0F5A38] text-white border border-[#D4AF37]/40'
                  : 'text-[#9AAFA5] hover:text-white hover:bg-[#1E2823]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Action Toolbar: Unread Toggle & Mark All Read */}
        <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#24322B] text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-[#9AAFA5] hover:text-white">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded border-[#24322B] bg-[#0F1411] text-[#0F5A38] focus:ring-0 focus:outline-none"
            />
            <span>Unread only</span>
          </label>

          {totalUnread > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="flex items-center gap-1 text-[11px] text-[#D4AF37] hover:underline"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all as read</span>
            </button>
          )}
        </div>
      </div>

      {/* Notifications List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {notifications.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-12 h-12 rounded-full bg-[#161E1A] border border-[#24322B] flex items-center justify-center mx-auto text-[#9AAFA5] mb-3">
              <Bell className="w-6 h-6" />
            </div>
            <div className="text-sm font-semibold text-white">No notifications found</div>
            <p className="text-xs text-[#9AAFA5] mt-1 max-w-xs mx-auto">
              {unreadOnly
                ? 'All caught up! You have no unread notifications in this category.'
                : 'You do not have any notifications in this category yet.'}
            </p>
          </div>
        ) : (
          notifications.map((notif) => {
            const isUnread = !notif.isRead;
            return (
              <div
                key={notif.id}
                onClick={() => handleItemClick(notif)}
                className={`group relative p-3 rounded-xl border transition-all cursor-pointer ${
                  isUnread
                    ? 'bg-[#161E1A] border-[#0F5A38]/70 hover:border-[#10B981]'
                    : 'bg-[#0F1411] border-[#24322B] hover:border-[#314238] opacity-80 hover:opacity-100'
                }`}
              >
                {/* Unread indicator dot */}
                {isUnread && (
                  <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-[#D4AF37] shadow" />
                )}

                <div className="flex items-start gap-3">
                  {/* Category / Actor Icon */}
                  <div className="p-2 rounded-lg bg-[#0F1411] border border-[#24322B] shrink-0 mt-0.5">
                    {getCategoryIcon(notif.type, notif.category)}
                  </div>

                  <div className="flex-1 min-w-0 pr-6">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-xs font-bold text-white truncate">
                        {notif.title}
                      </span>
                      {getPriorityBadge(notif.priority)}
                      <span className="text-[10px] text-[#9AAFA5] font-mono ml-auto">
                        {formatTimestamp(notif.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs text-[#D2E8DD] line-clamp-2 mb-2 leading-relaxed">
                      {notif.body}
                    </p>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-between pt-1 border-t border-[#24322B]/40 text-[11px]">
                      <span className="text-[10px] font-mono text-[#9AAFA5] uppercase tracking-wider">
                        {notif.category}
                      </span>

                      <div className="flex items-center gap-3">
                        {isUnread && (
                          <button
                            onClick={(e) => handleMarkAsRead(notif.id, e)}
                            className="text-[#D4AF37] hover:underline flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            <span>Mark read</span>
                          </button>
                        )}
                        <button
                          onClick={(e) => handleDelete(notif.id, e)}
                          className="text-[#9AAFA5] hover:text-[#E76F51] transition-colors p-1"
                          title="Delete notification"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        {notif.metadata?.deepLink && (
                          <span className="text-[#9AAFA5] group-hover:text-white flex items-center gap-0.5">
                            <ExternalLink className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Simulation Bar (For Interactive Verification) */}
      <div className="p-3 border-t border-[#24322B] bg-[#161E1A] shrink-0 text-xs">
        <div className="text-[10px] uppercase font-semibold text-[#D4AF37] tracking-wider mb-2 flex items-center gap-1">
          <Sparkles className="w-3 h-3" />
          <span>Simulate Incoming Alert</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          <button
            onClick={() => simulateNotification('message')}
            className="px-2 py-1 rounded bg-[#0F1411] border border-[#24322B] text-[11px] text-white hover:border-[#0F5A38] text-center"
          >
            + Message
          </button>
          <button
            onClick={() => simulateNotification('reaction')}
            className="px-2 py-1 rounded bg-[#0F1411] border border-[#24322B] text-[11px] text-white hover:border-[#0F5A38] text-center"
          >
            + Reaction 👍
          </button>
          <button
            onClick={() => simulateNotification('connection')}
            className="px-2 py-1 rounded bg-[#0F1411] border border-[#24322B] text-[11px] text-white hover:border-[#0F5A38] text-center"
          >
            + Connection
          </button>
          <button
            onClick={() => simulateNotification('security')}
            className="px-2 py-1 rounded bg-[#2D1610] border border-[#E76F51]/40 text-[11px] text-[#F4A261] hover:border-[#E76F51] text-center font-semibold"
          >
            + Security 🚨
          </button>
        </div>
      </div>

      {/* Preferences Modal */}
      <WebNotificationPreferencesModal
        isOpen={showPreferencesModal}
        onClose={() => {
          setShowPreferencesModal(false);
          loadNotifications();
        }}
        userId={userId}
        onUpdated={() => loadNotifications()}
      />
    </div>
  );
};
