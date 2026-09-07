import {
  UserRole,
  PresenceStatus,
  AccountStatus,
  DevicePlatform,
  PrivacyVisibility,
  ThemePreference,
  LanguagePreference,
} from './enums.ts';

export interface UserPrivacySettings {
  phoneNumberVisibility: PrivacyVisibility;
  lastSeenVisibility: PrivacyVisibility;
  onlineStatusVisibility: PrivacyVisibility;
  profilePhotoVisibility: PrivacyVisibility;
  whoCanAddToGroups: PrivacyVisibility;
  whoCanCallMe: PrivacyVisibility;
  readReceiptsEnabled: boolean;
}

export interface UserAccountSettings {
  themePreference: ThemePreference;
  languagePreference: LanguagePreference;
  notificationsEnabled: boolean;
  notificationSounds: boolean;
  messagePreviews: boolean;
  callNotifications: boolean;
  autoDownloadMedia: boolean;
}

export interface UserAccount {
  id: string;
  phoneNumber: string;
  email?: string;
  handle: string;
  status: AccountStatus;
  role: UserRole;
  isVerified: boolean;
  lastLoginAt?: string;
  lastSeenAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  userId: string;
  phoneNumber: string;
  email?: string;
  handle: string;
  fullName: string;
  avatarUrl?: string;
  bio?: string;
  statusMessage?: string;
  role: UserRole;
  isVerified: boolean;
  privacy: UserPrivacySettings;
  settings?: UserAccountSettings;
  createdAt: string;
  updatedAt: string;
}

export interface UserPresence {
  userId: string;
  status: PresenceStatus;
  lastSeenAt: string;
}

export interface DeviceSession {
  id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  platform: DevicePlatform;
  ipAddress: string;
  userAgent?: string;
  isActive: boolean;
  lastActiveAt: string;
  createdAt: string;
  expiresAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number; // in seconds (e.g. 900 for 15 minutes)
}

export interface AuthResponse {
  user: UserProfile;
  tokens: AuthTokens;
  session: DeviceSession;
}

export interface RegisterDto {
  phoneNumber: string;
  password: string;
  fullName: string;
  handle?: string;
  email?: string;
  deviceId?: string;
  deviceName?: string;
  platform?: DevicePlatform;
}

export interface LoginDto {
  identifier: string; // phone (+234...), email, or handle
  password: string;
  deviceId?: string;
  deviceName?: string;
  platform?: DevicePlatform;
}

export interface RefreshTokenDto {
  refreshToken: string;
  deviceId: string;
}

export interface LogoutDto {
  refreshToken?: string;
  allDevices?: boolean;
}

export interface UpdateProfileDto {
  fullName?: string;
  bio?: string;
  statusMessage?: string;
  avatarUrl?: string;
  privacy?: Partial<UserPrivacySettings>;
  settings?: Partial<UserAccountSettings>;
}

export interface UpdatePrivacySettingsDto {
  phoneNumberVisibility?: PrivacyVisibility;
  lastSeenVisibility?: PrivacyVisibility;
  onlineStatusVisibility?: PrivacyVisibility;
  profilePhotoVisibility?: PrivacyVisibility;
  whoCanAddToGroups?: PrivacyVisibility;
  whoCanCallMe?: PrivacyVisibility;
  readReceiptsEnabled?: boolean;
}

export interface UpdateAccountSettingsDto {
  themePreference?: ThemePreference;
  languagePreference?: LanguagePreference;
  notificationsEnabled?: boolean;
  notificationSounds?: boolean;
  messagePreviews?: boolean;
  callNotifications?: boolean;
  autoDownloadMedia?: boolean;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}

export interface DeactivateAccountDto {
  password: string;
  reason?: string;
}

export interface DeleteAccountRequestDto {
  password: string;
  confirmationPhrase: string; // e.g. "DELETE MY ACCOUNT"
  reason?: string;
}

export interface AccountDeactivationRecord {
  id: string;
  userId: string;
  status: AccountStatus;
  reason?: string;
  deactivatedAt: string;
}

export interface AccountDeletionRequestRecord {
  id: string;
  userId: string;
  status: AccountStatus;
  reason?: string;
  requestedAt: string;
  scheduledDeletionDate: string;
}
