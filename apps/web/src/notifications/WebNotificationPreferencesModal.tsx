import React, { useState, useEffect } from 'react';
import {
  X,
  Bell,
  Moon,
  Clock,
  ShieldCheck,
  Volume2,
  Vibrate,
  Eye,
  Check,
  Globe,
  Sliders,
} from 'lucide-react';
import {
  Button,
  Card,
  Badge,
} from '../../../../packages/design-system/src/index.ts';
import {
  NotificationPreferences,
  UpdateNotificationPreferencesDTO,
  NotificationFrequency,
} from '../../../../packages/shared-types/src/index.ts';
import { BrowserNotificationsService } from '../../../../src/lib/browserApi.ts';

interface WebNotificationPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onUpdated?: (prefs: NotificationPreferences) => void;
}

export const WebNotificationPreferencesModal: React.FC<WebNotificationPreferencesModalProps> = ({
  isOpen,
  onClose,
  userId,
  onUpdated,
}) => {
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    userId,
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
    frequency: NotificationFrequency.IMMEDIATE,
    deliveryChannels: {
      in_app: true,
      push: true,
      email: false,
      sms: false,
    },
    updatedAt: new Date().toISOString(),
  });
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const loadPreferences = async () => {
      setIsLoading(true);
      try {
        const result = await BrowserNotificationsService.getInstance().getPreferences(undefined);
        const loadedPrefs = (result.data || result) as NotificationPreferences;
        if (loadedPrefs && loadedPrefs.userId) {
          setPrefs({
            ...loadedPrefs,
            frequency: loadedPrefs.frequency || NotificationFrequency.IMMEDIATE,
            deliveryChannels: loadedPrefs.deliveryChannels || {
              in_app: true,
              push: true,
              email: false,
              sms: false,
            },
          });
        }
      } catch {
        // keep current defaults if loading fails
      } finally {
        setIsLoading(false);
        setSavedSuccess(false);
      }
    };

    void loadPreferences();
  }, [isOpen, userId]);

  if (!isOpen) return null;

  const handleToggle = async (key: keyof UpdateNotificationPreferencesDTO) => {
    if ((key as string) === 'security') return; // Immutable security policy
    const value = Boolean(prefs[key as keyof NotificationPreferences]);
    const updated = {
      ...prefs,
      [key]: !value,
    };
    setPrefs(updated);

    try {
      await BrowserNotificationsService.getInstance().updatePreferences(undefined, {
        [key]: !value,
      });
      if (onUpdated) onUpdated(updated);
      triggerSavedNotice();
    } catch {
      setPrefs(prefs);
    }
  };

  const handleQuietHoursChange = async (updates: Partial<UpdateNotificationPreferencesDTO>) => {
    const updated = { ...prefs, ...updates };
    setPrefs(updated);

    try {
      await BrowserNotificationsService.getInstance().updatePreferences(undefined, updates);
      if (onUpdated) onUpdated(updated);
      triggerSavedNotice();
    } catch {
      setPrefs(prefs);
    }
  };

  const triggerSavedNotice = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#161E1A] border border-[#24322B] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#24322B] flex items-center justify-between bg-[#0F1411]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#0F5A38]/30 border border-[#0F5A38]/50 text-[#D4AF37]">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Notification Preferences</h3>
              <p className="text-xs text-[#9AAFA5]">
                Configure alerts, quiet hours, and privacy preview masking
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9AAFA5] hover:text-white hover:bg-[#1E2823] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm text-[#F0F4F2]">
          {isLoading ? (
            <div className="text-xs text-[#9AAFA5]">Loading notification preferences…</div>
          ) : savedSuccess ? (
            <div className="flex items-center gap-2 bg-[#0F5A38]/30 border border-[#0F5A38] text-[#419E70] text-xs px-3 py-2 rounded-lg">
              <Check className="w-4 h-4 text-[#D4AF37]" />
              <span>Preferences updated and synchronized across devices.</span>
            </div>
          ) : null}

          {/* Section 1: Granular Channels */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">
              Alert Categories
            </h4>
            <div className="space-y-2.5">
              {[
                {
                  key: 'messages' as const,
                  title: 'Direct Messages',
                  desc: 'Notifications for new direct 1-to-1 conversations',
                },
                {
                  key: 'groups' as const,
                  title: 'Group Conversations',
                  desc: 'Group chats, invitations, and channel announcements',
                },
                {
                  key: 'mentions' as const,
                  title: 'Mentions & Replies',
                  desc: 'When someone tags you directly or replies to your message',
                },
                {
                  key: 'reactions' as const,
                  title: 'Message Reactions',
                  desc: 'Emoji reactions added to your messages',
                },
                {
                  key: 'connections' as const,
                  title: 'Contacts & Connection Requests',
                  desc: 'New connection requests and acceptances',
                },
                {
                  key: 'calls' as const,
                  title: 'Calls & Voice Meetings',
                  desc: 'Incoming voice and video call notifications',
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#0F1411] border border-[#24322B] hover:border-[#314238] transition-colors"
                >
                  <div className="pr-4">
                    <div className="font-medium text-white text-xs">{item.title}</div>
                    <div className="text-[11px] text-[#9AAFA5]">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle(item.key)}
                    className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                      prefs[item.key] ? 'bg-[#0F5A38]' : 'bg-[#24322B]'
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                        prefs[item.key] ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}

              {/* Mandatory Security Alerts */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#1D1714] border border-[#5C321E]/60">
                <div className="pr-4">
                  <div className="font-medium text-[#F4A261] text-xs flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#E76F51]" />
                    <span>Security & Account Alerts</span>
                    <Badge variant="warning" size="sm">
                      MANDATORY
                    </Badge>
                  </div>
                  <div className="text-[11px] text-[#C49A85]">
                    Logins, password changes, and 2FA events cannot be disabled.
                  </div>
                </div>
                <div className="w-11 h-6 flex items-center rounded-full p-1 bg-[#E76F51]/30 cursor-not-allowed">
                  <div className="bg-[#E76F51] w-4 h-4 rounded-full shadow-md translate-x-5" />
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Audio & Privacy */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">
              Delivery & Privacy Preview
            </h4>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0F1411] border border-[#24322B]">
                <div className="flex items-center gap-2.5 pr-4">
                  <Eye className="w-4 h-4 text-[#D4AF37]" />
                  <div>
                    <div className="font-medium text-white text-xs">Show Message Previews</div>
                    <div className="text-[11px] text-[#9AAFA5]">
                      When disabled, notifications say &quot;New message received&quot; to protect privacy on lock screens.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle('messagePreviews')}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                    prefs.messagePreviews ? 'bg-[#0F5A38]' : 'bg-[#24322B]'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      prefs.messagePreviews ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0F1411] border border-[#24322B]">
                <div className="flex items-center gap-2.5 pr-4">
                  <Volume2 className="w-4 h-4 text-[#419E70]" />
                  <div>
                    <div className="font-medium text-white text-xs">Notification Sounds</div>
                    <div className="text-[11px] text-[#9AAFA5]">Play audible chime when alert arrives</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle('sound')}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                    prefs.sound ? 'bg-[#0F5A38]' : 'bg-[#24322B]'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      prefs.sound ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[#0F1411] border border-[#24322B]">
                <div className="flex items-center gap-2.5 pr-4">
                  <Vibrate className="w-4 h-4 text-[#419E70]" />
                  <div>
                    <div className="font-medium text-white text-xs">Vibration Pattern</div>
                    <div className="text-[11px] text-[#9AAFA5]">Vibrate device on incoming notifications</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle('vibration')}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                    prefs.vibration ? 'bg-[#0F5A38]' : 'bg-[#24322B]'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      prefs.vibration ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Quiet Hours */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3 flex items-center gap-2">
              <Moon className="w-3.5 h-3.5" />
              Quiet Hours Schedule
            </h4>
            <div className="p-4 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-white text-xs">Enable Quiet Hours</div>
                  <div className="text-[11px] text-[#9AAFA5]">
                    Silence all push and sound alerts during specified hours (critical security alerts will still deliver).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggle('quietHoursEnabled')}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                    prefs.quietHoursEnabled ? 'bg-[#0F5A38]' : 'bg-[#24322B]'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      prefs.quietHoursEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {prefs.quietHoursEnabled && (
                <div className="pt-3 border-t border-[#24322B] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-[#9AAFA5] mb-1">Start Time (Bedtime)</label>
                    <div className="flex items-center gap-2 bg-[#161E1A] border border-[#24322B] rounded-lg px-3 py-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <input
                        type="time"
                        value={prefs.quietHoursStart}
                        onChange={(e) => handleQuietHoursChange({ quietHoursStart: e.target.value })}
                        className="bg-transparent text-white font-mono focus:outline-none w-full"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#9AAFA5] mb-1">End Time (Morning)</label>
                    <div className="flex items-center gap-2 bg-[#161E1A] border border-[#24322B] rounded-lg px-3 py-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <input
                        type="time"
                        value={prefs.quietHoursEnd}
                        onChange={(e) => handleQuietHoursChange({ quietHoursEnd: e.target.value })}
                        className="bg-transparent text-white font-mono focus:outline-none w-full"
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[#9AAFA5] mb-1">Timezone</label>
                    <div className="flex items-center gap-2 bg-[#161E1A] border border-[#24322B] rounded-lg px-3 py-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#419E70]" />
                      <select
                        value={prefs.quietHoursTimezone}
                        onChange={(e) => handleQuietHoursChange({ quietHoursTimezone: e.target.value })}
                        className="bg-transparent text-white focus:outline-none w-full text-xs cursor-pointer"
                      >
                        <option value="Africa/Lagos" className="bg-[#161E1A]">Africa/Lagos (WAT, UTC+1)</option>
                        <option value="UTC" className="bg-[#161E1A]">Coordinated Universal Time (UTC)</option>
                        <option value="Africa/Cairo" className="bg-[#161E1A]">Africa/Cairo (EEST)</option>
                        <option value="Europe/London" className="bg-[#161E1A]">Europe/London (GMT/BST)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#24322B] bg-[#0F1411] flex justify-end">
          <Button variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};
