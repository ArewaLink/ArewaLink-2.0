import React, { useState } from 'react';
import {
  MessageSquare,
  Users,
  UserCheck,
  Phone,
  Settings,
  User,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  Plus,
  Compass,
  Shield,
  Filter,
  KeyRound,
  LogOut,
  Radio,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Button,
  Input,
  Avatar,
  PresenceIndicator,
  UserPresenceStatus,
  Badge,
  ListItem,
  Card,
  Divider,
  EmptyState,
  OfflineBanner,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import { WebAuthModal } from '../auth/WebAuthModal.tsx';
import { WebProfileView } from '../profile/WebProfileView.tsx';
import { WebContactsView } from '../contacts/WebContactsView.tsx';
import { WebChatView } from '../chat/WebChatView.tsx';
import { GlobalSearchView } from '../search/GlobalSearchView.tsx';
import { GlobalSearchResult } from '../../../../packages/shared-types/src/index.ts';
import { WebChannelsView } from '../channels/WebChannelsView.tsx';
import { WebCommunitiesView } from '../communities/WebCommunitiesView.tsx';
import { WebNotificationsCenter } from '../notifications/WebNotificationsCenter.tsx';
import { WebStatusView } from '../status/WebStatusView.tsx';
import { NotificationsService } from '../../../api/src/modules/notifications/notifications.service.ts';

export type WebNavigationTab =
  | 'conversations'
  | 'contacts'
  | 'groups'
  | 'calls'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'status';

export const WebApplicationShell: React.FC = () => {
  const { user, tokens, isAuthenticated, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<WebNavigationTab>('conversations');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [userStatus, setUserStatus] = useState<UserPresenceStatus>('online');
  const [searchQuery, setSearchQuery] = useState('');
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isNotificationsDrawerOpen, setIsNotificationsDrawerOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const currentUserId = user?.id || 'a1111111-1111-4111-8111-111111111111';
  const authHeader = tokens?.accessToken ? `Bearer ${tokens.accessToken}` : undefined;

  React.useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleSearchResult = (result: GlobalSearchResult) => {
    setSearchQuery('');
    setActiveTab(result.kind === 'user' ? 'contacts' : 'conversations');
  };

  React.useEffect(() => {
    try {
      const count = NotificationsService.getInstance().getUnreadCount(currentUserId);
      setUnreadNotifCount(count);
    } catch {
      // Fallback
    }
  }, [currentUserId, activeTab, isNotificationsDrawerOpen]);

  const navItems: Array<{
    id: WebNavigationTab;
    label: string;
    icon: React.ReactNode;
    badgeCount?: number;
  }> = [
      {
        id: 'conversations',
        label: 'Chats & Messages',
        icon: <MessageSquare className="w-4 h-4" />,
        badgeCount: 3,
      },
      {
        id: 'notifications',
        label: 'Alert Center',
        icon: <Bell className="w-4 h-4" />,
        badgeCount: unreadNotifCount > 0 ? unreadNotifCount : undefined,
      },
      {
        id: 'status',
        label: 'Status & Stories',
        icon: <Radio className="w-4 h-4" />,
      },
      {
        id: 'contacts',
        label: 'Contacts',
        icon: <Users className="w-4 h-4" />,
      },
      {
        id: 'groups',
        label: 'Groups & Channels',
        icon: <Compass className="w-4 h-4" />,
        badgeCount: 1,
      },
      {
        id: 'calls',
        label: 'Calls & Meetings',
        icon: <Phone className="w-4 h-4" />,
      },
      {
        id: 'profile',
        label: 'Identity & Profile',
        icon: <User className="w-4 h-4" />,
      },
      {
        id: 'settings',
        label: 'Settings & Security',
        icon: <Settings className="w-4 h-4" />,
      },
    ];

  return (
    <div
      className={`min-h-[680px] w-full rounded-2xl border border-[#24322B] flex flex-col overflow-hidden transition-colors ${isDarkMode ? 'bg-[#0F1411] text-[#F0F4F2]' : 'bg-[#F8FAF9] text-[#141D18]'
        }`}
    >
      {/* Auth Modal */}
      <WebAuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => setShowAuthModal(false)}
      />

      {/* Offline Alert Banner */}
      <OfflineBanner isOffline={isOffline} onReconnect={() => setIsOffline(false)} />

      {/* Top Application Bar */}
      <header
        className={`h-14 px-4 border-b flex items-center justify-between gap-4 select-none ${isDarkMode ? 'bg-[#161E1A] border-[#24322B]' : 'bg-white border-[#E2E8E5]'
          }`}
      >
          <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-1.5 rounded-lg text-[#9AAFA5] hover:text-white"
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Logo & Platform Name */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#0F5A38] border border-[#D4AF37]/50 flex items-center justify-center font-bold text-[#D4AF37] text-xs shadow-sm">
              AL
            </div>
            <div className="min-w-0">
              <span className="block truncate font-bold text-sm tracking-tight text-white dark:text-white">
                ArewaLink
              </span>
              <span className="ml-1 text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-1 py-0.2 rounded border border-[#D4AF37]/30">
                WEB SHELL
              </span>
            </div>
          </div>
        </div>

        {/* Global Search */}
        <div className="relative hidden sm:block max-w-md w-full">
          <Input
            isSearch
            placeholder="Search conversations, contacts, or messages (⌘K)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            className="!h-8 !text-xs"
          />
          <GlobalSearchView
            query={searchQuery}
            authHeader={isAuthenticated ? authHeader : undefined}
            onClear={() => setSearchQuery('')}
            onSelect={handleSearchResult}
          />
        </div>

        {/* Right Action Icons & User Presence */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="hidden xl:flex items-center gap-1.5 text-[10px] text-[#9AAFA5]" aria-live="polite">
            {isOffline ? <WifiOff className="h-3.5 w-3.5 text-[#FCA5A5]" /> : <Wifi className="h-3.5 w-3.5 text-[#419E70]" />}
            <span>{isOffline ? 'Offline' : 'Connected'}</span>
          </div>
          {/* Status Switcher */}
          <div className="hidden lg:flex items-center gap-2 bg-[#0F1411] px-2.5 py-1 rounded-lg border border-[#24322B]">
            <span className="text-[11px] text-[#9AAFA5]">Status:</span>
            <select
              value={userStatus}
              onChange={(e) => setUserStatus(e.target.value as UserPresenceStatus)}
              className="bg-transparent text-xs font-semibold text-[#D2E8DD] focus:outline-none cursor-pointer"
            >
              <option value="online" className="bg-[#161E1A] text-white">Online</option>
              <option value="away" className="bg-[#161E1A] text-white">Away</option>
              <option value="busy" className="bg-[#161E1A] text-white">Busy</option>
              <option value="offline" className="bg-[#161E1A] text-white">Appear Offline</option>
            </select>
            <PresenceIndicator status={userStatus} />
          </div>

          {/* Theme Mode Switch */}
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-1.5 rounded-lg border border-[#24322B] text-[#9AAFA5] hover:text-white hover:bg-[#1E2823] transition-all"
            aria-label="Toggle light/dark theme"
          >
            {isDarkMode ? (
              <Sun className="w-4 h-4 text-[#D4AF37]" />
            ) : (
              <Moon className="w-4 h-4 text-[#0F5A38]" />
            )}
          </button>

          {/* Notifications */}
          <button
            onClick={() => setIsNotificationsDrawerOpen(!isNotificationsDrawerOpen)}
            className={`relative p-1.5 rounded-lg border transition-all ${isNotificationsDrawerOpen
              ? 'border-[#0F5A38] bg-[#0F5A38]/30 text-[#D4AF37]'
              : 'border-[#24322B] text-[#9AAFA5] hover:text-white hover:bg-[#1E2823]'
              }`}
            aria-label="View notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-3.5 h-3.5 px-0.5 rounded-full bg-[#D4AF37] text-[#0F1411] text-[9px] font-bold flex items-center justify-center">
                {unreadNotifCount}
              </span>
            )}
          </button>

          {/* Auth Button or User Avatar */}
          {isAuthenticated && user ? (
            <div
              onClick={() => setActiveTab('profile')}
              className="flex items-center gap-2 pl-2 border-l border-[#24322B] cursor-pointer hover:opacity-80 transition-opacity"
            >
              <Avatar name={user.fullName} size="sm" status={userStatus} />
              <div className="hidden xl:block text-left">
                <div className="text-xs font-bold text-white leading-tight">{user.fullName}</div>
                <div className="text-[10px] text-[#9AAFA5] font-mono">@{user.handle}</div>
              </div>
            </div>
          ) : (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<KeyRound className="w-3.5 h-3.5" />}
              onClick={() => setShowAuthModal(true)}
            >
              Sign In
            </Button>
          )}
        </div>
      </header>

      {/* Workspace Body: Sidebar + Main Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Sidebar */}
        <aside
          className={`w-64 border-r flex flex-col justify-between p-3 select-none transition-all ${isDarkMode ? 'bg-[#161E1A] border-[#24322B]' : 'bg-white border-[#E2E8E5]'
            } ${isMobileMenuOpen ? 'block fixed inset-y-0 left-0 z-40' : 'hidden md:flex'}`}
        >
          {/* Nav Items */}
          <div className="space-y-1">
            <div className="text-[10px] font-bold text-[#677E73] uppercase tracking-wider px-3 py-1">
              Main Menu
            </div>
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-all ${isActive
                    ? 'bg-[#0F5A38] text-white shadow-sm'
                    : 'text-[#9AAFA5] hover:text-white hover:bg-[#1C2722]'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={isActive ? 'text-[#D4AF37]' : ''}>{item.icon}</span>
                    <span>{item.label}</span>
                  </div>
                  {item.badgeCount && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${isActive
                        ? 'bg-[#D4AF37] text-[#141D18] font-bold'
                        : 'bg-[#0F5A38]/30 text-[#419E70] border border-[#0F5A38]/50'
                        }`}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom Card / System Info */}
          <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-[#9AAFA5]">Session</span>
              <Badge variant={isAuthenticated ? 'success' : 'neutral'} size="sm">{isAuthenticated ? 'ACTIVE' : 'SIGNED OUT'}</Badge>
            </div>
            <p className="text-[11px] text-[#677E73]">
              {isAuthenticated ? 'Authenticated account and device session are active.' : 'Sign in to open your conversations and account surfaces.'}
            </p>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 flex flex-col overflow-y-auto p-3 sm:p-4 lg:p-6 space-y-6" aria-label="ArewaLink workspace">
          {/* Breadcrumb & Section Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-[#24322B]">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#9AAFA5] mb-1">
                <span>ArewaLink Workspace</span>
                <span>/</span>
                <span className="text-[#D4AF37] font-semibold capitalize">{activeTab}</span>
              </div>
              <h1 className="text-lg font-bold text-white capitalize">
                {activeTab === 'conversations'
                  ? 'Messaging & Discussions'
                      : activeTab === 'status'
                        ? 'Status & Stories'
                  : activeTab === 'contacts'
                    ? 'Contacts & Identity Directory'
                    : activeTab === 'groups'
                      ? 'Groups & Community Channels'
                      : activeTab === 'calls'
                        ? 'WebRTC Voice & Video Calls'
                        : activeTab === 'profile' || activeTab === 'settings'
                          ? 'Personal Account & Identity'
                          : activeTab === 'status'
                            ? 'Status & Stories'
                            : 'Platform Settings & Privacy'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {activeTab === 'profile' && isAuthenticated ? (
                <Button
                  variant="destructive"
                  size="sm"
                  leftIcon={<LogOut className="w-3.5 h-3.5" />}
                  onClick={() => logout()}
                >
                  Sign Out
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => { }}
                >
                  {activeTab === 'conversations'
                    ? 'New Chat'
                    : activeTab === 'contacts'
                      ? 'Add Contact'
                      : activeTab === 'groups'
                        ? 'Create Group'
                        : activeTab === 'calls'
                          ? 'Start Call'
                          : activeTab === 'status'
                            ? 'New Status'
                            : 'Edit Profile'}
                </Button>
              )}
            </div>
          </div>

          {/* Module Content */}
          {!isAuthenticated ? (
            <section className="flex min-h-[420px] flex-1 items-center justify-center rounded-2xl border border-[#24322B] bg-[#161E1A] p-6 text-center" aria-labelledby="web-shell-auth-title">
              <div className="max-w-sm space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#0F5A38] text-[#D4AF37]"><KeyRound className="h-5 w-5" /></div>
                <div>
                  <h2 id="web-shell-auth-title" className="text-base font-bold text-white">Sign in to ArewaLink</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#9AAFA5]">Your conversations, sessions, and account tools are available after authentication.</p>
                </div>
                <Button variant="primary" size="sm" leftIcon={<KeyRound className="h-3.5 w-3.5" />} onClick={() => setShowAuthModal(true)}>Open sign in</Button>
              </div>
            </section>
          ) : activeTab === 'conversations' ? (
            <WebChatView />
          ) : null}

          {isAuthenticated && activeTab === 'status' && (
            <WebStatusView authHeader={authHeader} currentUserId={currentUserId} />
          )}

          {isAuthenticated && activeTab === 'notifications' && (
            <div className="h-full rounded-2xl border border-[#24322B] overflow-hidden">
              <WebNotificationsCenter
                userId={currentUserId}
                onNavigate={(deepLink) => {
                  if (deepLink.startsWith('/conversations')) {
                    setActiveTab('conversations');
                  } else if (deepLink.startsWith('/contacts')) {
                    setActiveTab('contacts');
                  }
                }}
              />
            </div>
          )}

          {isAuthenticated && activeTab === 'contacts' && (
            <WebContactsView />
          )}

          {isAuthenticated && activeTab === 'groups' && (
            <div className="space-y-6"><WebCommunitiesView /><WebChannelsView /></div>
          )}

          {isAuthenticated && (activeTab === 'profile' || activeTab === 'settings') && (
            <WebProfileView />
          )}

          {isAuthenticated && activeTab !== 'conversations' && activeTab !== 'status' && activeTab !== 'notifications' && activeTab !== 'contacts' && activeTab !== 'groups' && activeTab !== 'profile' && activeTab !== 'settings' && (
            <EmptyState
              title={`${activeTab.toUpperCase()} Module Ready`}
              description={`The shell for ${activeTab} is wired to the design system and ready for business logic in future steps.`}
            />
          )}
        </main>

        {/* Slide-over Notifications Drawer */}
        {isNotificationsDrawerOpen && (
          <aside className="w-96 border-l border-[#24322B] bg-[#0F1411] flex flex-col z-30 shadow-2xl transition-all">
            <WebNotificationsCenter
              userId={currentUserId}
              isDrawer
              onClose={() => setIsNotificationsDrawerOpen(false)}
              onNavigate={(deepLink) => {
                setIsNotificationsDrawerOpen(false);
                if (deepLink.startsWith('/conversations')) {
                  setActiveTab('conversations');
                } else if (deepLink.startsWith('/contacts')) {
                  setActiveTab('contacts');
                }
              }}
            />
          </aside>
        )}
      </div>
    </div>
  );
};
