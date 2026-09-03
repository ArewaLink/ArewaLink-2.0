import React, { useState } from 'react';
import {
  Smartphone,
  MessageSquare,
  Users,
  Phone,
  Settings,
  Search,
  MoreVertical,
  Sun,
  Moon,
  CheckCheck,
  Send,
  Sparkles,
  User,
  KeyRound,
  Bell,
} from 'lucide-react';
import { Avatar, Badge, PresenceIndicator } from '../../packages/design-system/src/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { MobileAuthFlow } from '../../apps/mobile/src/auth/MobileAuthFlow.tsx';
import { MobileProfileView } from '../../apps/mobile/src/profile/MobileProfileView.tsx';
import { MobileContactsView } from '../../apps/mobile/src/contacts/MobileContactsView.tsx';
import { MobileChatView } from '../../apps/mobile/src/chat/MobileChatView.tsx';
import { MobileNotificationsView } from '../../apps/mobile/src/notifications/MobileNotificationsView.tsx';
import { MobileCallsView } from '../../apps/mobile/src/calls/MobileCallsView.tsx';
import { NotificationsService } from '../../apps/api/src/modules/notifications/notifications.service.ts';

export const MobileSimulator: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<'chats' | 'contacts' | 'notifications' | 'calls' | 'settings'>('chats');
  const [isDark, setIsDark] = useState(true);
  const [showAuthOverlay, setShowAuthOverlay] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const currentUserId = user?.id || 'a1111111-1111-4111-8111-111111111111';

  React.useEffect(() => {
    try {
      setUnreadNotifCount(NotificationsService.getInstance().getUnreadCount(currentUserId));
    } catch {
      // Fallback
    }
  }, [currentUserId, activeTab]);

  return (
    <div className="space-y-6">
      <div className="bg-[#161E1A] p-6 rounded-xl border border-[#24322B] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#D4AF37]" />
            Flutter Mobile Application Shell & Identity Preview
          </h2>
          <p className="text-xs text-[#9AAFA5] mt-1">
            Simulated mobile layout demonstrating Flutter Material 3 tokens, mobile authentication flows, multi-device sessions, and user profiles.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAuthOverlay(!showAuthOverlay)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#24322B] text-xs font-semibold text-[#D4AF37] bg-[#0F1411] hover:bg-[#1E2823]"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{showAuthOverlay ? 'View App Shell' : 'Open Mobile Auth Screen'}</span>
          </button>
          <button
            onClick={() => setIsDark(!isDark)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#24322B] text-xs font-semibold text-white bg-[#0F1411] hover:bg-[#1E2823]"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-[#D4AF37]" /> : <Moon className="w-3.5 h-3.5 text-[#0F5A38]" />}
            <span>{isDark ? 'Preview Light Mode' : 'Preview Dark Mode'}</span>
          </button>
        </div>
      </div>

      {/* Mobile Device Frame */}
      <div className="flex justify-center py-4">
        <div
          className={`w-[360px] h-[720px] rounded-[40px] border-4 shadow-2xl flex flex-col overflow-hidden transition-all select-none ${
            isDark
              ? 'bg-[#0F1411] border-[#24322B] text-[#F0F4F2]'
              : 'bg-[#F8FAF9] border-[#D0DDD7] text-[#141D18]'
          }`}
        >
          {/* Mobile Status Bar */}
          <div className="h-7 px-6 flex justify-between items-center text-[10px] font-mono text-[#9AAFA5] pt-1 shrink-0">
            <span>09:41</span>
            <div className="w-16 h-3 bg-black rounded-full mx-auto" />
            <span className="flex items-center gap-1">5G 100%</span>
          </div>

          {showAuthOverlay || !isAuthenticated ? (
            <div className="flex-1 overflow-y-auto">
              <MobileAuthFlow onAuthenticated={() => setShowAuthOverlay(false)} />
            </div>
          ) : (
            <>
              {/* Flutter App Bar */}
              <div
                className={`h-14 px-4 flex items-center justify-between border-b shrink-0 ${
                  isDark ? 'bg-[#161E1A] border-[#24322B]' : 'bg-white border-[#E2E8E5]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#0F5A38] flex items-center justify-center font-bold text-[#D4AF37] text-xs shadow">
                    AL
                  </div>
                  <span className="font-bold text-sm">
                    {activeTab === 'chats'
                      ? 'Chats'
                      : activeTab === 'contacts'
                      ? 'Contacts'
                      : activeTab === 'calls'
                      ? 'Calls'
                      : 'Settings & Profile'}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 text-[#9AAFA5]">
                  <button
                    onClick={() => setActiveTab('notifications')}
                    className={`relative p-1 rounded-lg transition-colors ${
                      activeTab === 'notifications' ? 'text-[#D4AF37]' : 'hover:text-white'
                    }`}
                    title="Alert Center"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-3 h-3 px-0.5 rounded-full bg-[#D4AF37] text-[#0F1411] text-[8px] font-bold flex items-center justify-center">
                        {unreadNotifCount}
                      </span>
                    )}
                  </button>
                  <Search className="w-4 h-4 cursor-pointer hover:text-white" />
                  <MoreVertical className="w-4 h-4 cursor-pointer hover:text-white" />
                </div>
              </div>

              {/* Mobile Main Body */}
              <div className="flex-1 overflow-hidden flex flex-col">
                {activeTab === 'chats' && <MobileChatView />}

                {activeTab === 'notifications' && (
                  <MobileNotificationsView
                    userId={currentUserId}
                    onNavigate={(deepLink) => {
                      if (deepLink.startsWith('/conversations')) {
                        setActiveTab('chats');
                      } else if (deepLink.startsWith('/contacts')) {
                        setActiveTab('contacts');
                      }
                    }}
                  />
                )}

                {activeTab === 'contacts' && (
                  <div className="flex-1 overflow-y-auto p-3">
                    <MobileContactsView />
                  </div>
                )}

                {activeTab === 'calls' && (
                  <div className="flex-1 overflow-y-auto">
                    <MobileCallsView />
                  </div>
                )}

                {activeTab === 'settings' && (
                  <div className="flex-1 overflow-y-auto p-3">
                    <MobileProfileView />
                  </div>
                )}

                {activeTab !== 'chats' && activeTab !== 'notifications' && activeTab !== 'contacts' && activeTab !== 'settings' && (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
                    <div className="w-12 h-12 rounded-full bg-[#0F5A38]/20 flex items-center justify-center text-[#419E70]">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div className="text-xs font-bold capitalize">{activeTab} Screen Ready</div>
                    <p className="text-[11px] text-[#9AAFA5]">
                      Flutter Material 3 shell active. Authenticated as @{user?.handle}.
                    </p>
                  </div>
                )}
              </div>

              {/* Flutter Bottom Navigation Bar */}
              <div
                className={`h-16 px-4 flex items-center justify-around border-t shrink-0 ${
                  isDark ? 'bg-[#161E1A] border-[#24322B]' : 'bg-white border-[#E2E8E5]'
                }`}
              >
                <button
                  onClick={() => setActiveTab('chats')}
                  className={`flex flex-col items-center gap-1 text-[10px] font-semibold transition-all ${
                    activeTab === 'chats' ? 'text-[#D4AF37]' : 'text-[#9AAFA5]'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Chats</span>
                </button>

                <button
                  onClick={() => setActiveTab('notifications')}
                  className={`relative flex flex-col items-center gap-1 text-[10px] font-semibold transition-all ${
                    activeTab === 'notifications' ? 'text-[#D4AF37]' : 'text-[#9AAFA5]'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span>Alerts</span>
                  {unreadNotifCount > 0 && (
                    <span className="absolute top-0 right-1 w-1.5 h-1.5 rounded-full bg-[#D4AF37]" />
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('contacts')}
                  className={`flex flex-col items-center gap-1 text-[10px] font-semibold transition-all ${
                    activeTab === 'contacts' ? 'text-[#D4AF37]' : 'text-[#9AAFA5]'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Contacts</span>
                </button>

                <button
                  onClick={() => setActiveTab('calls')}
                  className={`flex flex-col items-center gap-1 text-[10px] font-semibold transition-all ${
                    activeTab === 'calls' ? 'text-[#D4AF37]' : 'text-[#9AAFA5]'
                  }`}
                >
                  <Phone className="w-4 h-4" />
                  <span>Calls</span>
                </button>

                <button
                  onClick={() => setActiveTab('settings')}
                  className={`flex flex-col items-center gap-1 text-[10px] font-semibold transition-all ${
                    activeTab === 'settings' ? 'text-[#D4AF37]' : 'text-[#9AAFA5]'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Settings</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
