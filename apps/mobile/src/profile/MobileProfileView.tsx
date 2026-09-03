import React, { useState } from 'react';
import {
  User,
  Shield,
  Smartphone,
  Laptop,
  LogOut,
  Trash2,
  Check,
  Edit2,
  Lock,
  Globe,
  Radio,
  Clock,
  Sparkles,
  Eye,
  EyeOff,
  Bell,
  Palette,
  AlertTriangle,
  ChevronRight,
  ShieldAlert,
  Key,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Input,
  PresenceIndicator,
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

type MobileSection = 'overview' | 'edit_profile' | 'privacy' | 'preferences' | 'sessions' | 'security' | 'danger';

export const MobileProfileView: React.FC = () => {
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

  const [currentSection, setCurrentSection] = useState<MobileSection>('overview');

  // Edit Profile Form
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || '');
  const [isSaving, setIsSaving] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Privacy State
  const [privacySettings, setPrivacySettings] = useState<UserPrivacySettings>(() => ({
    phoneNumberVisibility: user?.privacy?.phoneNumberVisibility || PrivacyVisibility.CONTACTS,
    lastSeenVisibility: user?.privacy?.lastSeenVisibility || PrivacyVisibility.EVERYONE,
    onlineStatusVisibility: user?.privacy?.onlineStatusVisibility || PrivacyVisibility.EVERYONE,
    profilePhotoVisibility: user?.privacy?.profilePhotoVisibility || PrivacyVisibility.EVERYONE,
    whoCanAddToGroups: user?.privacy?.whoCanAddToGroups || PrivacyVisibility.EVERYONE,
    whoCanCallMe: user?.privacy?.whoCanCallMe || PrivacyVisibility.EVERYONE,
    readReceiptsEnabled: user?.privacy?.readReceiptsEnabled ?? true,
  }));

  // Preferences State
  const [accountSettings, setAccountSettings] = useState<UserAccountSettings>(() => ({
    themePreference: user?.settings?.themePreference || ThemePreference.DARK,
    languagePreference: user?.settings?.languagePreference || LanguagePreference.ENGLISH,
    notificationsEnabled: user?.settings?.notificationsEnabled ?? true,
    notificationSounds: user?.settings?.notificationSounds ?? true,
    messagePreviews: user?.settings?.messagePreviews ?? true,
    callNotifications: user?.settings?.callNotifications ?? true,
    autoDownloadMedia: user?.settings?.autoDownloadMedia ?? true,
  }));

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPass, setIsChangingPass] = useState(false);

  // Danger Modals
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmationPhrase, setDeleteConfirmationPhrase] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  if (!user) {
    return (
      <div className="p-4 text-center text-xs text-[#9AAFA5]">
        No active profile session found.
      </div>
    );
  }

  const notify = (text: string, type: 'success' | 'error') => {
    setBannerNotice({ text, type });
    setTimeout(() => setBannerNotice(null), 3000);
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    const res = await updateProfile({
      fullName,
      bio,
      statusMessage,
    });
    setIsSaving(false);
    if (res.success) {
      notify('Profile updated!', 'success');
      setCurrentSection('overview');
    } else {
      notify(res.error || 'Failed to update profile', 'error');
    }
  };

  const handleSavePrivacy = async (updated: Partial<UserPrivacySettings>) => {
    const next = { ...privacySettings, ...updated };
    setPrivacySettings(next);
    const res = await updatePrivacy(next);
    if (res.success) {
      notify('Privacy saved', 'success');
    } else {
      notify(res.error || 'Failed to update privacy', 'error');
    }
  };

  const handleSavePreferences = async (updated: Partial<UserAccountSettings>) => {
    const next = { ...accountSettings, ...updated };
    setAccountSettings(next);
    const res = await updateAccountSettings(next);
    if (res.success) {
      notify('Preferences saved', 'success');
    } else {
      notify(res.error || 'Failed to update preferences', 'error');
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      notify('Passwords do not match', 'error');
      return;
    }
    setIsChangingPass(true);
    const res = await changePassword({
      currentPassword,
      newPassword,
    });
    setIsChangingPass(false);
    if (res.success) {
      notify('Password changed successfully!', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCurrentSection('overview');
    } else {
      notify(res.error || 'Failed to change password', 'error');
    }
  };

  const handleDeactivate = async () => {
    const res = await deactivateAccount({
      password: deactivatePassword,
      reason: 'Mobile user deactivation',
    });
    if (res.success) {
      setShowDeactivateModal(false);
    } else {
      notify(res.error || 'Deactivation failed. Check password.', 'error');
    }
  };

  const handleDelete = async () => {
    if (deleteConfirmationPhrase !== 'DELETE MY ACCOUNT') {
      notify('Confirmation phrase must be DELETE MY ACCOUNT', 'error');
      return;
    }
    const res = await deleteAccount({
      password: deletePassword,
      confirmationPhrase: deleteConfirmationPhrase,
    });
    if (res.success) {
      setShowDeleteModal(false);
    } else {
      notify(res.error || 'Deletion failed. Check password.', 'error');
    }
  };

  const getPlatformIcon = (platform: string) => {
    if (platform === 'android' || platform === 'ios') {
      return <Smartphone className="w-3.5 h-3.5 text-[#419E70]" />;
    }
    return <Laptop className="w-3.5 h-3.5 text-[#D4AF37]" />;
  };

  return (
    <div className="space-y-3.5 select-none pb-6">
      {/* Toast Notice */}
      {bannerNotice && (
        <div
          className={`p-2 rounded-xl text-[11px] text-center font-medium border ${
            bannerNotice.type === 'success'
              ? 'bg-[#0F5A38]/30 border-[#0F5A38] text-[#419E70]'
              : 'bg-[#EF4444]/30 border-[#EF4444] text-[#EF4444]'
          }`}
        >
          {bannerNotice.text}
        </div>
      )}

      {/* OVERVIEW SCREEN */}
      {currentSection === 'overview' && (
        <div className="space-y-3">
          {/* Identity Header Card */}
          <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] text-center space-y-2.5">
            <div className="relative inline-block">
              <Avatar name={user.fullName} size="xl" status="online" />
              {user.isVerified && (
                <div className="absolute bottom-0 right-0 w-5 h-5 bg-[#0F5A38] border-2 border-[#161E1A] rounded-full flex items-center justify-center text-[#D4AF37]">
                  <Check className="w-3 h-3 stroke-[3]" />
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-center gap-1.5">
                <h2 className="text-base font-bold text-white">{user.fullName}</h2>
                <Badge
                  variant={user.role === 'admin' ? 'accent' : user.role === 'moderator' ? 'primary' : 'neutral'}
                  size="sm"
                >
                  {user.role.toUpperCase()}
                </Badge>
              </div>
              <p className="text-xs text-[#D4AF37] font-mono">@{user.handle}</p>
              <p className="text-[11px] text-[#9AAFA5] font-mono mt-0.5">{user.phoneNumber}</p>
            </div>

            {user.statusMessage && (
              <p className="text-xs text-[#D2E8DD] italic px-2 py-1 rounded-lg bg-[#0F1411] border border-[#24322B]">
                "{user.statusMessage}"
              </p>
            )}

            <Button
              variant="outline"
              size="sm"
              fullWidth
              leftIcon={<Edit2 className="w-3.5 h-3.5" />}
              onClick={() => {
                setFullName(user.fullName);
                setBio(user.bio || '');
                setStatusMessage(user.statusMessage || '');
                setCurrentSection('edit_profile');
              }}
            >
              Edit Profile
            </Button>
          </div>

          {/* Quick Menu Options */}
          <div className="p-2 rounded-2xl bg-[#161E1A] border border-[#24322B] divide-y divide-[#24322B]">
            {[
              { id: 'privacy', label: 'Privacy & Visibility', desc: 'Who can see your number, last seen', icon: <Lock className="w-4 h-4 text-[#419E70]" /> },
              { id: 'preferences', label: 'App & Language', desc: 'Theme, Hausa/English, alerts', icon: <Palette className="w-4 h-4 text-[#D4AF37]" /> },
              { id: 'sessions', label: 'Active Devices', desc: `${activeSessions.length} connected device(s)`, icon: <Smartphone className="w-4 h-4 text-[#60A5FA]" /> },
              { id: 'security', label: 'Security & Password', desc: 'Change password, E2EE keys', icon: <Shield className="w-4 h-4 text-[#34D399]" /> },
              { id: 'danger', label: 'Account Management', desc: 'Deactivate or delete account', icon: <AlertTriangle className="w-4 h-4 text-[#F87171]" /> },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setCurrentSection(m.id as MobileSection)}
                className="w-full p-2.5 flex items-center justify-between text-left hover:bg-[#1C2722] rounded-xl transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[#0F1411] border border-[#24322B]">
                    {m.icon}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">{m.label}</div>
                    <div className="text-[10px] text-[#9AAFA5]">{m.desc}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#677E73]" />
              </button>
            ))}
          </div>

          {/* Sign Out Button */}
          <Button
            variant="destructive"
            size="md"
            fullWidth
            leftIcon={<LogOut className="w-4 h-4" />}
            onClick={() => setShowLogoutConfirm(true)}
          >
            Sign Out
          </Button>
        </div>
      )}

      {/* EDIT PROFILE SUBSECTION */}
      {currentSection === 'edit_profile' && (
        <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
            <span className="text-xs font-bold text-white">Edit Profile</span>
            <button
              onClick={() => setCurrentSection('overview')}
              className="text-xs text-[#9AAFA5] hover:text-white"
            >
              Cancel
            </button>
          </div>

          <Input
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="!text-xs"
          />
          <Input
            label="Status Message"
            value={statusMessage}
            onChange={(e) => setStatusMessage(e.target.value)}
            placeholder="Available for calls"
            className="!text-xs"
          />
          <Input
            label="Bio / About"
            multiline
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell contacts about yourself"
            className="!text-xs"
          />

          <Button
            variant="primary"
            size="sm"
            fullWidth
            isLoading={isSaving}
            onClick={handleSaveProfile}
          >
            Save Changes
          </Button>
        </div>
      )}

      {/* PRIVACY SUBSECTION */}
      {currentSection === 'privacy' && (
        <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
            <span className="text-xs font-bold text-white">Privacy & Visibility</span>
            <button
              onClick={() => setCurrentSection('overview')}
              className="text-xs text-[#D4AF37] font-semibold"
            >
              Back
            </button>
          </div>

          <div className="space-y-3">
            {[
              { key: 'phoneNumberVisibility', label: 'Phone Number' },
              { key: 'lastSeenVisibility', label: 'Last Seen' },
              { key: 'onlineStatusVisibility', label: 'Online Status' },
              { key: 'profilePhotoVisibility', label: 'Profile Photo' },
              { key: 'whoCanAddToGroups', label: 'Group Adds' },
              { key: 'whoCanCallMe', label: 'Audio/Video Calls' },
            ].map((p) => (
              <div key={p.key} className="flex items-center justify-between">
                <span className="text-xs text-white">{p.label}</span>
                <select
                  value={(privacySettings as any)[p.key]}
                  onChange={(e) =>
                    handleSavePrivacy({ [p.key]: e.target.value as PrivacyVisibility })
                  }
                  className="bg-[#0F1411] border border-[#24322B] rounded-lg px-2 py-1 text-xs text-[#D2E8DD]"
                >
                  <option value={PrivacyVisibility.EVERYONE}>Everyone</option>
                  <option value={PrivacyVisibility.CONTACTS}>Contacts</option>
                  <option value={PrivacyVisibility.NOBODY}>Nobody</option>
                </select>
              </div>
            ))}

            <div className="pt-2 border-t border-[#24322B] flex items-center justify-between">
              <div>
                <div className="text-xs text-white">Read Receipts</div>
                <div className="text-[10px] text-[#9AAFA5]">Blue checkmarks on messages</div>
              </div>
              <input
                type="checkbox"
                checked={privacySettings.readReceiptsEnabled}
                onChange={(e) => handleSavePrivacy({ readReceiptsEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#0F5A38]"
              />
            </div>
          </div>
        </div>
      )}

      {/* PREFERENCES SUBSECTION */}
      {currentSection === 'preferences' && (
        <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
            <span className="text-xs font-bold text-white">App Preferences</span>
            <button
              onClick={() => setCurrentSection('overview')}
              className="text-xs text-[#D4AF37] font-semibold"
            >
              Back
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <span className="text-xs font-bold text-white">Theme</span>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {[ThemePreference.DARK, ThemePreference.LIGHT, ThemePreference.SYSTEM].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleSavePreferences({ themePreference: t })}
                    className={`py-1.5 text-center text-xs rounded-lg border capitalize ${
                      accountSettings.themePreference === t
                        ? 'bg-[#0F5A38] text-white border-[#0F5A38]'
                        : 'bg-[#0F1411] text-[#9AAFA5] border-[#24322B]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-xs font-bold text-white">Language</span>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {[
                  { id: LanguagePreference.ENGLISH, name: 'English' },
                  { id: LanguagePreference.HAUSA, name: 'Hausa' },
                  { id: LanguagePreference.ARABIC, name: 'العربية' },
                  { id: LanguagePreference.FRENCH, name: 'Français' },
                ].map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => handleSavePreferences({ languagePreference: l.id })}
                    className={`py-1.5 text-center text-xs rounded-lg border ${
                      accountSettings.languagePreference === l.id
                        ? 'bg-[#0F5A38] text-white border-[#0F5A38]'
                        : 'bg-[#0F1411] text-[#9AAFA5] border-[#24322B]'
                    }`}
                  >
                    {l.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#24322B]">
              {[
                { key: 'notificationsEnabled', label: 'Push Notifications' },
                { key: 'notificationSounds', label: 'Sound Alerts' },
                { key: 'messagePreviews', label: 'Message Previews' },
                { key: 'autoDownloadMedia', label: 'Auto-download Wi-Fi Media' },
              ].map((n) => (
                <div key={n.key} className="flex items-center justify-between text-xs text-white">
                  <span>{n.label}</span>
                  <input
                    type="checkbox"
                    checked={(accountSettings as any)[n.key]}
                    onChange={(e) =>
                      handleSavePreferences({ [n.key]: e.target.checked } as any)
                    }
                    className="w-4 h-4 accent-[#0F5A38]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SESSIONS SUBSECTION */}
      {currentSection === 'sessions' && (
        <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
            <span className="text-xs font-bold text-white">Connected Devices ({activeSessions.length})</span>
            <button
              onClick={() => setCurrentSection('overview')}
              className="text-xs text-[#D4AF37] font-semibold"
            >
              Back
            </button>
          </div>

          <div className="space-y-2">
            {activeSessions.map((s) => {
              const isCurrent = session?.id === s.id;
              return (
                <div
                  key={s.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between text-left ${
                    isCurrent ? 'bg-[#0F1411] border-[#0F5A38]' : 'bg-[#121915] border-[#24322B]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-[#1E2823]">
                      {getPlatformIcon(s.platform)}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <span>{s.deviceName}</span>
                        {isCurrent && (
                          <span className="text-[9px] font-mono text-[#D4AF37]">CURRENT</span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#9AAFA5] font-mono">
                        IP: {s.ipAddress}
                      </div>
                    </div>
                  </div>

                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => revokeSession(s.id)}
                      className="p-1.5 text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {activeSessions.length > 1 && (
            <Button
              variant="destructive"
              size="sm"
              fullWidth
              onClick={async () => {
                await revokeAllOtherSessions();
                notify('Revoked all other sessions', 'success');
              }}
            >
              Revoke All Other Devices
            </Button>
          )}
        </div>
      )}

      {/* SECURITY SUBSECTION */}
      {currentSection === 'security' && (
        <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
            <span className="text-xs font-bold text-white">Change Password</span>
            <button
              onClick={() => setCurrentSection('overview')}
              className="text-xs text-[#D4AF37] font-semibold"
            >
              Back
            </button>
          </div>

          <Input
            label="Current Password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="!text-xs"
          />
          <Input
            label="New Password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min 8 chars, letter + number"
            className="!text-xs"
          />
          <Input
            label="Confirm New Password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="!text-xs"
          />

          <Button
            variant="primary"
            size="sm"
            fullWidth
            isLoading={isChangingPass}
            onClick={handleChangePassword}
          >
            Update Password
          </Button>
        </div>
      )}

      {/* DANGER / ACCOUNT MANAGEMENT SUBSECTION */}
      {currentSection === 'danger' && (
        <div className="p-4 rounded-2xl bg-[#161E1A] border border-[#24322B] space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#24322B]">
            <span className="text-xs font-bold text-white">Account Lifecycle</span>
            <button
              onClick={() => setCurrentSection('overview')}
              className="text-xs text-[#D4AF37] font-semibold"
            >
              Back
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-2">
            <div className="text-xs font-bold text-white">Deactivate Account (Temporary)</div>
            <p className="text-[11px] text-[#9AAFA5]">Hides profile from contacts. Reactivate anytime by logging in.</p>
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={() => setShowDeactivateModal(true)}
            >
              Deactivate
            </Button>
          </div>

          <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 space-y-2">
            <div className="text-xs font-bold text-[#EF4444]">Permanent Deletion (30-Day Grace)</div>
            <p className="text-[11px] text-[#9AAFA5]">Permanent erasure after 30-day grace period.</p>
            <Button
              variant="destructive"
              size="sm"
              fullWidth
              onClick={() => setShowDeleteModal(true)}
            >
              Request Account Deletion
            </Button>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <ConfirmDialog
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={async () => {
          setShowLogoutConfirm(false);
          await logout();
        }}
        title="Sign Out?"
        description="Are you sure you want to sign out?"
        confirmText="Sign Out"
        variant="destructive"
      />

      {/* Mobile Deactivate Modal */}
      {showDeactivateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#161E1A] border border-[#24322B] rounded-2xl p-4 space-y-3">
            <div className="text-xs font-bold text-white">Confirm Deactivation</div>
            <p className="text-[11px] text-[#9AAFA5]">Enter your password to temporarily deactivate:</p>
            <Input
              label="Password"
              type="password"
              value={deactivatePassword}
              onChange={(e) => setDeactivatePassword(e.target.value)}
              className="!text-xs"
            />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" fullWidth onClick={() => setShowDeactivateModal(false)}>
                Cancel
              </Button>
              <Button variant="destructive" size="sm" fullWidth onClick={handleDeactivate}>
                Deactivate
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Delete Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#161E1A] border border-[#EF4444]/40 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-bold text-[#EF4444]">Schedule Account Deletion</div>
            <p className="text-[11px] text-[#9AAFA5]">Type DELETE MY ACCOUNT and confirm password:</p>
            <Input
              label='Type "DELETE MY ACCOUNT"'
              value={deleteConfirmationPhrase}
              onChange={(e) => setDeleteConfirmationPhrase(e.target.value)}
              className="!text-xs font-mono"
            />
            <Input
              label="Password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              className="!text-xs"
            />
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" fullWidth onClick={() => setShowDeleteModal(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                fullWidth
                disabled={deleteConfirmationPhrase !== 'DELETE MY ACCOUNT' || !deletePassword}
                onClick={handleDelete}
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
