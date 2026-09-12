import React, { useState, useEffect } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Moon,
  MessageSquare,
  Users,
  UserPlus,
  ShieldAlert,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import {
  Notification,
  NotificationCategory,
  NotificationPriority,
  NotificationType,
} from '../../../../packages/shared-types/src/index.ts';
import { BrowserNotificationsService as NotificationsService } from '../../../../src/lib/browserApi.ts';

interface MobileNotificationsViewProps {
  userId: string;
  onNavigate?: (deepLink: string) => void;
}

export const MobileNotificationsView: React.FC<MobileNotificationsViewProps> = ({
  userId,
  onNavigate,
}) => {
  const notifService = NotificationsService.getInstance();
  const [selectedCategory, setSelectedCategory] = useState<NotificationCategory>(NotificationCategory.ALL);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [quietHoursActive, setQuietHoursActive] = useState(false);

  const loadNotifications = async () => {
    try {
      const [notificationsResult, preferencesResult] = await Promise.all([
        notifService.getNotifications(undefined, {
          category: selectedCategory,
        }),
        notifService.getPreferences(undefined),
      ]);

      const notificationsData = notificationsResult.data || notificationsResult;
      const preferencesData = preferencesResult.data || preferencesResult;

      setNotifications(notificationsData.notifications || []);
      setTotalUnread(notificationsData.totalUnread || 0);
      setQuietHoursActive(Boolean(preferencesData?.quietHoursEnabled));
    } catch {
      setNotifications([]);
      setTotalUnread(0);
      setQuietHoursActive(false);
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, [selectedCategory]);

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    await notifService.markAsRead(undefined, id);
    await loadNotifications();
  };

  const handleMarkAllAsRead = async () => {
    await notifService.markAllAsRead(undefined, selectedCategory);
    await loadNotifications();
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await notifService.deleteNotification(undefined, id);
    await loadNotifications();
  };

  const handleItemClick = (notif: Notification) => {
    if (!notif.isRead) {
      handleMarkAsRead(notif.id);
    }
    if (notif.metadata?.deepLink && onNavigate) {
      onNavigate(notif.metadata.deepLink);
    }
  };

  const formatTime = (isoString: string) => {
    const diff = Math.max(0, Date.now() - new Date(isoString).getTime());
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}d`;
  };

  return (
    <div className="flex flex-col h-full bg-[#0F1411] text-[#F0F4F2]">
      {/* Category Chips */}
      <div className="px-3 py-2 border-b border-[#24322B] flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0 bg-[#161E1A]">
        {[
          { id: NotificationCategory.ALL, label: 'All' },
          { id: NotificationCategory.MESSAGE, label: 'Messages' },
          { id: NotificationCategory.CONNECTION, label: 'Contacts' },
          { id: NotificationCategory.GROUP, label: 'Groups' },
          { id: NotificationCategory.SECURITY, label: 'Security' },
        ].map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
              selectedCategory === cat.id
                ? 'bg-[#0F5A38] text-white border border-[#D4AF37]/50'
                : 'bg-[#0F1411] text-[#9AAFA5] border border-[#24322B]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Quiet Hours Notice */}
      {quietHoursActive && (
        <div className="mx-3 mt-2 px-3 py-1.5 rounded-lg bg-[#1B2720] border border-[#2B4235] text-[10px] text-[#9AAFA5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5">
            <Moon className="w-3 h-3 text-[#D4AF37]" />
            <span>Quiet Hours: Push alerts silenced</span>
          </div>
          <span className="text-[#D4AF37] font-bold">ON</span>
        </div>
      )}

      {/* Subheader: Unread Count + Mark All Read */}
      <div className="px-3 py-2 flex items-center justify-between text-[11px] text-[#9AAFA5] shrink-0">
        <span>{totalUnread > 0 ? `${totalUnread} unread notifications` : 'All alerts read'}</span>
        {totalUnread > 0 && (
          <button
            onClick={handleMarkAllAsRead}
            className="text-[#D4AF37] hover:underline flex items-center gap-1 font-semibold"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {/* Notification Cards */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2">
        {notifications.length === 0 ? (
          <div className="py-16 text-center">
            <div className="w-10 h-10 rounded-full bg-[#161E1A] border border-[#24322B] flex items-center justify-center mx-auto text-[#9AAFA5] mb-2">
              <Bell className="w-5 h-5" />
            </div>
            <div className="text-xs font-semibold text-white">No notifications yet</div>
            <p className="text-[10px] text-[#9AAFA5] mt-0.5">
              Incoming direct messages, mentions, and security alerts will appear here.
            </p>
          </div>
        ) : (
          notifications.map((notif) => {
            const isUnread = !notif.isRead;
            return (
              <div
                key={notif.id}
                onClick={() => handleItemClick(notif)}
                role="button"
                tabIndex={0}
                aria-label={`Open notification: ${notif.title}`}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleItemClick(notif);
                  }
                }}
                className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                  isUnread
                    ? 'bg-[#161E1A] border-[#0F5A38] shadow-sm'
                    : 'bg-[#0F1411] border-[#24322B] opacity-85'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="p-1.5 rounded-lg bg-[#0F1411] border border-[#24322B] text-xs shrink-0 mt-0.5">
                    {notif.type.startsWith('security') ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-[#E76F51]" />
                    ) : notif.type === NotificationType.REACTION ? (
                      <span>👍</span>
                    ) : notif.type.startsWith('connection') ? (
                      <UserPlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                    ) : notif.type.startsWith('group') ? (
                      <Users className="w-3.5 h-3.5 text-[#419E70]" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-[11px] font-bold text-white truncate">
                        {notif.title}
                      </span>
                      <span className="text-[9px] font-mono text-[#9AAFA5] shrink-0 ml-1">
                        {formatTime(notif.createdAt)}
                      </span>
                    </div>

                    <p className="text-[10px] text-[#D2E8DD] line-clamp-2 leading-relaxed mb-1.5">
                      {notif.body}
                    </p>

                    <div className="flex items-center justify-between pt-1 border-t border-[#24322B]/50 text-[9px]">
                      <span className="font-mono text-[#9AAFA5] uppercase">{notif.category}</span>
                      <div className="flex items-center gap-2">
                        {isUnread && (
                          <button
                            onClick={(e) => handleMarkAsRead(notif.id, e)}
                            className="text-[#D4AF37] font-medium hover:underline flex items-center gap-0.5"
                          >
                            <Check className="w-2.5 h-2.5" />
                            <span>Read</span>
                          </button>
                        )}
                        <button
                          onClick={(e) => handleDelete(notif.id, e)}
                          aria-label={`Delete notification: ${notif.title}`}
                          className="text-[#9AAFA5] hover:text-[#E76F51]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
