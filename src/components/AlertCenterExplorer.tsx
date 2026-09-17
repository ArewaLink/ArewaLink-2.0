import React, { useState, useEffect } from 'react';
import {
  Bell,
  CheckCircle2,
  Sliders,
  Smartphone,
  ShieldCheck,
  Moon,
  Volume2,
  Vibrate,
  Eye,
  Radio,
  Plus,
  Trash2,
  RefreshCw,
  Send,
  Sparkles,
  Layers,
  ArrowRight,
  Info,
  Clock,
  Globe,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import {
  Button,
  Input,
  Badge,
  Card,
  Avatar,
  Divider,
} from '../../packages/design-system/src/index.ts';
import {
  Notification,
  NotificationCategory,
  NotificationPriority,
  NotificationType,
  NotificationPreferences,
  UpdateNotificationPreferencesDTO,
  DeviceToken,
  PushPlatform,
} from '../../packages/shared-types/src/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { WebNotificationsCenter } from '../../apps/web/src/notifications/WebNotificationsCenter.tsx';
import { WebNotificationPreferencesModal } from '../../apps/web/src/notifications/WebNotificationPreferencesModal.tsx';

const isNotificationPreferences = (
  value: NotificationPreferences | { data?: NotificationPreferences }
): value is NotificationPreferences => 'userId' in value && 'messages' in value;
import { BrowserNotificationsService } from '../lib/browserApi.ts';

interface RecentPushPayload {
  timestamp: string;
  notification: Notification;
  pushPayload: Record<string, string | number | Record<string, string> | undefined>;
  privacyMasked: boolean;
}

export const AlertCenterExplorer: React.FC = () => {
  const { user } = useAuth();
  const currentUserId = user?.id || 'a1111111-1111-4111-8111-111111111111';
  const notifService = BrowserNotificationsService.getInstance();

  const [activeSubTab, setActiveSubTab] = useState<'feed' | 'preferences' | 'tokens' | 'simulator'>('feed');
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    userId: currentUserId,
    messages: true,
    groups: true,
    calls: true,
    mentions: true,
    connections: true,
    reactions: true,
    security: true,
    sound: true,
    vibration: true,
    messagePreviews: true,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    quietHoursTimezone: 'Africa/Lagos',
    updatedAt: new Date().toISOString(),
  });
  const [deviceTokens, setDeviceTokens] = useState<DeviceToken[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isPrefModalOpen, setIsPrefModalOpen] = useState(false);
  const [recentPushPayloads, setRecentPushPayloads] = useState<RecentPushPayload[]>([]);

  // Simulation Form State
  const [simType, setSimType] = useState<NotificationType>(NotificationType.MESSAGE);
  const [simTitle, setSimTitle] = useState('New Message');
  const [simSenderName, setSimSenderName] = useState('Amina Yusuf');
  const [simBody, setSimBody] = useState('Salam! Have you reviewed the architectural specification?');
  const [simPriority, setSimPriority] = useState<NotificationPriority>(NotificationPriority.HIGH);
  const [simResultNotice, setSimResultNotice] = useState<string | null>(null);

  // Device Token Registration State
  const [newTokenPlatform, setNewTokenPlatform] = useState<PushPlatform>(PushPlatform.ANDROID);
  const [newDeviceId, setNewDeviceId] = useState('pixel9-pro-abuja');
  const [newTokenValue, setNewTokenValue] = useState('fcm_token_sample_abc123456789xyz');

  const refreshData = async () => {
    const [preferencesResult, tokensResult, unreadResult] = await Promise.all([
      notifService.getPreferences(undefined),
      notifService.getDeviceTokens(undefined),
      notifService.getUnreadCount(undefined),
    ]);
    const loadedPreferences = 'data' in preferencesResult ? preferencesResult.data : preferencesResult;
    if (loadedPreferences && isNotificationPreferences(loadedPreferences)) setPreferences(loadedPreferences);
    setDeviceTokens(tokensResult.data ?? []);
    setUnreadCount(unreadResult.unreadCount ?? 0);
  };

  useEffect(() => {
    void refreshData();
  }, [currentUserId]);

  const updatePreferences = async (updates: UpdateNotificationPreferencesDTO) => {
    const result = await notifService.updatePreferences(undefined, updates);
    const updated = 'data' in result ? result.data : result;
    if (updated && isNotificationPreferences(updated)) setPreferences(updated);
    return updated;
  };

  const handleRegisterToken = async (e: React.FormEvent) => {
    e.preventDefault();
    await notifService.registerDeviceToken(undefined, {
      token: newTokenValue,
      platform: newTokenPlatform,
      deviceId: newDeviceId,
    });
    setNewDeviceId(`device-${Date.now().toString().slice(-4)}`);
    setNewTokenValue(`push_token_${Date.now()}`);
    await refreshData();
  };

  const handleUnregisterToken = async (tokenId: string) => {
    await notifService.unregisterDeviceToken(undefined, tokenId);
    await refreshData();
  };

  const handleSimulateDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const category = simType === NotificationType.MESSAGE || simType === NotificationType.REACTION
      ? NotificationCategory.MESSAGE
      : simType === NotificationType.CONNECTION_REQUEST
        ? NotificationCategory.CONNECTION
        : simType === NotificationType.SECURITY_NEW_LOGIN
          ? NotificationCategory.SECURITY
          : NotificationCategory.SYSTEM;
    const dispatchRes = await notifService.dispatchNotification(undefined, {
      type: simType,
      category,
      priority: simPriority,
      title: simTitle,
      body: simBody,
      actorId: simType === NotificationType.SECURITY_NEW_LOGIN ? undefined : 'a2222222-2222-4222-8222-222222222222',
      actorName: simSenderName,
      actorHandle: simType === NotificationType.CONNECTION_REQUEST ? 'amina_y' : undefined,
      conversationId: simType === NotificationType.MESSAGE || simType === NotificationType.REACTION ? 'conv_explore_test' : undefined,
      deepLink: simType === NotificationType.SECURITY_NEW_LOGIN ? '/settings/sessions' : undefined,
    });
    const notif = dispatchRes.notification;

    if (notif) {
      const sanitizedPayload = dispatchRes.pushPayload;

      setRecentPushPayloads((prev) => [
        {
          timestamp: new Date().toLocaleTimeString(),
          notification: notif,
          pushPayload: sanitizedPayload,
          privacyMasked: !preferences.messagePreviews && simType === NotificationType.MESSAGE,
        },
        ...prev.slice(0, 4),
      ]);

      setSimResultNotice(
        `Dispatched successfully! Priority: ${notif.priority}. Category: ${notif.category}.`
      );
      setTimeout(() => setSimResultNotice(null), 3500);
    } else {
      setSimResultNotice('Dispatched filtered by user preferences or quiet hours.');
      setTimeout(() => setSimResultNotice(null), 3500);
    }

    await refreshData();
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Identity Header */}
      <div className="bg-[#161E1A] p-6 rounded-2xl border border-[#24322B] flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#0F5A38] text-[#D4AF37] border border-[#D4AF37]/40">
              STEP 11 VERIFICATION
            </span>
            <span className="text-xs text-[#9AAFA5] font-mono">
              /modules/notifications
            </span>
          </div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-[#D4AF37]" />
            Notifications, Alert Center & Push Delivery Foundation
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-1 max-w-2xl">
            Production-grade alert center featuring persistent notification history, granular channel toggles,
            quiet hours scheduling, privacy-preserving push sanitization, and multi-device token lifecycle management.
          </p>
        </div>

        {/* Quick Stats Pills */}
        <div className="flex items-center gap-3">
          <div className="bg-[#0F1411] border border-[#24322B] px-3 py-2 rounded-xl text-center">
            <div className="text-[10px] text-[#9AAFA5] uppercase">Unread</div>
            <div className="text-base font-bold text-[#D4AF37]">{unreadCount}</div>
          </div>
          <div className="bg-[#0F1411] border border-[#24322B] px-3 py-2 rounded-xl text-center">
            <div className="text-[10px] text-[#9AAFA5] uppercase">Push Devices</div>
            <div className="text-base font-bold text-[#419E70]">{deviceTokens.length}</div>
          </div>
          <div className="bg-[#0F1411] border border-[#24322B] px-3 py-2 rounded-xl text-center">
            <div className="text-[10px] text-[#9AAFA5] uppercase">Quiet Hours</div>
            <div className="text-xs font-bold text-white mt-1">
              {preferences.quietHoursEnabled ? (
                <span className="text-[#D4AF37] flex items-center gap-1">
                  <Moon className="w-3 h-3" /> ON
                </span>
              ) : (
                <span className="text-[#9AAFA5]">OFF</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-[#24322B] pb-2 text-xs font-semibold">
        {[
          { id: 'feed', label: 'Interactive Alert Center Feed', icon: <Bell className="w-4 h-4" /> },
          { id: 'preferences', label: 'Preferences & Quiet Hours', icon: <Sliders className="w-4 h-4" /> },
          { id: 'tokens', label: 'Device Push Tokens Registry', icon: <Smartphone className="w-4 h-4" /> },
          { id: 'simulator', label: 'Push Sanitization & Simulation Sandbox', icon: <Send className="w-4 h-4" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id as any)}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-all ${
              activeSubTab === tab.id
                ? 'bg-[#0F5A38] text-white border border-[#D4AF37]/50 shadow-sm'
                : 'text-[#9AAFA5] hover:text-white hover:bg-[#161E1A]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: Live Interactive Feed */}
      {activeSubTab === 'feed' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-[640px] rounded-2xl border border-[#24322B] overflow-hidden shadow-xl">
            <WebNotificationsCenter
              userId={currentUserId}
              onNavigate={(deepLink) => {
                alert(`Simulated Deep Link Navigation: ${deepLink}`);
              }}
            />
          </div>

          <div className="space-y-4">
            <Card className="!bg-[#161E1A] !border-[#24322B] p-4 text-xs text-[#9AAFA5] space-y-3">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                Step 11 Security & Architecture Rules
              </h3>
              <ul className="space-y-2 list-disc list-inside text-[11px] leading-relaxed">
                <li>
                  <strong className="text-white">Zero Message Exposure:</strong> Push notifications are stripped of raw plaintext unless previews are explicitly enabled.
                </li>
                <li>
                  <strong className="text-white">Mandatory Security Delivery:</strong> Security events (password reset, 2FA changes, new device login) cannot be muted or suppressed by quiet hours.
                </li>
                <li>
                  <strong className="text-white">Server-Authoritative Persistence:</strong> Unread counters and read status are managed server-side and synchronized via WebSocket events (<code className="text-[#D4AF37]">notification:new</code>, <code className="text-[#D4AF37]">notification:unread-count</code>).
                </li>
                <li>
                  <strong className="text-white">Idempotent Delivery:</strong> Re-dispatching deduplicates alerts without flooding recipient devices.
                </li>
              </ul>
            </Card>

            <Card className="!bg-[#161E1A] !border-[#24322B] p-4 text-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Active User Profile</span>
                <Badge variant="success" size="sm">ACTIVE</Badge>
              </div>
              <div className="flex items-center gap-3 bg-[#0F1411] p-3 rounded-xl border border-[#24322B]">
                <Avatar name={user?.fullName || 'Ibrahim Danmusa'} size="md" status="online" />
                <div>
                  <div className="font-bold text-white">{user?.fullName || 'Ibrahim Danmusa'}</div>
                  <div className="text-[11px] text-[#9AAFA5] font-mono">@{user?.handle || 'ibrahim_danmusa'}</div>
                  <div className="text-[10px] text-[#D4AF37] font-mono mt-0.5">ID: {currentUserId}</div>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="w-full"
                leftIcon={<Sliders className="w-3.5 h-3.5" />}
                onClick={() => setIsPrefModalOpen(true)}
              >
                Open Preferences Modal
              </Button>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: Preferences & Quiet Hours */}
      {activeSubTab === 'preferences' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="!bg-[#161E1A] !border-[#24322B] p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sliders className="w-5 h-5 text-[#D4AF37]" />
              Notification Category Toggles
            </h3>
            <p className="text-xs text-[#9AAFA5]">
              Toggle notification channels. Changes take effect immediately across all client devices.
            </p>

            <div className="space-y-3 pt-2">
              {[
                { key: 'messages' as const, label: 'Direct Messages', state: preferences.messages },
                { key: 'groups' as const, label: 'Group Chats & Announcements', state: preferences.groups },
                { key: 'mentions' as const, label: 'Direct Mentions & Replies', state: preferences.mentions },
                { key: 'reactions' as const, label: 'Message Reactions', state: preferences.reactions },
                { key: 'connections' as const, label: 'Connection Requests', state: preferences.connections },
                { key: 'calls' as const, label: 'Incoming Calls & Meetings', state: preferences.calls },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#0F1411] border border-[#24322B]"
                >
                  <span className="text-xs font-semibold text-white">{item.label}</span>
                  <button
                    onClick={() => {
                      void updatePreferences({
                        [item.key]: !item.state,
                      });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                      item.state
                        ? 'bg-[#0F5A38] text-[#D4AF37] border border-[#D4AF37]/50'
                        : 'bg-[#24322B] text-[#9AAFA5]'
                    }`}
                  >
                    {item.state ? 'ENABLED' : 'MUTED'}
                  </button>
                </div>
              ))}

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#2D1610] border border-[#E76F51]/50">
                <div>
                  <div className="text-xs font-bold text-[#F4A261] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#E76F51]" />
                    <span>Security & Account Alerts</span>
                  </div>
                  <div className="text-[10px] text-[#C49A85]">Non-negotiable policy</div>
                </div>
                <Badge variant="warning" size="sm">
                  LOCKED ON
                </Badge>
              </div>
            </div>
          </Card>

          <Card className="!bg-[#161E1A] !border-[#24322B] p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Moon className="w-5 h-5 text-[#D4AF37]" />
              Quiet Hours & Privacy Previews
            </h3>
            <p className="text-xs text-[#9AAFA5]">
              Configure automated nocturnal quiet hours and notification preview masking for lock screen security.
            </p>

            <div className="space-y-4 pt-2">
              {/* Message Previews Toggle */}
              <div className="p-4 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#D4AF37]" />
                    <span className="text-xs font-bold text-white">Show Message Previews</span>
                  </div>
                  <button
                    onClick={() => {
                      void updatePreferences({
                        messagePreviews: !preferences.messagePreviews,
                      });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      preferences.messagePreviews
                        ? 'bg-[#0F5A38] text-white'
                        : 'bg-[#24322B] text-[#9AAFA5]'
                    }`}
                  >
                    {preferences.messagePreviews ? 'VISIBLE' : 'MASKED'}
                  </button>
                </div>
                <p className="text-[11px] text-[#9AAFA5]">
                  {preferences.messagePreviews
                    ? 'Push notifications show sender name and message content snippet.'
                    : 'Push notifications only show "New message received" without disclosing content on lock screens.'}
                </p>
              </div>

              {/* Quiet Hours Schedule */}
              <div className="p-4 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#419E70]" />
                    <span className="text-xs font-bold text-white">Quiet Hours Schedule</span>
                  </div>
                  <button
                    onClick={() => {
                      void updatePreferences({
                        quietHoursEnabled: !preferences.quietHoursEnabled,
                      });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      preferences.quietHoursEnabled
                        ? 'bg-[#0F5A38] text-[#D4AF37] border border-[#D4AF37]/50'
                        : 'bg-[#24322B] text-[#9AAFA5]'
                    }`}
                  >
                    {preferences.quietHoursEnabled ? 'ACTIVE' : 'DISABLED'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-[10px] text-[#9AAFA5] block mb-1">Start Time</label>
                    <input
                      type="time"
                      value={preferences.quietHoursStart}
                      onChange={(e) => {
                        void updatePreferences({
                          quietHoursStart: e.target.value,
                        });
                      }}
                      className="w-full bg-[#161E1A] border border-[#24322B] rounded-lg px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#9AAFA5] block mb-1">End Time</label>
                    <input
                      type="time"
                      value={preferences.quietHoursEnd}
                      onChange={(e) => {
                        void updatePreferences({
                          quietHoursEnd: e.target.value,
                        });
                      }}
                      className="w-full bg-[#161E1A] border border-[#24322B] rounded-lg px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-[#9AAFA5] block mb-1">Timezone</label>
                  <select
                    value={preferences.quietHoursTimezone}
                    onChange={(e) => {
                      void updatePreferences({
                        quietHoursTimezone: e.target.value,
                      });
                    }}
                    className="w-full bg-[#161E1A] border border-[#24322B] rounded-lg px-2.5 py-1.5 text-white text-xs"
                  >
                    <option value="Africa/Lagos">Africa/Lagos (WAT, UTC+1)</option>
                    <option value="UTC">Coordinated Universal Time (UTC)</option>
                    <option value="Africa/Cairo">Africa/Cairo (EEST)</option>
                    <option value="Europe/London">Europe/London (GMT/BST)</option>
                  </select>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: Device Push Tokens Registry */}
      {activeSubTab === 'tokens' && (
        <div className="space-y-6">
          {/* Register New Token Card */}
          <Card className="!bg-[#161E1A] !border-[#24322B] p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#D4AF37]" />
              Register Client Device Token (APNs / FCM / WebPush)
            </h3>
            <p className="text-xs text-[#9AAFA5]">
              Simulates mobile / web client registration with device token lifecycle rotation.
            </p>

            <form onSubmit={handleRegisterToken} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Platform</label>
                <select
                  value={newTokenPlatform}
                  onChange={(e) => setNewTokenPlatform(e.target.value as PushPlatform)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white"
                >
                  <option value={PushPlatform.ANDROID}>Android (FCM)</option>
                  <option value={PushPlatform.IOS}>iOS (APNs)</option>
                  <option value={PushPlatform.WEB}>Web (VAPID Push)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Device ID / Hardware</label>
                <input
                  type="text"
                  value={newDeviceId}
                  onChange={(e) => setNewDeviceId(e.target.value)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white font-mono"
                  placeholder="e.g. iphone-15-kano"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Token String</label>
                <input
                  type="text"
                  value={newTokenValue}
                  onChange={(e) => setNewTokenValue(e.target.value)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white font-mono"
                  placeholder="fcm_token_..."
                  required
                />
              </div>

              <div className="flex items-end">
                <Button type="submit" variant="primary" size="md" className="w-full" leftIcon={<Plus className="w-4 h-4" />}>
                  Register Token
                </Button>
              </div>
            </form>
          </Card>

          {/* Registered Tokens Table */}
          <Card className="!bg-[#161E1A] !border-[#24322B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-[#419E70]" />
                Registered Tokens for User ({deviceTokens.length})
              </h3>
              <Button variant="ghost" size="sm" onClick={refreshData} leftIcon={<RefreshCw className="w-3 h-3" />}>
                Refresh
              </Button>
            </div>

            {deviceTokens.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#9AAFA5]">
                No device tokens registered. Use the form above to register an Android, iOS, or Web token.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#24322B] text-[#9AAFA5] font-mono uppercase text-[10px]">
                      <th className="py-2.5 px-3">Platform</th>
                      <th className="py-2.5 px-3">Device ID</th>
                      <th className="py-2.5 px-3">Token Hash / Prefix</th>
                      <th className="py-2.5 px-3">App Version</th>
                      <th className="py-2.5 px-3">Last Registered</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#24322B]">
                    {deviceTokens.map((t) => (
                      <tr key={t.id} className="hover:bg-[#0F1411] transition-colors">
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              t.platform === 'ios'
                                ? 'bg-[#2A2E3D] text-[#818CF8]'
                                : t.platform === 'android'
                                ? 'bg-[#1E3A2F] text-[#419E70]'
                                : 'bg-[#2E2A1E] text-[#D4AF37]'
                            }`}
                          >
                            {t.platform.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-semibold text-white">{t.deviceId}</td>
                        <td className="py-3 px-3 font-mono text-[#9AAFA5] text-[11px] truncate max-w-xs">
                          {t.token.slice(0, 24)}...
                        </td>
                        <td className="py-3 px-3 text-[#9AAFA5]">{t.isActive ? 'ACTIVE' : 'INACTIVE'}</td>
                        <td className="py-3 px-3 text-[#9AAFA5] font-mono text-[11px]">
                          {new Date(t.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            onClick={() => handleUnregisterToken(t.token)}
                            className="text-[#9AAFA5] hover:text-[#E76F51] p-1 transition-colors"
                            title="Unregister device token"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: Push Sanitization & Simulation Sandbox */}
      {activeSubTab === 'simulator' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Dispatch Form */}
          <Card className="!bg-[#161E1A] !border-[#24322B] p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Send className="w-5 h-5 text-[#D4AF37]" />
              Dispatch Notification & Evaluate Sanitization
            </h3>
            <p className="text-xs text-[#9AAFA5]">
              Trigger custom alerts and observe how the push engine sanitizes payloads based on privacy settings.
            </p>

            {simResultNotice && (
              <div className="p-3 rounded-lg bg-[#0F5A38]/30 border border-[#0F5A38] text-xs text-[#419E70] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
                <span>{simResultNotice}</span>
              </div>
            )}

            <form onSubmit={handleSimulateDispatch} className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Notification Type</label>
                <select
                  value={simType}
                  onChange={(e) => {
                    const t = e.target.value as NotificationType;
                    setSimType(t);
                    if (t === NotificationType.MESSAGE) {
                      setSimTitle('New Direct Message');
                      setSimBody('Salam! Have you reviewed the architectural specification?');
                    } else if (t === NotificationType.REACTION) {
                      setSimTitle('Reaction Added');
                      setSimBody('❤️ reacted to your message');
                    } else if (t === NotificationType.SECURITY_NEW_LOGIN) {
                      setSimTitle('New Device Login Detected');
                      setSimBody('A login was made from Chrome on Windows 11 (Kano, Nigeria)');
                    } else if (t === NotificationType.CONNECTION_REQUEST) {
                      setSimTitle('New Connection Request');
                      setSimBody('Amina Yusuf sent you a connection request');
                    }
                  }}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white"
                >
                  <option value={NotificationType.MESSAGE}>Direct Message (MESSAGE)</option>
                  <option value={NotificationType.REACTION}>Message Reaction (REACTION)</option>
                  <option value={NotificationType.CONNECTION_REQUEST}>Connection Request (CONNECTION)</option>
                  <option value={NotificationType.SECURITY_NEW_LOGIN}>Security Login Alert (SECURITY)</option>
                  <option value={NotificationType.SYSTEM_ANNOUNCEMENT}>System Announcement (SYSTEM)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Sender / Actor Name</label>
                <input
                  type="text"
                  value={simSenderName}
                  onChange={(e) => setSimSenderName(e.target.value)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Notification Title</label>
                <input
                  type="text"
                  value={simTitle}
                  onChange={(e) => setSimTitle(e.target.value)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Raw Message Body / Content</label>
                <textarea
                  rows={3}
                  value={simBody}
                  onChange={(e) => setSimBody(e.target.value)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white resize-none"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] text-[#9AAFA5] block mb-1">Priority</label>
                <select
                  value={simPriority}
                  onChange={(e) => setSimPriority(e.target.value as NotificationPriority)}
                  className="w-full bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-2 text-white"
                >
                  <option value={NotificationPriority.NORMAL}>NORMAL</option>
                  <option value={NotificationPriority.HIGH}>HIGH</option>
                  <option value={NotificationPriority.CRITICAL}>CRITICAL (Bypasses Quiet Hours)</option>
                  <option value={NotificationPriority.LOW}>LOW</option>
                </select>
              </div>

              <div className="pt-2">
                <Button type="submit" variant="primary" size="md" className="w-full" leftIcon={<Send className="w-4 h-4" />}>
                  Dispatch Notification to Engine
                </Button>
              </div>
            </form>
          </Card>

          {/* Sanitized Payloads Inspector */}
          <Card className="!bg-[#161E1A] !border-[#24322B] p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#10B981]" />
              Sanitized Push Delivery Payloads
            </h3>
            <p className="text-xs text-[#9AAFA5]">
              Inspect the exact JSON delivered to external push APNs/FCM providers. Notice how raw text is stripped when previews are masked.
            </p>

            {recentPushPayloads.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#9AAFA5] bg-[#0F1411] rounded-xl border border-[#24322B]">
                No recent push events. Dispatch an alert on the left to see the sanitized payload here.
              </div>
            ) : (
              <div className="space-y-4">
                {recentPushPayloads.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-[#0F1411] border border-[#24322B] text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white">{entry.notification.title}</span>
                        {entry.privacyMasked ? (
                          <Badge variant="warning" size="sm">
                            CONTENT MASKED
                          </Badge>
                        ) : (
                          <Badge variant="success" size="sm">
                            PREVIEW ALLOWED
                          </Badge>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-[#9AAFA5]">{entry.timestamp}</span>
                    </div>

                    <div className="text-[11px] text-[#9AAFA5]">
                      Internal Body: <span className="text-[#D2E8DD]">{entry.notification.body}</span>
                    </div>

                    <div className="bg-[#161E1A] p-3 rounded-lg border border-[#24322B] font-mono text-[11px] text-[#D4AF37] overflow-x-auto">
                      <pre>{JSON.stringify(entry.pushPayload, null, 2)}</pre>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Preferences Modal */}
      <WebNotificationPreferencesModal
        isOpen={isPrefModalOpen}
        onClose={() => {
          setIsPrefModalOpen(false);
                          void refreshData();
        }}
        userId={currentUserId}
        onUpdated={() => void refreshData()}
      />
    </div>
  );
};
