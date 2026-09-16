import React, { useState } from 'react';
import {
  User,
  Shield,
  Smartphone,
  Laptop,
  Radio,
  LogOut,
  Trash2,
  Check,
  Edit3,
  Clock,
  Key,
  Globe,
  Lock,
  Eye,
  EyeOff,
  Bell,
  Palette,
  AlertTriangle,
  UserCheck,
  PhoneCall,
  MessageSquare,
  Sparkles,
  Info,
  ShieldAlert,
  Download,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Input,
  Card,
  CardHeader,
  ConfirmDialog,
  Divider,
} from '../../../../packages/design-system/src/index.ts';
import { useAuth } from '../../../../src/context/AuthContext.tsx';
import {
  DevicePlatform,
  PrivacyVisibility,
  ThemePreference,
  LanguagePreference,
  UserPrivacySettings,
  UserAccountSettings,
} from '../../../../packages/shared-types/src/index.ts';

type ProfileSubSection = 'profile' | 'privacy' | 'preferences' | 'sessions' | 'security' | 'management';

export const WebProfileView: React.FC = () => {
  const {
    user,
    session,
    activeSessions,
    logout,
    updateProfile,
    updatePrivacy,
    updateAccountSettings,
    changePassword,
    deactivateAccount,
    deleteAccount,
    revokeSession,
    revokeAllOtherSessions,
  } = useAuth();

  const [activeSection, setActiveSection] = useState<ProfileSubSection>('profile');

  // Profile Form State
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Privacy Settings State
  const [privacySettings, setPrivacySettings] = useState<UserPrivacySettings>(() => ({
    phoneNumberVisibility: user?.privacy?.phoneNumberVisibility || PrivacyVisibility.CONTACTS,
    lastSeenVisibility: user?.privacy?.lastSeenVisibility || PrivacyVisibility.EVERYONE,
    onlineStatusVisibility: user?.privacy?.onlineStatusVisibility || PrivacyVisibility.EVERYONE,
    profilePhotoVisibility: user?.privacy?.profilePhotoVisibility || PrivacyVisibility.EVERYONE,
    whoCanAddToGroups: user?.privacy?.whoCanAddToGroups || PrivacyVisibility.EVERYONE,
    whoCanCallMe: user?.privacy?.whoCanCallMe || PrivacyVisibility.EVERYONE,
    readReceiptsEnabled: user?.privacy?.readReceiptsEnabled ?? true,
  }));
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);

  // Account Preferences State
  const [accountSettings, setAccountSettings] = useState<UserAccountSettings>(() => ({
    themePreference: user?.settings?.themePreference || ThemePreference.DARK,
    languagePreference: user?.settings?.languagePreference || LanguagePreference.ENGLISH,
    notificationsEnabled: user?.settings?.notificationsEnabled ?? true,
    notificationSounds: user?.settings?.notificationSounds ?? true,
    messagePreviews: user?.settings?.messagePreviews ?? true,
    callNotifications: user?.settings?.callNotifications ?? true,
    autoDownloadMedia: user?.settings?.autoDownloadMedia ?? true,
  }));
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);

  // Security & Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [isChangingPass, setIsChangingPass] = useState(false);

  // Deactivation & Deletion State
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [deactivateReason, setDeactivateReason] = useState('Taking a break');
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmationPhrase, setDeleteConfirmationPhrase] = useState('');
  const [deleteReason, setDeleteReason] = useState('No longer using the platform');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Feedback Banner State
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showRevokeAllConfirm, setShowRevokeAllConfirm] = useState(false);

  if (!user) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-[#9AAFA5]">
        No authenticated profile loaded. Please sign in to view settings.
      </div>
    );
  }

  const triggerFeedback = (message: string, type: 'success' | 'error') => {
    setFeedback({ message, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    const res = await updateProfile({
      fullName,
      bio,
      statusMessage,
      avatarUrl: avatarUrl.trim() || undefined,
    });
    setIsSavingProfile(false);
    if (res.success) {
      triggerFeedback('Profile details updated successfully.', 'success');
    } else {
      triggerFeedback(res.error || 'Failed to update profile details', 'error');
    }
  };

  const handleSavePrivacy = async (updated: Partial<UserPrivacySettings>) => {
    const next = { ...privacySettings, ...updated };
    setPrivacySettings(next);
    setIsSavingPrivacy(true);
    const res = await updatePrivacy(next);
    setIsSavingPrivacy(false);
    if (res.success) {
      triggerFeedback('Privacy preferences updated.', 'success');
    } else {
      triggerFeedback(res.error || 'Failed to update privacy preferences', 'error');
    }
  };

  const handleSavePreferences = async (updated: Partial<UserAccountSettings>) => {
    const next = { ...accountSettings, ...updated };
    setAccountSettings(next);
    setIsSavingPreferences(true);
    const res = await updateAccountSettings(next);
    setIsSavingPreferences(false);
    if (res.success) {
      triggerFeedback('Account settings saved.', 'success');
    } else {
      triggerFeedback(res.error || 'Failed to update account settings', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      triggerFeedback('New password and confirmation do not match.', 'error');
      return;
    }

    setIsChangingPass(true);
    const res = await changePassword({
      currentPassword,
      newPassword,
    });
    setIsChangingPass(false);

    if (res.success) {
      triggerFeedback(`Password changed successfully! Revoked ${res.revokedSessionsCount || 0} other sessions for security.`, 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } else {
      triggerFeedback(res.error || 'Failed to change password. Check your current password.', 'error');
    }
  };

  const handleDeactivate = async () => {
    setIsDeactivating(true);
    const res = await deactivateAccount({
      password: deactivatePassword,
      reason: deactivateReason,
    });
    setIsDeactivating(false);
    if (res.success) {
      setShowDeactivateModal(false);
    } else {
      triggerFeedback(res.error || 'Deactivation failed. Check password.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationPhrase !== 'DELETE MY ACCOUNT') {
      triggerFeedback('You must type "DELETE MY ACCOUNT" exactly to proceed.', 'error');
      return;
    }

    setIsDeleting(true);
    const res = await deleteAccount({
      password: deletePassword,
      confirmationPhrase: deleteConfirmationPhrase,
      reason: deleteReason,
    });
    setIsDeleting(false);
    if (res.success) {
      setShowDeleteModal(false);
    } else {
      triggerFeedback(res.error || 'Deletion request failed. Check password.', 'error');
    }
  };

  const getPlatformIcon = (platform: DevicePlatform) => {
    if (platform === DevicePlatform.ANDROID || platform === DevicePlatform.IOS) {
      return <Smartphone className="w-4 h-4 text-[#419E70]" />;
    }
    return <Laptop className="w-4 h-4 text-[#D4AF37]" />;
  };

  const menuItems: Array<{ id: ProfileSubSection; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'profile', label: 'Profile Details', icon: <User className="w-4 h-4" /> },
    { id: 'privacy', label: 'Privacy & Visibility', icon: <Lock className="w-4 h-4" /> },
    { id: 'preferences', label: 'App & Language', icon: <Palette className="w-4 h-4" /> },
    { id: 'sessions', label: 'Devices & Sessions', icon: <Laptop className="w-4 h-4" />, badge: `${activeSessions.length}` },
    { id: 'security', label: 'Password & Security', icon: <Shield className="w-4 h-4" /> },
    { id: 'management', label: 'Account Management', icon: <AlertTriangle className="w-4 h-4" /> },
  ];

  return (
    <div className="h-full overflow-y-auto space-y-6 max-w-5xl mx-auto">
      {/* Identity Profile Banner Card */}
      <div className="p-6 rounded-2xl bg-[#161E1A] border border-[#24322B] flex flex-col md:flex-row items-center md:items-start justify-between gap-5">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
          <div className="relative">
            <Avatar name={user.fullName} size="xl" status="online" />
            {user.isVerified && (
              <div
                className="absolute -bottom-1 -right-1 w-6 h-6 bg-[#0F5A38] border-2 border-[#161E1A] rounded-full flex items-center justify-center text-[#D4AF37]"
                title="Verified Account"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <h1 className="text-xl font-bold text-white">{user.fullName}</h1>
              <Badge
                variant={user.role === 'admin' ? 'accent' : user.role === 'moderator' ? 'primary' : 'neutral'}
                size="md"
              >
                {user.role.toUpperCase()}
              </Badge>
            </div>
            <p className="text-sm font-mono text-[#D4AF37]">@{user.handle}</p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-[#9AAFA5] font-mono pt-1">
              <span>{user.phoneNumber}</span>
              {user.email && (
                <>
                  <span>•</span>
                  <span>{user.email}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="destructive"
            size="sm"
            leftIcon={<LogOut className="w-4 h-4" />}
            onClick={() => setShowLogoutConfirm(true)}
          >
            Sign Out
          </Button>
        </div>
      </div>

      {/* Feedback Notification Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 transition-all ${
            feedback.type === 'success'
              ? 'bg-[#0F5A38]/20 border-[#0F5A38] text-[#419E70]'
              : 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
          }`}
        >
          {feedback.type === 'success' ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Settings Navigation & Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Settings Navigation Column */}
        <div className="space-y-1.5 p-2 rounded-xl bg-[#161E1A] border border-[#24322B] h-fit">
          <div className="text-[10px] font-bold text-[#677E73] uppercase tracking-wider px-3 py-1.5">
            Settings & Privacy
          </div>
          {menuItems.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#0F5A38] text-white shadow-sm'
                    : 'text-[#9AAFA5] hover:text-white hover:bg-[#1C2722]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={isActive ? 'text-[#D4AF37]' : ''}>{item.icon}</span>
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-[#D4AF37] text-[#141D18] font-bold'
                        : 'bg-[#0F5A38]/30 text-[#419E70]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Settings Details Viewport */}
        <div className="lg:col-span-3 space-y-6">
          {/* 1. PROFILE DETAILS */}
          {activeSection === 'profile' && (
            <Card
            >
              <CardHeader
                title="Personal Identity & Profile"
                subtitle="Manage your public information visible across chats and contact cards"
              />
              <form onSubmit={handleSaveProfile} className="space-y-4 pt-2">
                <Input
                  label="Display Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Amina Yusuf"
                  fullWidth
                  required
                />

                <Input
                  label="Status Message"
                  value={statusMessage}
                  onChange={(e) => setStatusMessage(e.target.value)}
                  placeholder="e.g. Working on a project in Kano 💻"
                  hint="Short status visible on contact lists and profiles (max 160 chars)"
                  fullWidth
                />

                <Input
                  label="Bio / About"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  multiline
                  rows={3}
                  placeholder="Share a short introduction with other community members..."
                  hint={`${bio.length}/300 characters`}
                  fullWidth
                />

                <Input
                  label="Custom Avatar URL (Optional)"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  hint="Direct image link or leave blank to use your name initials"
                  fullWidth
                />

                <div className="pt-2 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    isLoading={isSavingProfile}
                    leftIcon={<Edit3 className="w-4 h-4" />}
                  >
                    Save Profile Changes
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* 2. PRIVACY & VISIBILITY */}
          {activeSection === 'privacy' && (
            <Card
            >
              <CardHeader
                title="Privacy Foundation & Visibility"
                subtitle="Control who can see your personal contact details, presence, and activity"
              />
              <div className="space-y-5 pt-2">
                {/* Privacy Callout */}
                <div className="p-3.5 rounded-xl bg-[#0F1411] border border-[#24322B] flex items-start gap-3">
                  <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#9AAFA5] leading-relaxed">
                    Privacy controls are server-enforced and synchronized across all active devices. Setting a feature to "Nobody" respects mutual reciprocity.
                  </p>
                </div>

                {/* Visibility Controls Grid */}
                <div className="space-y-4 divide-y divide-[#24322B]">
                  {/* Phone Number Visibility */}
                  <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">Phone Number Visibility</div>
                      <div className="text-[11px] text-[#9AAFA5]">Who can discover your profile using your phone number</div>
                    </div>
                    <select
                      value={privacySettings.phoneNumberVisibility}
                      onChange={(e) =>
                        handleSavePrivacy({ phoneNumberVisibility: e.target.value as PrivacyVisibility })
                      }
                      className="bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-1.5 text-xs text-[#D2E8DD] focus:outline-none focus:border-[#0F5A38]"
                    >
                      <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                      <option value={PrivacyVisibility.CONTACTS}>My Contacts Only</option>
                      <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                    </select>
                  </div>

                  {/* Last Seen Visibility */}
                  <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">Last Seen Timestamp</div>
                      <div className="text-[11px] text-[#9AAFA5]">Who can see when you were last active on the platform</div>
                    </div>
                    <select
                      value={privacySettings.lastSeenVisibility}
                      onChange={(e) =>
                        handleSavePrivacy({ lastSeenVisibility: e.target.value as PrivacyVisibility })
                      }
                      className="bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-1.5 text-xs text-[#D2E8DD] focus:outline-none focus:border-[#0F5A38]"
                    >
                      <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                      <option value={PrivacyVisibility.CONTACTS}>My Contacts Only</option>
                      <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                    </select>
                  </div>

                  {/* Online Status Visibility */}
                  <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">Online Presence Status</div>
                      <div className="text-[11px] text-[#9AAFA5]">Who can see your live green online presence indicator</div>
                    </div>
                    <select
                      value={privacySettings.onlineStatusVisibility}
                      onChange={(e) =>
                        handleSavePrivacy({ onlineStatusVisibility: e.target.value as PrivacyVisibility })
                      }
                      className="bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-1.5 text-xs text-[#D2E8DD] focus:outline-none focus:border-[#0F5A38]"
                    >
                      <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                      <option value={PrivacyVisibility.CONTACTS}>My Contacts Only</option>
                      <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                    </select>
                  </div>

                  {/* Profile Photo Visibility */}
                  <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">Profile Photo Visibility</div>
                      <div className="text-[11px] text-[#9AAFA5]">Who can view your profile avatar image</div>
                    </div>
                    <select
                      value={privacySettings.profilePhotoVisibility}
                      onChange={(e) =>
                        handleSavePrivacy({ profilePhotoVisibility: e.target.value as PrivacyVisibility })
                      }
                      className="bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-1.5 text-xs text-[#D2E8DD] focus:outline-none focus:border-[#0F5A38]"
                    >
                      <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                      <option value={PrivacyVisibility.CONTACTS}>My Contacts Only</option>
                      <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                    </select>
                  </div>

                  {/* Group Invitations */}
                  <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">Group & Channel Adds</div>
                      <div className="text-[11px] text-[#9AAFA5]">Who can directly add you to community groups</div>
                    </div>
                    <select
                      value={privacySettings.whoCanAddToGroups}
                      onChange={(e) =>
                        handleSavePrivacy({ whoCanAddToGroups: e.target.value as PrivacyVisibility })
                      }
                      className="bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-1.5 text-xs text-[#D2E8DD] focus:outline-none focus:border-[#0F5A38]"
                    >
                      <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                      <option value={PrivacyVisibility.CONTACTS}>My Contacts Only</option>
                      <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                    </select>
                  </div>

                  {/* Voice / Video Call Permissions */}
                  <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-white">Voice & Video Calls</div>
                      <div className="text-[11px] text-[#9AAFA5]">Who can initiate WebRTC audio and video calls to your devices</div>
                    </div>
                    <select
                      value={privacySettings.whoCanCallMe}
                      onChange={(e) =>
                        handleSavePrivacy({ whoCanCallMe: e.target.value as PrivacyVisibility })
                      }
                      className="bg-[#0F1411] border border-[#24322B] rounded-lg px-3 py-1.5 text-xs text-[#D2E8DD] focus:outline-none focus:border-[#0F5A38]"
                    >
                      <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                      <option value={PrivacyVisibility.CONTACTS}>My Contacts Only</option>
                      <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                    </select>
                  </div>

                  {/* Read Receipts */}
                  <div className="pt-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold text-white">Read Receipts</div>
                      <div className="text-[11px] text-[#9AAFA5]">
                        Show double checkmarks when messages are read. If turned off, you won't see read receipts from others.
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={privacySettings.readReceiptsEnabled}
                        onChange={(e) => handleSavePrivacy({ readReceiptsEnabled: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#24322B] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0F5A38]"></div>
                    </label>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* 3. APP PREFERENCES & LANGUAGE */}
          {activeSection === 'preferences' && (
            <Card
            >
              <CardHeader
                title="Application Preferences & Appearance"
                subtitle="Personalize your theme, language, and notification behavior"
              />
              <div className="space-y-5 pt-2">
                {/* Theme Mode */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-white">Interface Theme</div>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { id: ThemePreference.DARK, label: 'Dark Mode', desc: 'Calm green & dark tones' },
                      { id: ThemePreference.LIGHT, label: 'Light Mode', desc: 'High-contrast light' },
                      { id: ThemePreference.SYSTEM, label: 'System Default', desc: 'Sync with OS' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSavePreferences({ themePreference: t.id })}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          accountSettings.themePreference === t.id
                            ? 'bg-[#0F5A38]/20 border-[#0F5A38] text-white'
                            : 'bg-[#0F1411] border-[#24322B] text-[#9AAFA5] hover:border-[#677E73]'
                        }`}
                      >
                        <div className="text-xs font-bold">{t.label}</div>
                        <div className="text-[10px] text-[#677E73]">{t.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <Divider />

                {/* Language Preference */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-white">Preferred Language</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { id: LanguagePreference.ENGLISH, name: 'English', native: 'English' },
                      { id: LanguagePreference.HAUSA, name: 'Hausa', native: 'Harshen Hausa' },
                      { id: LanguagePreference.ARABIC, name: 'Arabic', native: 'العربية' },
                      { id: LanguagePreference.FRENCH, name: 'French', native: 'Français' },
                    ].map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => handleSavePreferences({ languagePreference: lang.id })}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          accountSettings.languagePreference === lang.id
                            ? 'bg-[#0F5A38]/20 border-[#0F5A38] text-white'
                            : 'bg-[#0F1411] border-[#24322B] text-[#9AAFA5] hover:border-[#677E73]'
                        }`}
                      >
                        <div className="text-xs font-bold">{lang.name}</div>
                        <div className="text-[10px] text-[#D4AF37] font-medium">{lang.native}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <Divider />

                {/* Notification Toggles */}
                <div className="space-y-3">
                  <div className="text-xs font-bold text-white">Notification Foundation</div>

                  <div className="space-y-2.5">
                    {[
                      {
                        key: 'notificationsEnabled',
                        label: 'Push Notifications',
                        desc: 'Receive alerts when messages arrive while idle',
                        checked: accountSettings.notificationsEnabled,
                      },
                      {
                        key: 'notificationSounds',
                        label: 'Notification Audio Alerts',
                        desc: 'Play tone on incoming chat and group activity',
                        checked: accountSettings.notificationSounds,
                      },
                      {
                        key: 'messagePreviews',
                        label: 'Message Previews',
                        desc: 'Display sender name and text snippet in banner notifications',
                        checked: accountSettings.messagePreviews,
                      },
                      {
                        key: 'callNotifications',
                        label: 'Incoming Call Rings',
                        desc: 'Ring loudly on incoming audio/video call invitations',
                        checked: accountSettings.callNotifications,
                      },
                      {
                        key: 'autoDownloadMedia',
                        label: 'Auto-Download Media on Wi-Fi',
                        desc: 'Automatically download received photos and voice notes',
                        checked: accountSettings.autoDownloadMedia,
                      },
                    ].map((item) => (
                      <div
                        key={item.key}
                        className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">{item.label}</div>
                          <div className="text-[11px] text-[#9AAFA5]">{item.desc}</div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={(e) =>
                              handleSavePreferences({ [item.key]: e.target.checked } as any)
                            }
                            className="sr-only peer"
                          />
                          <div className="w-10 h-5 bg-[#24322B] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F5A38]"></div>
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* 4. ACTIVE SESSIONS & DEVICES */}
          {activeSection === 'sessions' && (
            <Card
            >
              <CardHeader
                title="Active Multi-Device Sessions"
                subtitle="Manage all phones, computers, and tablets currently authenticated to your account"
              />
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between text-xs text-[#9AAFA5] pb-2 border-b border-[#24322B]">
                  <span>Connected Devices ({activeSessions.length})</span>
                  {activeSessions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowRevokeAllConfirm(true)}
                      className="text-xs text-[#EF4444] hover:underline font-semibold"
                    >
                      Revoke All Other Sessions
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {activeSessions.map((s) => {
                    const isCurrent = session?.id === s.id;
                    return (
                      <div
                        key={s.id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                          isCurrent
                            ? 'bg-[#0F1411] border-[#0F5A38]'
                            : 'bg-[#121915] border-[#24322B]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <div className="p-2.5 rounded-lg bg-[#1E2823]">
                            {getPlatformIcon(s.platform)}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-white flex items-center gap-2">
                              <span>{s.deviceName}</span>
                              {isCurrent && (
                                <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 px-1.5 py-0.5 rounded border border-[#D4AF37]/30">
                                  THIS DEVICE
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#9AAFA5] font-mono flex items-center gap-2 mt-0.5">
                              <span>IP: {s.ipAddress}</span>
                              <span>•</span>
                              <span>Last active: {new Date(s.lastActiveAt).toLocaleString()}</span>
                            </div>
                          </div>
                        </div>

                        {!isCurrent && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => revokeSession(s.id)}
                            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                          >
                            Revoke
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </Card>
          )}

          {/* 5. PASSWORD & CRYPTOGRAPHIC SECURITY */}
          {activeSection === 'security' && (
            <Card
            >
              <CardHeader
                title="Password & Cryptographic Security"
                subtitle="Update your PBKDF2-SHA512 password and view encryption integrity"
              />
              <div className="space-y-6 pt-2">
                {/* Change Password Form */}
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="text-xs font-bold text-white uppercase tracking-wider">
                    Change Account Password
                  </div>

                  <div className="space-y-3">
                    <div className="relative">
                      <Input
                        label="Current Password"
                        type={showCurrentPass ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        fullWidth
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPass(!showCurrentPass)}
                        className="absolute right-3 top-8 text-[#9AAFA5] hover:text-white"
                      >
                        {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="relative">
                      <Input
                        label="New Password"
                        type={showNewPass ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters (at least 1 letter and 1 number)"
                        fullWidth
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPass(!showNewPass)}
                        className="absolute right-3 top-8 text-[#9AAFA5] hover:text-white"
                      >
                        {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <Input
                      label="Confirm New Password"
                      type={showNewPass ? 'text' : 'password'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Repeat new password"
                      fullWidth
                      required
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      isLoading={isChangingPass}
                      leftIcon={<Key className="w-4 h-4" />}
                    >
                      Update Password & Revoke Other Sessions
                    </Button>
                  </div>
                </form>

                <Divider />

                {/* E2E Security Badge */}
                <div className="p-4 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#10B981]" />
                      <span className="text-xs font-bold text-white">Signal Protocol Double Ratchet</span>
                    </div>
                    <Badge variant="success" size="sm">E2EE ACTIVE</Badge>
                  </div>
                  <p className="text-[11px] text-[#9AAFA5] leading-relaxed">
                    Personal conversations, audio calls, and media payloads are end-to-end encrypted. Cryptographic keys are generated on-device and never transmitted to the central server.
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* 6. ACCOUNT MANAGEMENT (DEACTIVATION / DELETION) */}
          {activeSection === 'management' && (
            <Card
            >
              <CardHeader
                title="Account Management Foundation"
                subtitle="Safely manage account lifecycle, temporary deactivations, or permanent deletion"
              />
              <div className="space-y-6 pt-2">
                {/* Deactivation Box */}
                <div className="p-4 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#D4AF37]" />
                        Deactivate Account (Temporary)
                      </div>
                      <p className="text-[11px] text-[#9AAFA5] mt-1 leading-relaxed">
                        Deactivating hides your profile, status, and contact visibility from other users. You can reactivate anytime simply by logging back in with your credentials.
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowDeactivateModal(true)}
                    >
                      Deactivate
                    </Button>
                  </div>
                </div>

                {/* Permanent Deletion Box */}
                <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold text-[#EF4444] flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
                        Permanent Account Deletion (30-Day Grace Period)
                      </div>
                      <p className="text-[11px] text-[#9AAFA5] mt-1 leading-relaxed">
                        Submitting an account deletion request schedules permanent erasure of your account, device sessions, and personal identity. Includes a 30-day grace period.
                      </p>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setShowDeleteModal(true)}
                    >
                      Request Deletion
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Confirmation & Action Dialogs */}

      {/* Logout Dialog */}
      <ConfirmDialog
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={async () => {
          setShowLogoutConfirm(false);
          await logout(false);
        }}
        title="Sign Out of ArewaLink"
        message="Are you sure you want to sign out of this browser device?"
        confirmText="Sign Out"
        variant="danger"
      />

      {/* Revoke All Sessions Dialog */}
      <ConfirmDialog
        isOpen={showRevokeAllConfirm}
        onClose={() => setShowRevokeAllConfirm(false)}
        onConfirm={async () => {
          setShowRevokeAllConfirm(false);
          const res = await revokeAllOtherSessions();
          triggerFeedback(`Revoked ${res.count} other sessions successfully.`, 'success');
        }}
        title="Revoke All Other Sessions?"
        message="This will immediately invalidate access tokens on all your connected devices except this current session."
        confirmText="Revoke All Others"
        variant="danger"
      />

      {/* Deactivate Account Modal */}
      {showDeactivateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#161E1A] border border-[#24322B] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-[#D4AF37]" />
              <span>Confirm Account Deactivation</span>
            </div>
            <p className="text-xs text-[#9AAFA5] leading-relaxed">
              Your profile will be hidden from contact lists. You can easily reactivate by logging in anytime. Please enter your password to confirm:
            </p>

            <div className="space-y-3">
              <Input
                label="Reason (Optional)"
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="e.g. Taking a temporary break"
                className="!text-xs"
              />

              <Input
                label="Confirm Password"
                type="password"
                value={deactivatePassword}
                onChange={(e) => setDeactivatePassword(e.target.value)}
                placeholder="Enter password"
                className="!text-xs"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowDeactivateModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                isLoading={isDeactivating}
                onClick={handleDeactivate}
              >
                Deactivate Account
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Deletion Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#161E1A] border border-[#EF4444]/40 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-[#EF4444] font-bold text-sm">
              <ShieldAlert className="w-5 h-5" />
              <span>Permanent Account Deletion Request</span>
            </div>
            <p className="text-xs text-[#9AAFA5] leading-relaxed">
              This action will schedule irreversible erasure of your account after 30 days. To proceed, type <span className="font-mono text-white font-bold">DELETE MY ACCOUNT</span> and confirm your password:
            </p>

            <div className="space-y-3">
              <Input
                label='Type "DELETE MY ACCOUNT"'
                value={deleteConfirmationPhrase}
                onChange={(e) => setDeleteConfirmationPhrase(e.target.value)}
                placeholder="DELETE MY ACCOUNT"
                className="!text-xs font-mono"
                required
              />

              <Input
                label="Confirm Password"
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter password"
                className="!text-xs"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowDeleteModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                isLoading={isDeleting}
                disabled={deleteConfirmationPhrase !== 'DELETE MY ACCOUNT' || !deletePassword}
                onClick={handleDeleteAccount}
              >
                Schedule Deletion
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
