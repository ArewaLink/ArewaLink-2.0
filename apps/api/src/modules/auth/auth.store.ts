import {
  UserAccount,
  UserProfile,
  DeviceSession,
  UserRole,
  AccountStatus,
  DevicePlatform,
  PrivacyVisibility,
  UserPrivacySettings,
  UserAccountSettings,
  ThemePreference,
  LanguagePreference,
  AccountDeactivationRecord,
  AccountDeletionRequestRecord,
  RelationshipStatus,
  ReportCategory,
  ReportStatus,
  UserRelationship,
  ContactSummary,
  DiscoverableUser,
  UserBlockRecord,
  UserReportRecord,
  PresenceStatus,
  Conversation,
  ConversationMember,
  ConversationSummaryItem,
  ConversationType,
  ConversationMemberRole,
  DisappearingMessageDuration,
  Message,
  MessageType,
  MessageStatus,
  SendMessageDTO,
  PaginatedMessagesResult,
  Attachment,
  AttachmentStatus,
  MediaCategory,
  InitUploadDTO,
  CompleteUploadDTO,
  CreateGroupConversationDTO,
  UpdateGroupConversationDTO,
  AddGroupMembersDTO,
  UpdateMemberRoleDTO,
  TransferGroupOwnershipDTO,
  LeaveGroupDTO,
  GroupSettings,
  MessageReaction,
  EditMessageDTO,
  DeleteMessageDTO,
  ReactMessageDTO,
  ForwardMessageDTO,
  MessageRecipientStatus,
  MessageDetailsResponse,
  SavedMessage,
  APPROVED_REACTIONS,
  Notification,
  NotificationType,
  NotificationCategory,
  NotificationPriority,
  NotificationPreferences,
  NotificationFrequency,
  DeviceToken,
  RegisterDeviceTokenDTO,
  UpdateNotificationPreferencesDTO,
  GetNotificationsQueryDTO,
  PaginatedNotificationsResult,
  CallSession,
  CallParticipant,
  CallType,
  CallStatus,
  CallEndReason,
  CallHistoryItem,
  CallHistoryQueryDTO,
  VoiceRoom,
  VoiceRoomParticipant,
  CreateVoiceRoomDTO,
  JoinVoiceRoomDTO,
  VoiceRoomParticipantRole,
  VoiceRoomParticipantState,
  VoiceRoomMediaDTO,
  LiveLocationSession,
  StartLiveLocationDTO,
  UpdateLiveLocationDTO,
  Poll,
  PollDTO,
  PollOption,
  MessageMention,
  Status,
  StatusView,
  StatusReaction,
  StatusFeedResponse,
  CreateStatusDTO,
  StatusType,
  StatusVisibility,
  StatusLifecycle,
  GlobalSearchResponse,
  GlobalSearchScope,
  GlobalSearchResult,
  BroadcastChannel,
  ChannelSubscription,
  ChannelPublication,
  CreateChannelDTO,
  UpdateChannelDTO,
  PublishChannelDTO,
  ChannelListQuery,
  ChannelPublicationQuery,
  Community,
  CommunityMember,
  CommunityGroup,
  CommunityRole,
  CommunityModerationState,
  CommunityModerationAction,
  CommunityGovernanceConfig,
  CommunityModerationRecord,
  CreateCommunityDTO,
  UpdateCommunityDTO,
  CommunityListQuery,
  SyncEvent,
  SyncBatch,
  DeviceKeyBundle,
  DeviceKeyBundleSummary,
  OneTimePreKey,
} from '../../../../../packages/shared-types/src/index.ts';
import { CryptoService } from './crypto.service.ts';
import { StorageService } from '../storage/storage.service.ts';

export interface StoredAccountRecord extends UserAccount {
  passwordHash: string;
  passwordSalt: string;
}

export interface StoredSessionRecord extends DeviceSession {
  refreshTokenHash: string;
  isRevoked: boolean;
}

/**
 * Thread-Safe Data Repository Store for Accounts, Profiles, Sessions, Contacts & Relationships
 * Matches PostgreSQL 16 schema definitions
 */
export class AuthStore {
  private static instance: AuthStore;

  private accounts: Map<string, StoredAccountRecord> = new Map(); // key: accountId
  private profiles: Map<string, UserProfile> = new Map(); // key: userId
  private sessions: Map<string, StoredSessionRecord> = new Map(); // key: sessionId
  private deviceKeyBundles: Map<string, DeviceKeyBundle> = new Map(); // key: bundleId
  private revokedDevices: Set<string> = new Set(); // key: `${userId}:${deviceId}`
  private accountSettings: Map<string, UserAccountSettings> = new Map(); // key: userId
  private deactivations: Map<string, AccountDeactivationRecord> = new Map(); // key: userId
  private deletionRequests: Map<string, AccountDeletionRequestRecord> = new Map(); // key: userId

  // Step 05 Repositories
  private relationships: Map<string, UserRelationship> = new Map(); // key: relationshipId
  private pairToRelationshipId: Map<string, string> = new Map(); // key: `${min(idA,idB)}:${max(idA,idB)}`
  private blocks: Map<string, UserBlockRecord> = new Map(); // key: `${blockerId}:${blockedId}`
  private reports: Map<string, UserReportRecord> = new Map(); // key: reportId

  // Step 06 Repositories: Conversations & Messages
  private conversations: Map<string, Conversation> = new Map(); // key: conversationId
  private directKeyToConversationId: Map<string, string> = new Map(); // key: `direct:${min(idA,idB)}:${max(idA,idB)}`
  private conversationMembers: Map<string, ConversationMember[]> = new Map(); // key: conversationId -> members
  private messages: Map<string, Message> = new Map(); // key: messageId
  private conversationMessages: Map<string, string[]> = new Map(); // key: conversationId -> array of messageId
  private idempotencyMap: Map<string, string> = new Map(); // key: `${conversationId}:${clientMessageId}` -> messageId
  private syncSequence = 0;
  private syncEvents: SyncEvent[] = [];
  private disappearingPolicies: Map<string, { duration: DisappearingMessageDuration; configuredBy?: string; configuredAt?: string }> = new Map();

  // Step 08 Repositories: Attachments & Secure Upload Pipeline
  private attachments: Map<string, Attachment> = new Map(); // key: attachmentId
  private messageAttachments: Map<string, string[]> = new Map(); // key: messageId -> attachmentIds

  // Step 10 Repositories: Message Reactions
  private messageReactions: Map<string, MessageReaction[]> = new Map(); // key: messageId -> reactions

  // Step 11 Repositories: Notifications, Preferences & Device Push Tokens
  private notifications: Map<string, Notification> = new Map(); // key: notificationId
  private userNotifications: Map<string, string[]> = new Map(); // key: userId -> array of notificationId (descending)
  private notificationPreferences: Map<string, NotificationPreferences> = new Map(); // key: userId -> preferences
  private deviceTokens: Map<string, DeviceToken> = new Map(); // key: tokenId
  private userDeviceTokens: Map<string, Set<string>> = new Map(); // key: userId -> Set<tokenId>

  // Step 12 Repositories: Voice & Video Calling Foundation
  private callSessions: Map<string, CallSession> = new Map(); // key: callId -> CallSession
  private callParticipants: Map<string, Map<string, CallParticipant>> = new Map(); // key: callId -> Map(userId -> CallParticipant)
  private userCalls: Map<string, Set<string>> = new Map(); // key: userId -> Set<callId>
  private voiceRooms: Map<string, VoiceRoom> = new Map();
  private voiceRoomParticipants: Map<string, Map<string, VoiceRoomParticipant>> = new Map();
  private liveLocationSessions: Map<string, LiveLocationSession> = new Map();
  private liveLocationLastUpdateAt: Map<string, number> = new Map();
  private polls: Map<string, Poll> = new Map();
  private pollVotes: Map<string, Map<string, Set<string>>> = new Map();
  private pinnedMessages: Map<string, { conversationId: string; messageId: string; pinnedBy: string; pinnedAt: string }> = new Map();
  private savedMessages: Map<string, Map<string, SavedMessage>> = new Map();

  // Step 13 Repositories: Ephemeral Status / Stories
  private statuses: Map<string, Status> = new Map();
  private statusViews: Map<string, StatusView[]> = new Map();
  private statusReactions: Map<string, StatusReaction[]> = new Map();

  // Step 16 Repositories: Broadcast Channels
  private broadcastChannels: Map<string, BroadcastChannel> = new Map();
  private channelSubscriptions: Map<string, ChannelSubscription> = new Map();
  private channelPublications: Map<string, ChannelPublication> = new Map();
  private channelPublicationKeys: Map<string, string> = new Map();

  // Step 17 Repositories: Communities & Federated Groups
  private communities: Map<string, Community> = new Map();
  private communityMembers: Map<string, CommunityMember> = new Map();
  private communityGroups: Map<string, CommunityGroup> = new Map();
  private communityGovernanceConfig: Map<string, CommunityGovernanceConfig> = new Map();
  private communityModerationRecords: Map<string, CommunityModerationRecord[]> = new Map();

  private phoneToId: Map<string, string> = new Map(); // normalized phone -> accountId
  private handleToId: Map<string, string> = new Map(); // lowercase handle -> accountId
  private emailToId: Map<string, string> = new Map(); // lowercase email -> accountId

  public listAccounts(): UserAccount[] { return [...this.accounts.values()].map(account => ({ ...account })); }
  private static readonly RESERVED_USERNAMES = new Set([
    'admin',
    'administrator',
    'support',
    'help',
    'security',
    'system',
    'arewalink',
    'official',
    'moderator',
    'staff',
  ]);

  private constructor() {
    this.seedInitialAccounts();
  }

  public static getInstance(): AuthStore {
    if (!AuthStore.instance) {
      AuthStore.instance = new AuthStore();
    }
    return AuthStore.instance;
  }

  /**
   * Seeds demo verified accounts with strong credentials for instant testing
   */
  private seedInitialAccounts() {
    if (process.env.NODE_ENV === 'production') return;

    const defaultPrivacy: UserPrivacySettings = {
      phoneNumberVisibility: PrivacyVisibility.CONTACTS,
      lastSeenVisibility: PrivacyVisibility.EVERYONE,
      onlineStatusVisibility: PrivacyVisibility.EVERYONE,
      profilePhotoVisibility: PrivacyVisibility.EVERYONE,
      whoCanAddToGroups: PrivacyVisibility.EVERYONE,
      whoCanCallMe: PrivacyVisibility.EVERYONE,
      readReceiptsEnabled: true,
    };

    const defaultSettings: UserAccountSettings = {
      themePreference: ThemePreference.DARK,
      languagePreference: LanguagePreference.ENGLISH,
      notificationsEnabled: true,
      notificationSounds: true,
      messagePreviews: true,
      callNotifications: true,
      autoDownloadMedia: true,
    };

    // 1. Standard User: Amina Yusuf
    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const aminaPhone = '+2348012345678';
    const aminaHandle = 'amina_yusuf';
    const aminaCreds = CryptoService.hashPassword('ArewaPass2026!');

    this.createAccountWithProfile({
      id: aminaId,
      phoneNumber: aminaPhone,
      email: 'amina.yusuf@arewalink.ng',
      handle: aminaHandle,
      passwordHash: aminaCreds.hash,
      passwordSalt: aminaCreds.salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.USER,
      isVerified: true,
      createdAt: '2026-08-01T08:00:00.000Z',
      updatedAt: '2026-08-01T08:00:00.000Z',
      profile: {
        id: 'p1111111-1111-4111-8111-111111111111',
        userId: aminaId,
        phoneNumber: aminaPhone,
        email: 'amina.yusuf@arewalink.ng',
        handle: aminaHandle,
        fullName: 'Amina Yusuf',
        avatarUrl: '',
        bio: 'Software engineer & community lead based in Kano.',
        statusMessage: 'Ina aiki a sabon aiki 💻',
        role: UserRole.USER,
        isVerified: true,
        privacy: defaultPrivacy,
        settings: defaultSettings,
        createdAt: '2026-08-01T08:00:00.000Z',
        updatedAt: '2026-08-01T08:00:00.000Z',
      },
    });

    // 2. Admin User: Abubakar Sadiq
    const adminId = 'a2222222-2222-4222-8222-222222222222';
    const adminPhone = '+2348023456789';
    const adminHandle = 'abubakar_sadiq';
    const adminCreds = CryptoService.hashPassword('AdminSecure2026#');

    this.createAccountWithProfile({
      id: adminId,
      phoneNumber: adminPhone,
      email: 'admin.sadiq@arewalink.ng',
      handle: adminHandle,
      passwordHash: adminCreds.hash,
      passwordSalt: adminCreds.salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.ADMIN,
      isVerified: true,
      createdAt: '2026-07-15T10:00:00.000Z',
      updatedAt: '2026-07-15T10:00:00.000Z',
      profile: {
        id: 'p2222222-2222-4222-8222-222222222222',
        userId: adminId,
        phoneNumber: adminPhone,
        email: 'admin.sadiq@arewalink.ng',
        handle: adminHandle,
        fullName: 'Abubakar Sadiq',
        avatarUrl: '',
        bio: 'Operations and Systems Administrator at ArewaLink.',
        statusMessage: 'Overseeing operations & security',
        role: UserRole.ADMIN,
        isVerified: true,
        privacy: defaultPrivacy,
        settings: defaultSettings,
        createdAt: '2026-07-15T10:00:00.000Z',
        updatedAt: '2026-07-15T10:00:00.000Z',
      },
    });

    // 3. Moderator: Fatima Bello
    const modId = 'a3333333-3333-4333-8333-333333333333';
    const modPhone = '+2348034567890';
    const modHandle = 'fatima_bello';
    const modCreds = CryptoService.hashPassword('ModSafe2026!');

    this.createAccountWithProfile({
      id: modId,
      phoneNumber: modPhone,
      email: 'fatima.bello@arewalink.ng',
      handle: modHandle,
      passwordHash: modCreds.hash,
      passwordSalt: modCreds.salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.MODERATOR,
      isVerified: true,
      createdAt: '2026-08-10T12:00:00.000Z',
      updatedAt: '2026-08-10T12:00:00.000Z',
      profile: {
        id: 'p3333333-3333-4333-8333-333333333333',
        userId: modId,
        phoneNumber: modPhone,
        email: 'fatima.bello@arewalink.ng',
        handle: modHandle,
        fullName: 'Fatima Bello',
        avatarUrl: '',
        bio: 'Community guidelines & safety specialist.',
        statusMessage: 'Promoting peaceful community discussions',
        role: UserRole.MODERATOR,
        isVerified: true,
        privacy: defaultPrivacy,
        settings: defaultSettings,
        createdAt: '2026-08-10T12:00:00.000Z',
        updatedAt: '2026-08-10T12:00:00.000Z',
      },
    });

    // 4. Discoverable User: Dr. Sanusi Lamido
    const sanusiId = 'a4444444-4444-4444-8444-444444444444';
    const sanusiPhone = '+2348045678901';
    const sanusiHandle = 'sanusi_lamido';
    const sanusiCreds = CryptoService.hashPassword('SanusiSecure2026!');

    this.createAccountWithProfile({
      id: sanusiId,
      phoneNumber: sanusiPhone,
      email: 'sanusi.lamido@arewalink.ng',
      handle: sanusiHandle,
      passwordHash: sanusiCreds.hash,
      passwordSalt: sanusiCreds.salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.USER,
      isVerified: true,
      createdAt: '2026-08-12T09:00:00.000Z',
      updatedAt: '2026-08-12T09:00:00.000Z',
      profile: {
        id: 'p4444444-4444-4444-8444-444444444444',
        userId: sanusiId,
        phoneNumber: sanusiPhone,
        email: 'sanusi.lamido@arewalink.ng',
        handle: sanusiHandle,
        fullName: 'Dr. Sanusi Lamido',
        avatarUrl: '',
        bio: 'Fintech researcher and macroeconomic advisor based in Kano.',
        statusMessage: 'Exploring decentralized African economies',
        role: UserRole.USER,
        isVerified: true,
        privacy: {
          ...defaultPrivacy,
          phoneNumberVisibility: PrivacyVisibility.CONTACTS,
        },
        settings: defaultSettings,
        createdAt: '2026-08-12T09:00:00.000Z',
        updatedAt: '2026-08-12T09:00:00.000Z',
      },
    });

    // 5. Discoverable User: Zainab Al-Hassan
    const zainabId = 'a5555555-5555-4555-8555-555555555555';
    const zainabPhone = '+2348056789012';
    const zainabHandle = 'zainab_alhassan';
    const zainabCreds = CryptoService.hashPassword('ZainabPass2026!');

    this.createAccountWithProfile({
      id: zainabId,
      phoneNumber: zainabPhone,
      email: 'zainab.alhassan@arewalink.ng',
      handle: zainabHandle,
      passwordHash: zainabCreds.hash,
      passwordSalt: zainabCreds.salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.USER,
      isVerified: true,
      createdAt: '2026-08-14T11:00:00.000Z',
      updatedAt: '2026-08-14T11:00:00.000Z',
      profile: {
        id: 'p5555555-5555-4555-8555-555555555555',
        userId: zainabId,
        phoneNumber: zainabPhone,
        email: 'zainab.alhassan@arewalink.ng',
        handle: zainabHandle,
        fullName: 'Zainab Al-Hassan',
        avatarUrl: '',
        bio: 'EdTech developer & digital inclusion advocate in Kaduna.',
        statusMessage: 'Building accessible learning tools',
        role: UserRole.USER,
        isVerified: true,
        privacy: defaultPrivacy,
        settings: defaultSettings,
        createdAt: '2026-08-14T11:00:00.000Z',
        updatedAt: '2026-08-14T11:00:00.000Z',
      },
    });

    // 6. Discoverable User: Ibrahim Musa
    const ibrahimId = 'a6666666-6666-4666-8666-666666666666';
    const ibrahimPhone = '+2348067890123';
    const ibrahimHandle = 'ibrahim_musa';
    const ibrahimCreds = CryptoService.hashPassword('IbrahimPass2026!');

    this.createAccountWithProfile({
      id: ibrahimId,
      phoneNumber: ibrahimPhone,
      email: 'ibrahim.musa@arewalink.ng',
      handle: ibrahimHandle,
      passwordHash: ibrahimCreds.hash,
      passwordSalt: ibrahimCreds.salt,
      status: AccountStatus.ACTIVE,
      role: UserRole.USER,
      isVerified: false,
      createdAt: '2026-08-18T14:00:00.000Z',
      updatedAt: '2026-08-18T14:00:00.000Z',
      profile: {
        id: 'p6666666-6666-4666-8666-666666666666',
        userId: ibrahimId,
        phoneNumber: ibrahimPhone,
        email: 'ibrahim.musa@arewalink.ng',
        handle: ibrahimHandle,
        fullName: 'Ibrahim Musa',
        avatarUrl: '',
        bio: 'AgriTech software engineer from Sokoto.',
        statusMessage: 'Innovating for Northern farmers 🌾',
        role: UserRole.USER,
        isVerified: false,
        privacy: defaultPrivacy,
        settings: defaultSettings,
        createdAt: '2026-08-18T14:00:00.000Z',
        updatedAt: '2026-08-18T14:00:00.000Z',
      },
    });

    // Seed Initial Relationships for Amina Yusuf
    // 1. Amina & Abubakar Sadiq -> ACCEPTED Contact
    this.seedRelationshipDirect({
      id: 'rel_amina_abubakar_001',
      requesterId: aminaId,
      addresseeId: adminId,
      status: RelationshipStatus.ACCEPTED,
      createdAt: '2026-08-05T10:00:00.000Z',
      updatedAt: '2026-08-05T10:15:00.000Z',
    });

    // 2. Fatima Bello sent request to Amina -> PENDING_INCOMING for Amina
    this.seedRelationshipDirect({
      id: 'rel_fatima_amina_002',
      requesterId: modId,
      addresseeId: aminaId,
      status: RelationshipStatus.PENDING_OUTGOING, // from Fatima's perspective, incoming for Amina
      createdAt: '2026-08-15T09:30:00.000Z',
      updatedAt: '2026-08-15T09:30:00.000Z',
    });

    // 3. Amina sent request to Zainab Al-Hassan -> PENDING_OUTGOING for Amina
    this.seedRelationshipDirect({
      id: 'rel_amina_zainab_003',
      requesterId: aminaId,
      addresseeId: zainabId,
      status: RelationshipStatus.PENDING_OUTGOING,
      createdAt: '2026-08-16T14:20:00.000Z',
      updatedAt: '2026-08-16T14:20:00.000Z',
    });

    // Seed Step 11 Notifications & Device Tokens
    this.seedInitialNotifications(aminaId, adminId, modId, zainabId);

    // Seed Step 12 Calling Foundation
    this.seedInitialCalls(aminaId, adminId, modId, zainabId);
  }

  public createAccountWithProfile(params: {
    id: string;
    phoneNumber: string;
    email?: string;
    handle: string;
    passwordHash: string;
    passwordSalt: string;
    status: AccountStatus;
    role: UserRole;
    isVerified: boolean;
    createdAt?: string;
    updatedAt?: string;
    profile: UserProfile;
  }): { account: StoredAccountRecord; profile: UserProfile } {
    const now = new Date().toISOString();
    const normalizedPhone = CryptoService.normalizeNigerianPhone(params.phoneNumber);
    const normalizedHandle = params.handle.toLowerCase();
    const normalizedEmail = params.email ? params.email.toLowerCase() : undefined;

    const account: StoredAccountRecord = {
      id: params.id,
      phoneNumber: normalizedPhone,
      email: normalizedEmail,
      handle: normalizedHandle,
      passwordHash: params.passwordHash,
      passwordSalt: params.passwordSalt,
      status: params.status,
      role: params.role,
      isVerified: params.isVerified,
      createdAt: params.createdAt || now,
      updatedAt: params.updatedAt || now,
    };

    this.accounts.set(account.id, account);
    this.profiles.set(account.id, params.profile);

    const initialSettings: UserAccountSettings = params.profile.settings || {
      themePreference: ThemePreference.DARK,
      languagePreference: LanguagePreference.ENGLISH,
      notificationsEnabled: true,
      notificationSounds: true,
      messagePreviews: true,
      callNotifications: true,
      autoDownloadMedia: true,
    };
    this.accountSettings.set(account.id, initialSettings);

    if (!this.notificationPreferences.has(account.id)) {
      this.notificationPreferences.set(account.id, {
        userId: account.id,
        messages: true,
        groups: true,
        calls: true,
        mentions: true,
        connections: true,
        reactions: true,
        security: true, // immutable true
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
        updatedAt: now,
      });
    }

    this.phoneToId.set(normalizedPhone, account.id);
    this.handleToId.set(normalizedHandle, account.id);
    if (normalizedEmail) {
      this.emailToId.set(normalizedEmail, account.id);
    }

    return { account, profile: params.profile };
  }

  public findAccountById(id: string): StoredAccountRecord | undefined {
    return this.accounts.get(id);
  }

  public getActiveAccountIds(): string[] {
    return [...this.accounts.values()]
      .filter((account) => account.status === AccountStatus.ACTIVE)
      .map((account) => account.id);
  }

  public findAccountByIdentifier(identifier: string): StoredAccountRecord | undefined {
    const cleanId = identifier.trim();

    // Check by normalized phone
    const normalizedPhone = CryptoService.normalizeNigerianPhone(cleanId);
    const idByPhone = this.phoneToId.get(normalizedPhone);
    if (idByPhone && this.accounts.has(idByPhone)) {
      return this.accounts.get(idByPhone);
    }

    // Check by handle
    const normalizedHandle = cleanId.toLowerCase().replace(/^@/, '');
    const idByHandle = this.handleToId.get(normalizedHandle);
    if (idByHandle && this.accounts.has(idByHandle)) {
      return this.accounts.get(idByHandle);
    }

    // Check by email
    const normalizedEmail = cleanId.toLowerCase();
    const idByEmail = this.emailToId.get(normalizedEmail);
    if (idByEmail && this.accounts.has(idByEmail)) {
      return this.accounts.get(idByEmail);
    }

    return undefined;
  }

  public findProfileByUserId(userId: string): UserProfile | undefined {
    const profile = this.profiles.get(userId);
    if (!profile) return undefined;
    const settings = this.accountSettings.get(userId);
    return {
      ...profile,
      settings: settings || profile.settings,
    };
  }

  public isPhoneRegistered(phoneNumber: string): boolean {
    const normalizedPhone = CryptoService.normalizeNigerianPhone(phoneNumber);
    return this.phoneToId.has(normalizedPhone);
  }

  public isHandleRegistered(handle: string): boolean {
    const normalizedHandle = handle.toLowerCase().replace(/^@/, '');
    return this.handleToId.has(normalizedHandle);
  }

  public isEmailRegistered(email: string): boolean {
    return this.emailToId.has(email.toLowerCase());
  }

  public normalizeUsername(rawUsername: string): string {
    const cleaned = (rawUsername ?? '').trim().replace(/^@/, '').toLowerCase();
    const compact = cleaned.replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
    return compact.slice(0, 30);
  }

  public isReservedUsername(username: string): boolean {
    const normalized = this.normalizeUsername(username);
    return !!normalized && AuthStore.RESERVED_USERNAMES.has(normalized);
  }

  public validateUsername(username: string): { valid: boolean; normalized: string; reason?: string } {
    const normalized = this.normalizeUsername(username);

    if (!normalized) {
      return { valid: false, normalized: '', reason: 'INVALID_USERNAME' };
    }

    if (normalized.length < 3 || normalized.length > 30) {
      return { valid: false, normalized, reason: 'INVALID_USERNAME' };
    }

    if (!/^[a-z0-9_]+$/.test(normalized)) {
      return { valid: false, normalized, reason: 'INVALID_USERNAME' };
    }

    if (this.isReservedUsername(normalized)) {
      return { valid: false, normalized, reason: 'RESERVED_USERNAME' };
    }

    return { valid: true, normalized };
  }

  public checkUsernameAvailability(username: string): { available: boolean; normalized: string; reason?: 'AVAILABLE' | 'USERNAME_TAKEN' | 'RESERVED_USERNAME' | 'INVALID_USERNAME' } {
    const validation = this.validateUsername(username);
    if (!validation.valid) {
      return { available: false, normalized: validation.normalized, reason: validation.reason as any };
    }

    const existing = this.handleToId.get(validation.normalized);
    if (existing) {
      return { available: false, normalized: validation.normalized, reason: 'USERNAME_TAKEN' };
    }

    return { available: true, normalized: validation.normalized, reason: 'AVAILABLE' };
  }

  public claimUsername(userId: string, username: string): {
    success: boolean;
    data?: { userId: string; username: string; normalized: string };
    errorCode?: 'ACCOUNT_NOT_FOUND' | 'INVALID_USERNAME' | 'RESERVED_USERNAME' | 'USERNAME_TAKEN';
    message?: string;
  } {
    const account = this.accounts.get(userId);
    if (!account) {
      return { success: false, errorCode: 'ACCOUNT_NOT_FOUND', message: 'Account not found' };
    }

    const validation = this.validateUsername(username);
    if (!validation.valid) {
      return {
        success: false,
        errorCode: validation.reason as any,
        message: validation.reason === 'RESERVED_USERNAME' ? 'This username is reserved' : 'Username format is invalid',
      };
    }

    const normalized = validation.normalized;
    const currentUser = this.handleToId.get(normalized);
    if (currentUser && currentUser !== userId) {
      return { success: false, errorCode: 'USERNAME_TAKEN', message: 'This username is already taken' };
    }

    const previousHandle = account.handle;
    if (previousHandle && this.handleToId.has(previousHandle)) {
      this.handleToId.delete(previousHandle);
    }

    account.handle = normalized;
    account.updatedAt = new Date().toISOString();
    this.accounts.set(userId, account);

    const profile = this.profiles.get(userId);
    if (profile) {
      profile.handle = normalized;
      profile.updatedAt = new Date().toISOString();
      this.profiles.set(userId, profile);
    }

    this.handleToId.set(normalized, userId);

    return {
      success: true,
      data: {
        userId,
        username: normalized,
        normalized,
      },
    };
  }

  public getPublicUsernameProfile(username: string): { userId: string; username: string; normalized: string; displayName: string; avatarUrl?: string; bio?: string; statusMessage?: string; isVerified?: boolean; } | undefined {
    const normalized = this.normalizeUsername(username);
    if (!normalized) return undefined;

    const accountId = this.handleToId.get(normalized);
    if (!accountId) return undefined;

    const account = this.accounts.get(accountId);
    if (!account || account.status !== AccountStatus.ACTIVE) return undefined;

    const profile = this.findProfileByUserId(accountId);
    if (!profile) return undefined;

    return {
      userId: accountId,
      username: profile.handle,
      normalized: this.normalizeUsername(profile.handle),
      displayName: profile.fullName,
      avatarUrl: profile.avatarUrl,
      bio: profile.bio,
      statusMessage: profile.statusMessage,
      isVerified: profile.isVerified,
    };
  }

  public generateQrDiscoveryPayload(username: string): string {
    const normalized = this.normalizeUsername(username);
    return `arewalink://user/${normalized}`;
  }

  public validateQrDiscoveryPayload(payload: string): { valid: boolean; username?: string; normalized?: string; error?: string } {
    if (!payload || typeof payload !== 'string') {
      return { valid: false, error: 'Malformed QR payload' };
    }

    const trimmed = payload.trim();
    if (trimmed.length > 256) {
      return { valid: false, error: 'QR payload exceeds maximum length' };
    }

    const match = /^arewalink:\/\/user\/(.+)$/i.exec(trimmed);
    if (!match) {
      return { valid: false, error: 'QR payload must use the arewalink://user/<username> format' };
    }

    const normalized = this.normalizeUsername(match[1]);
    const validation = this.validateUsername(normalized);
    if (!validation.valid) {
      return { valid: false, error: 'Username is not a valid public identifier' };
    }

    const accountId = this.handleToId.get(validation.normalized);
    if (!accountId) {
      return { valid: false, error: 'Account not found' };
    }

    const account = this.accounts.get(accountId);
    if (!account || account.status !== AccountStatus.ACTIVE) {
      return { valid: false, error: 'Account is inactive' };
    }

    return { valid: true, username: validation.normalized, normalized: validation.normalized };
  }

  public matchContactCandidates(
    currentUserId: string,
    candidates: Array<{ phoneNumber: string; fullName?: string }>
  ): { hasMatch: boolean; matches: Array<{ userId: string; username: string; normalized: string; displayName: string; avatarUrl?: string; bio?: string; statusMessage?: string; isVerified?: boolean }>; ignoredCount: number } {
    const matches: Array<{ userId: string; username: string; normalized: string; displayName: string; avatarUrl?: string; bio?: string; statusMessage?: string; isVerified?: boolean }> = [];
    const seen = new Set<string>();
    let ignoredCount = 0;

    for (const candidate of candidates ?? []) {
      const rawPhone = (candidate?.phoneNumber || '').trim();
      if (!rawPhone) {
        ignoredCount += 1;
        continue;
      }

      const normalizedPhone = CryptoService.normalizeNigerianPhone(rawPhone);
      const accountId = this.phoneToId.get(normalizedPhone);
      if (!accountId) {
        ignoredCount += 1;
        continue;
      }

      if (accountId === currentUserId || seen.has(accountId)) {
        continue;
      }

      const account = this.accounts.get(accountId);
      if (!account || account.status !== AccountStatus.ACTIVE) {
        ignoredCount += 1;
        continue;
      }

      if (this.isBlockedBidirectional(currentUserId, accountId)) {
        ignoredCount += 1;
        continue;
      }

      const profile = this.findProfileByUserId(accountId);
      if (!profile) {
        ignoredCount += 1;
        continue;
      }

      seen.add(accountId);
      matches.push({
        userId: profile.userId,
        username: profile.handle,
        normalized: this.normalizeUsername(profile.handle),
        displayName: profile.fullName,
        avatarUrl: profile.avatarUrl,
        bio: profile.bio,
        statusMessage: profile.statusMessage,
        isVerified: profile.isVerified,
      });
    }

    return {
      hasMatch: matches.length > 0,
      matches,
      ignoredCount,
    };
  }

  public updateProfile(userId: string, partial: Partial<UserProfile>): UserProfile | null {
    const existing = this.profiles.get(userId);
    if (!existing) return null;

    const updated: UserProfile = {
      ...existing,
      ...partial,
      privacy: {
        ...existing.privacy,
        ...(partial.privacy || {}),
      },
      updatedAt: new Date().toISOString(),
    };

    if (partial.settings) {
      this.updateAccountSettings(userId, partial.settings);
    }

    this.profiles.set(userId, updated);
    return this.findProfileByUserId(userId)!;
  }

  public getPrivacySettings(userId: string): UserPrivacySettings | undefined {
    const profile = this.profiles.get(userId);
    return profile?.privacy;
  }

  public updatePrivacySettings(
    userId: string,
    partial: Partial<UserPrivacySettings>
  ): UserPrivacySettings | null {
    const profile = this.profiles.get(userId);
    if (!profile) return null;

    const updatedPrivacy: UserPrivacySettings = {
      ...profile.privacy,
      ...partial,
    };

    profile.privacy = updatedPrivacy;
    profile.updatedAt = new Date().toISOString();
    this.profiles.set(userId, profile);
    return updatedPrivacy;
  }

  public getAccountSettings(userId: string): UserAccountSettings {
    const existing = this.accountSettings.get(userId);
    if (existing) return existing;

    const defaultSettings: UserAccountSettings = {
      themePreference: ThemePreference.DARK,
      languagePreference: LanguagePreference.ENGLISH,
      notificationsEnabled: true,
      notificationSounds: true,
      messagePreviews: true,
      callNotifications: true,
      autoDownloadMedia: true,
    };
    this.accountSettings.set(userId, defaultSettings);
    return defaultSettings;
  }

  public updateAccountSettings(
    userId: string,
    partial: Partial<UserAccountSettings>
  ): UserAccountSettings {
    const current = this.getAccountSettings(userId);
    const updated: UserAccountSettings = {
      ...current,
      ...partial,
    };
    this.accountSettings.set(userId, updated);

    // Sync to profile if loaded
    const profile = this.profiles.get(userId);
    if (profile) {
      profile.settings = updated;
      profile.updatedAt = new Date().toISOString();
      this.profiles.set(userId, profile);
    }

    return updated;
  }

  public changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string
  ): { success: boolean; error?: string } {
    const account = this.accounts.get(userId);
    if (!account) {
      return { success: false, error: 'User account not found' };
    }

    const isMatch = CryptoService.verifyPassword(currentPassword, account.passwordHash, account.passwordSalt);
    if (!isMatch) {
      return { success: false, error: 'Current password provided is incorrect' };
    }

    const { hash, salt } = CryptoService.hashPassword(newPassword);
    account.passwordHash = hash;
    account.passwordSalt = salt;
    account.updatedAt = new Date().toISOString();
    this.accounts.set(userId, account);

    return { success: true };
  }

  public deactivateAccount(
    userId: string,
    password: string,
    reason?: string
  ): { success: boolean; record?: AccountDeactivationRecord; error?: string } {
    const account = this.accounts.get(userId);
    if (!account) {
      return { success: false, error: 'User account not found' };
    }

    const isMatch = CryptoService.verifyPassword(password, account.passwordHash, account.passwordSalt);
    if (!isMatch) {
      return { success: false, error: 'Password verification failed. Unable to deactivate account.' };
    }

    account.status = AccountStatus.DEACTIVATED;
    account.updatedAt = new Date().toISOString();
    this.accounts.set(userId, account);

    // Revoke all active sessions
    this.revokeAllUserSessions(userId);

    const record: AccountDeactivationRecord = {
      id: CryptoService.randomUUID(),
      userId,
      status: AccountStatus.DEACTIVATED,
      reason: reason || 'User requested deactivation',
      deactivatedAt: new Date().toISOString(),
    };
    this.deactivations.set(userId, record);

    return { success: true, record };
  }

  public requestAccountDeletion(
    userId: string,
    password: string,
    confirmationPhrase: string,
    reason?: string
  ): { success: boolean; record?: AccountDeletionRequestRecord; error?: string } {
    const account = this.accounts.get(userId);
    if (!account) {
      return { success: false, error: 'User account not found' };
    }

    if (confirmationPhrase !== 'DELETE MY ACCOUNT') {
      return {
        success: false,
        error: 'Confirmation phrase must be exactly "DELETE MY ACCOUNT"',
      };
    }

    const isMatch = CryptoService.verifyPassword(password, account.passwordHash, account.passwordSalt);
    if (!isMatch) {
      return { success: false, error: 'Password verification failed. Unable to process deletion request.' };
    }

    account.status = AccountStatus.PENDING_DELETION;
    account.updatedAt = new Date().toISOString();
    this.accounts.set(userId, account);

    // Revoke all sessions
    this.revokeAllUserSessions(userId);

    // 30-day grace period boundary
    const scheduledDate = new Date();
    scheduledDate.setDate(scheduledDate.getDate() + 30);

    const record: AccountDeletionRequestRecord = {
      id: CryptoService.randomUUID(),
      userId,
      status: AccountStatus.PENDING_DELETION,
      reason: reason || 'User requested permanent account deletion',
      requestedAt: new Date().toISOString(),
      scheduledDeletionDate: scheduledDate.toISOString(),
    };
    this.deletionRequests.set(userId, record);

    return { success: true, record };
  }

  public getDeactivationRecord(userId: string): AccountDeactivationRecord | undefined {
    return this.deactivations.get(userId);
  }

  public getDeletionRequestRecord(userId: string): AccountDeletionRequestRecord | undefined {
    return this.deletionRequests.get(userId);
  }

  public updateAccount(userId: string, partial: Partial<StoredAccountRecord>): StoredAccountRecord | null {
    const existing = this.accounts.get(userId);
    if (!existing) return null;

    const updated: StoredAccountRecord = {
      ...existing,
      ...partial,
      updatedAt: new Date().toISOString(),
    };

    this.accounts.set(userId, updated);
    return updated;
  }

  public createSession(session: StoredSessionRecord): StoredSessionRecord {
    this.sessions.set(session.id, session);
    return session;
  }

  public findSessionById(sessionId: string): StoredSessionRecord | undefined {
    return this.sessions.get(sessionId);
  }

  public findActiveSessionByTokenHash(userId: string, tokenHash: string): StoredSessionRecord | undefined {
    const now = new Date().toISOString();
    for (const session of this.sessions.values()) {
      if (
        session.userId === userId &&
        session.refreshTokenHash === tokenHash &&
        !session.isRevoked &&
        session.expiresAt > now
      ) {
        return session;
      }
    }
    return undefined;
  }

  public getUserActiveSessions(userId: string): DeviceSession[] {
    const now = new Date().toISOString();
    const userSessions: DeviceSession[] = [];

    for (const session of this.sessions.values()) {
      if (session.userId === userId && !session.isRevoked && session.expiresAt > now) {
        userSessions.push({
          id: session.id,
          userId: session.userId,
          deviceId: session.deviceId,
          deviceName: session.deviceName,
          platform: session.platform,
          ipAddress: session.ipAddress,
          userAgent: session.userAgent,
          isActive: true,
          lastActiveAt: session.lastActiveAt,
          createdAt: session.createdAt,
          expiresAt: session.expiresAt,
        });
      }
    }

    return userSessions.sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime());
  }

  public revokeSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;
    session.isRevoked = true;
    session.isActive = false;
    this.sessions.set(sessionId, session);
    return true;
  }

  public revokeAllUserSessions(userId: string, exceptSessionId?: string): number {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.id !== exceptSessionId && !session.isRevoked) {
        session.isRevoked = true;
        session.isActive = false;
        this.sessions.set(session.id, session);
        count++;
      }
    }
    return count;
  }

  public revokeAllDeviceSessions(userId: string, deviceId: string): number {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (session.userId === userId && session.deviceId === deviceId && !session.isRevoked) {
        session.isRevoked = true;
        session.isActive = false;
        this.sessions.set(session.id, session);
        count++;
      }
    }
    return count;
  }

  public getActiveDeviceSessionCount(userId: string, deviceId: string): number {
    const now = new Date().toISOString();
    return [...this.sessions.values()].filter(session => session.userId === userId && session.deviceId === deviceId && !session.isRevoked && session.expiresAt > now).length;
  }

  public markDeviceRevoked(userId: string, deviceId: string): void { this.revokedDevices.add(`${userId}:${deviceId}`); }
  public isDeviceRevoked(userId: string, deviceId: string): boolean { return this.revokedDevices.has(`${userId}:${deviceId}`); }

  public revokeDeviceKeyBundles(userId: string, deviceId: string, revokedAt: string): number {
    let count = 0;
    for (const bundle of this.deviceKeyBundles.values()) {
      if (bundle.userId === userId && bundle.deviceId === deviceId && bundle.status === 'active') {
        this.revokeDeviceKeyBundle(bundle.id, revokedAt);
        count++;
      }
    }
    return count;
  }

  public updateSessionActivity(sessionId: string, ipAddress?: string): void {
    const session = this.sessions.get(sessionId);
    if (session && !session.isRevoked) {
      session.lastActiveAt = new Date().toISOString();
      if (ipAddress) session.ipAddress = ipAddress;
      this.sessions.set(sessionId, session);
    }
  }

  public saveDeviceKeyBundle(bundle: DeviceKeyBundle): DeviceKeyBundle {
    this.deviceKeyBundles.set(bundle.id, structuredClone(bundle));
    return structuredClone(bundle);
  }

  public getActiveDeviceKeyBundle(userId: string, deviceId: string): DeviceKeyBundle | undefined {
    for (const bundle of this.deviceKeyBundles.values()) {
      if (bundle.userId === userId && bundle.deviceId === deviceId && bundle.status === 'active') {
        const activeBundle = structuredClone(bundle);
        activeBundle.oneTimePreKeys = activeBundle.oneTimePreKeys.filter(key => key.status === 'active');
        return activeBundle;
      }
    }
    return undefined;
  }

  public getDeviceKeyBundle(bundleId: string): DeviceKeyBundle | undefined {
    const bundle = this.deviceKeyBundles.get(bundleId);
    return bundle ? structuredClone(bundle) : undefined;
  }

  public getDeviceKeyBundleForDevice(userId: string, deviceId: string): DeviceKeyBundle | undefined {
    for (const bundle of this.deviceKeyBundles.values()) {
      if (bundle.userId === userId && bundle.deviceId === deviceId && bundle.status === 'active') return structuredClone(bundle);
    }
    return undefined;
  }

  public revokeDeviceKeyBundle(bundleId: string, revokedAt: string): DeviceKeyBundle | undefined {
    const bundle = this.deviceKeyBundles.get(bundleId);
    if (!bundle) return undefined;
    bundle.status = 'revoked';
    bundle.revokedAt = revokedAt;
    bundle.updatedAt = revokedAt;
    this.deviceKeyBundles.set(bundleId, bundle);
    return structuredClone(bundle);
  }

  public listDeviceKeyBundleSummaries(userId: string): DeviceKeyBundleSummary[] {
    return [...this.deviceKeyBundles.values()]
      .filter(bundle => bundle.userId === userId)
      .map(bundle => ({
        bundleId: bundle.id,
        userId: bundle.userId,
        deviceId: bundle.deviceId,
        version: bundle.version,
        status: bundle.status,
        oneTimePreKeyCount: bundle.oneTimePreKeys.filter(key => key.status === 'active').length,
        createdAt: bundle.createdAt,
        updatedAt: bundle.updatedAt,
        revokedAt: bundle.revokedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public consumeOneTimePreKey(userId: string, deviceId: string, bundleId: string, preKeyId: string, consumedAt: string): OneTimePreKey | undefined {
    const bundle = this.deviceKeyBundles.get(bundleId);
    if (!bundle || bundle.userId !== userId || bundle.deviceId !== deviceId || bundle.status !== 'active') return undefined;
    const preKey = bundle.oneTimePreKeys.find(key => key.id === preKeyId && key.status === 'active');
    if (!preKey) return undefined;
    preKey.status = 'consumed';
    preKey.consumedAt = consumedAt;
    this.deviceKeyBundles.set(bundleId, bundle);
    return structuredClone(preKey);
  }

  public revokeOneTimePreKey(bundleId: string, preKeyId: string, revokedAt: string): boolean {
    const bundle = this.deviceKeyBundles.get(bundleId);
    const preKey = bundle?.oneTimePreKeys.find(key => key.id === preKeyId && key.status === 'active');
    if (!preKey) return false;
    preKey.status = 'revoked';
    bundle!.updatedAt = revokedAt;
    this.deviceKeyBundles.set(bundleId, bundle!);
    return true;
  }

  // ============================================================================
  // STEP 05: CONTACTS, RELATIONSHIPS, BLOCKING & USER DISCOVERY
  // ============================================================================

  public getPairKey(userAId: string, userBId: string): string {
    return [userAId, userBId].sort().join(':');
  }

  public seedRelationshipDirect(rel: UserRelationship): void {
    this.relationships.set(rel.id, rel);
    const pairKey = this.getPairKey(rel.requesterId, rel.addresseeId);
    this.pairToRelationshipId.set(pairKey, rel.id);
  }

  public getRelationshipBetween(userAId: string, userBId: string): UserRelationship | undefined {
    const pairKey = this.getPairKey(userAId, userBId);
    const relId = this.pairToRelationshipId.get(pairKey);
    return relId ? this.relationships.get(relId) : undefined;
  }

  public getRelationshipById(relationshipId: string): UserRelationship | undefined {
    return this.relationships.get(relationshipId);
  }

  public getRelationshipStatusForUser(currentUserId: string, targetUserId: string): RelationshipStatus {
    if (this.isBlockedBidirectional(currentUserId, targetUserId)) {
      return RelationshipStatus.BLOCKED;
    }

    const rel = this.getRelationshipBetween(currentUserId, targetUserId);
    if (!rel) return RelationshipStatus.NONE;

    if (rel.status === RelationshipStatus.ACCEPTED) {
      return RelationshipStatus.ACCEPTED;
    }

    if (rel.requesterId === currentUserId) {
      return RelationshipStatus.PENDING_OUTGOING;
    }

    if (rel.addresseeId === currentUserId) {
      return RelationshipStatus.PENDING_INCOMING;
    }

    return RelationshipStatus.NONE;
  }

  public createRelationshipRequest(
    requesterId: string,
    addresseeId: string
  ): { success: boolean; relationship?: UserRelationship; error?: string } {
    if (requesterId === addresseeId) {
      return { success: false, error: 'Cannot send a connection request to yourself' };
    }

    const targetAccount = this.accounts.get(addresseeId);
    if (!targetAccount || targetAccount.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Target user does not exist or is inactive' };
    }

    if (this.isBlockedBidirectional(requesterId, addresseeId)) {
      return { success: false, error: 'Unable to connect with this user due to privacy/blocking restrictions' };
    }

    const existingRel = this.getRelationshipBetween(requesterId, addresseeId);
    if (existingRel) {
      if (existingRel.status === RelationshipStatus.ACCEPTED) {
        return { success: false, error: 'User is already in your contacts' };
      }
      if (existingRel.requesterId === requesterId) {
        return { success: false, error: 'Connection request is already pending' };
      }
      if (existingRel.addresseeId === requesterId) {
        // Mutual connection attempt: auto-accept the existing incoming request!
        existingRel.status = RelationshipStatus.ACCEPTED;
        existingRel.updatedAt = new Date().toISOString();
        this.relationships.set(existingRel.id, existingRel);
        return { success: true, relationship: existingRel };
      }
    }

    const now = new Date().toISOString();
    const newRel: UserRelationship = {
      id: `rel_${CryptoService.randomUUID().slice(0, 8)}`,
      requesterId,
      addresseeId,
      status: RelationshipStatus.PENDING_OUTGOING,
      createdAt: now,
      updatedAt: now,
    };

    this.relationships.set(newRel.id, newRel);
    this.pairToRelationshipId.set(this.getPairKey(requesterId, addresseeId), newRel.id);

    return { success: true, relationship: newRel };
  }

  public acceptRelationship(
    relationshipId: string,
    addresseeId: string
  ): { success: boolean; relationship?: UserRelationship; error?: string } {
    const rel = this.relationships.get(relationshipId);
    if (!rel) {
      return { success: false, error: 'Connection request not found' };
    }

    if (rel.addresseeId !== addresseeId) {
      return { success: false, error: 'Unauthorized: Only the recipient can accept this connection request' };
    }

    if (rel.status === RelationshipStatus.ACCEPTED) {
      return { success: true, relationship: rel };
    }

    if (this.isBlockedBidirectional(rel.requesterId, rel.addresseeId)) {
      return { success: false, error: 'Cannot accept request because one of the users is blocked' };
    }

    rel.status = RelationshipStatus.ACCEPTED;
    rel.updatedAt = new Date().toISOString();
    this.relationships.set(rel.id, rel);

    return { success: true, relationship: rel };
  }

  public declineRelationship(
    relationshipId: string,
    addresseeId: string
  ): { success: boolean; error?: string } {
    const rel = this.relationships.get(relationshipId);
    if (!rel) {
      return { success: false, error: 'Connection request not found' };
    }

    if (rel.addresseeId !== addresseeId) {
      return { success: false, error: 'Unauthorized: Only the recipient can decline this request' };
    }

    this.relationships.delete(rel.id);
    this.pairToRelationshipId.delete(this.getPairKey(rel.requesterId, rel.addresseeId));

    return { success: true };
  }

  public cancelRelationship(
    relationshipId: string,
    requesterId: string
  ): { success: boolean; error?: string } {
    const rel = this.relationships.get(relationshipId);
    if (!rel) {
      return { success: false, error: 'Connection request not found' };
    }

    if (rel.requesterId !== requesterId) {
      return { success: false, error: 'Unauthorized: Only the sender can cancel this request' };
    }

    this.relationships.delete(rel.id);
    this.pairToRelationshipId.delete(this.getPairKey(rel.requesterId, rel.addresseeId));

    return { success: true };
  }

  public removeRelationship(
    userId: string,
    targetUserId: string
  ): { success: boolean; error?: string } {
    const rel = this.getRelationshipBetween(userId, targetUserId);
    if (!rel) {
      return { success: false, error: 'Contact relationship not found' };
    }

    this.relationships.delete(rel.id);
    this.pairToRelationshipId.delete(this.getPairKey(userId, targetUserId));

    return { success: true };
  }

  public getUserContacts(userId: string): ContactSummary[] {
    const contacts: ContactSummary[] = [];

    for (const rel of this.relationships.values()) {
      if (
        (rel.requesterId === userId || rel.addresseeId === userId) &&
        rel.status === RelationshipStatus.ACCEPTED
      ) {
        const otherUserId = rel.requesterId === userId ? rel.addresseeId : rel.requesterId;
        if (this.isBlockedBidirectional(userId, otherUserId)) continue;

        const otherProfile = this.profiles.get(otherUserId);
        const otherAccount = this.accounts.get(otherUserId);
        if (!otherProfile || !otherAccount || otherAccount.status !== AccountStatus.ACTIVE) continue;

        const showPhone = otherProfile.privacy.phoneNumberVisibility !== PrivacyVisibility.NOBODY;

        contacts.push({
          id: rel.id,
          userId: otherUserId,
          handle: otherProfile.handle,
          fullName: otherProfile.fullName,
          avatarUrl: otherProfile.avatarUrl,
          bio: otherProfile.bio,
          statusMessage: otherProfile.statusMessage,
          role: otherProfile.role,
          isVerified: otherProfile.isVerified,
          relationshipStatus: RelationshipStatus.ACCEPTED,
          phoneNumber: showPhone ? otherProfile.phoneNumber : undefined,
          presence: {
            status: PresenceStatus.ONLINE,
            lastSeenAt: otherAccount.lastLoginAt || otherProfile.updatedAt,
          },
          createdAt: rel.createdAt,
          updatedAt: rel.updatedAt,
        });
      }
    }

    return contacts.sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  public getUserPendingRequests(userId: string): {
    incoming: ContactSummary[];
    outgoing: ContactSummary[];
  } {
    const incoming: ContactSummary[] = [];
    const outgoing: ContactSummary[] = [];

    for (const rel of this.relationships.values()) {
      if (rel.status === RelationshipStatus.ACCEPTED) continue;

      if (rel.addresseeId === userId) {
        // Incoming request for this user
        const senderProfile = this.profiles.get(rel.requesterId);
        const senderAccount = this.accounts.get(rel.requesterId);
        if (senderProfile && senderAccount && senderAccount.status === AccountStatus.ACTIVE) {
          incoming.push({
            id: rel.id,
            userId: rel.requesterId,
            handle: senderProfile.handle,
            fullName: senderProfile.fullName,
            avatarUrl: senderProfile.avatarUrl,
            bio: senderProfile.bio,
            statusMessage: senderProfile.statusMessage,
            role: senderProfile.role,
            isVerified: senderProfile.isVerified,
            relationshipStatus: RelationshipStatus.PENDING_INCOMING,
            createdAt: rel.createdAt,
            updatedAt: rel.updatedAt,
          });
        }
      } else if (rel.requesterId === userId) {
        // Outgoing request sent by this user
        const targetProfile = this.profiles.get(rel.addresseeId);
        const targetAccount = this.accounts.get(rel.addresseeId);
        if (targetProfile && targetAccount && targetAccount.status === AccountStatus.ACTIVE) {
          outgoing.push({
            id: rel.id,
            userId: rel.addresseeId,
            handle: targetProfile.handle,
            fullName: targetProfile.fullName,
            avatarUrl: targetProfile.avatarUrl,
            bio: targetProfile.bio,
            statusMessage: targetProfile.statusMessage,
            role: targetProfile.role,
            isVerified: targetProfile.isVerified,
            relationshipStatus: RelationshipStatus.PENDING_OUTGOING,
            createdAt: rel.createdAt,
            updatedAt: rel.updatedAt,
          });
        }
      }
    }

    return {
      incoming: incoming.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      outgoing: outgoing.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    };
  }

  // ============================================================================
  // BLOCKING & SHIELDING
  // ============================================================================

  public blockUser(
    blockerId: string,
    blockedId: string,
    reason?: string
  ): { success: boolean; blockRecord?: UserBlockRecord; error?: string } {
    if (blockerId === blockedId) {
      return { success: false, error: 'You cannot block yourself' };
    }

    const targetAccount = this.accounts.get(blockedId);
    if (!targetAccount) {
      return { success: false, error: 'User to block does not exist' };
    }

    // Terminate any existing relationship immediately
    const existingRel = this.getRelationshipBetween(blockerId, blockedId);
    if (existingRel) {
      this.relationships.delete(existingRel.id);
      this.pairToRelationshipId.delete(this.getPairKey(blockerId, blockedId));
    }

    const key = `${blockerId}:${blockedId}`;
    const blockRecord: UserBlockRecord = {
      id: `blk_${CryptoService.randomUUID().slice(0, 8)}`,
      blockerId,
      blockedId,
      reason,
      createdAt: new Date().toISOString(),
    };

    this.blocks.set(key, blockRecord);
    return { success: true, blockRecord };
  }

  public unblockUser(
    blockerId: string,
    blockedId: string
  ): { success: boolean; error?: string } {
    const key = `${blockerId}:${blockedId}`;
    if (!this.blocks.has(key)) {
      return { success: false, error: 'User is not currently blocked' };
    }

    this.blocks.delete(key);
    return { success: true };
  }

  public isUserBlockedBy(blockerId: string, targetUserId: string): boolean {
    return this.blocks.has(`${blockerId}:${targetUserId}`);
  }

  public isBlockedBidirectional(userAId: string, userBId: string): boolean {
    return this.isUserBlockedBy(userAId, userBId) || this.isUserBlockedBy(userBId, userAId);
  }

  public isBlocked(userAId: string, userBId: string): boolean {
    return this.isBlockedBidirectional(userAId, userBId);
  }

  public getBlockedUsers(userId: string): UserBlockRecord[] {
    const list: UserBlockRecord[] = [];
    for (const [key, block] of this.blocks.entries()) {
      if (block.blockerId === userId) {
        const blockedProfile = this.profiles.get(block.blockedId);
        list.push({
          ...block,
          blockedUser: blockedProfile
            ? {
              userId: blockedProfile.userId,
              handle: blockedProfile.handle,
              fullName: blockedProfile.fullName,
              avatarUrl: blockedProfile.avatarUrl,
            }
            : undefined,
        });
      }
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  // ============================================================================
  // REPORTING FOUNDATION
  // ============================================================================

  public submitReport(
    reporterId: string,
    reportedUserId: string,
    category: ReportCategory,
    explanation?: string
  ): { success: boolean; report?: UserReportRecord; error?: string } {
    if (reporterId === reportedUserId) {
      return { success: false, error: 'You cannot report yourself' };
    }

    const targetAccount = this.accounts.get(reportedUserId);
    if (!targetAccount) {
      return { success: false, error: 'Reported user does not exist' };
    }

    const report: UserReportRecord = {
      id: `rep_${CryptoService.randomUUID().slice(0, 8)}`,
      reporterId,
      reportedUserId,
      category,
      explanation: explanation?.trim(),
      status: ReportStatus.PENDING,
      createdAt: new Date().toISOString(),
    };

    this.reports.set(report.id, report);
    return { success: true, report };
  }

  public getReports(): UserReportRecord[] {
    return Array.from(this.reports.values());
  }

  // ============================================================================
  // USER DISCOVERY & SEARCH (PRIVACY-AWARE)
  // ============================================================================

  public searchDiscoverableUsers(
    currentUserId: string,
    query: string,
    limit: number = 20,
    page: number = 1
  ): { users: DiscoverableUser[]; total: number; page: number; limit: number } {
    const cleanQuery = query.trim().toLowerCase().replace(/^@/, '');
    if (!cleanQuery) {
      return { users: [], total: 0, page, limit };
    }

    const callerProfile = this.profiles.get(currentUserId);
    const callerAllowsLastSeen = callerProfile?.privacy.lastSeenVisibility !== PrivacyVisibility.NOBODY;

    const matchedUsers: DiscoverableUser[] = [];

    for (const [userId, profile] of this.profiles.entries()) {
      if (userId === currentUserId) continue; // Skip self

      const account = this.accounts.get(userId);
      if (!account || account.status !== AccountStatus.ACTIVE) continue;

      // Shield if blocked in either direction
      if (this.isBlockedBidirectional(currentUserId, userId)) continue;

      const handleMatch = profile.handle.toLowerCase().includes(cleanQuery);
      const nameMatch = profile.fullName.toLowerCase().includes(cleanQuery);

      const normalizedPhoneQuery = CryptoService.normalizeNigerianPhone(cleanQuery);
      const phoneMatch =
        profile.privacy.phoneNumberVisibility !== PrivacyVisibility.NOBODY &&
        (profile.phoneNumber.includes(cleanQuery) ||
          (normalizedPhoneQuery.length > 5 && profile.phoneNumber === normalizedPhoneQuery));

      if (handleMatch || nameMatch || phoneMatch) {
        const relStatus = this.getRelationshipStatusForUser(currentUserId, userId);

        // Calculate phone visibility
        let visiblePhone: string | undefined = undefined;
        if (profile.privacy.phoneNumberVisibility === PrivacyVisibility.EVERYONE) {
          visiblePhone = profile.phoneNumber;
        } else if (
          profile.privacy.phoneNumberVisibility === PrivacyVisibility.CONTACTS &&
          relStatus === RelationshipStatus.ACCEPTED
        ) {
          visiblePhone = profile.phoneNumber;
        }

        // Calculate last seen visibility (with mutual reciprocity)
        let visibleLastSeen: string | undefined = undefined;
        if (callerAllowsLastSeen) {
          if (profile.privacy.lastSeenVisibility === PrivacyVisibility.EVERYONE) {
            visibleLastSeen = account.lastLoginAt || profile.updatedAt;
          } else if (
            profile.privacy.lastSeenVisibility === PrivacyVisibility.CONTACTS &&
            relStatus === RelationshipStatus.ACCEPTED
          ) {
            visibleLastSeen = account.lastLoginAt || profile.updatedAt;
          }
        }

        matchedUsers.push({
          userId: profile.userId,
          handle: profile.handle,
          fullName: profile.fullName,
          avatarUrl: profile.avatarUrl,
          bio: profile.bio,
          statusMessage: profile.statusMessage,
          role: profile.role,
          isVerified: profile.isVerified,
          relationshipStatus: relStatus,
          phoneNumber: visiblePhone,
          lastSeenAt: visibleLastSeen,
        });
      }
    }

    const total = matchedUsers.length;
    const startIndex = (page - 1) * limit;
    const paginated = matchedUsers.slice(startIndex, startIndex + limit);

    return {
      users: paginated,
      total,
      page,
      limit,
    };
  }

  // ============================================================================
  // STEP 06: CONVERSATION ARCHITECTURE & ONE-TO-ONE CHAT
  // ============================================================================

  /**
   * Generates deterministic direct conversation key between two users
   */
  private generateDirectKey(userIdA: string, userIdB: string): string {
    const sorted = [userIdA, userIdB].sort();
    return `direct:${sorted[0]}:${sorted[1]}`;
  }

  /**
   * Gets or atomically creates a 1-to-1 direct conversation between caller and target.
   * Guarantees that User A ↔ User B resolves to exactly one conversation without duplicate creation.
   */
  public getOrCreateDirectConversation(
    callerId: string,
    targetUserId: string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number; isNew?: boolean } {
    // 1. Prevent self-conversation
    if (callerId === targetUserId) {
      return { success: false, error: 'Self-conversations are not permitted', statusCode: 400 };
    }

    // 2. Validate caller account
    const callerAccount = this.accounts.get(callerId);
    if (!callerAccount || callerAccount.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Caller account is inactive or unauthorized', statusCode: 401 };
    }

    // 3. Validate target account
    const targetAccount = this.accounts.get(targetUserId);
    const targetProfile = this.profiles.get(targetUserId);
    if (!targetAccount || !targetProfile) {
      return { success: false, error: 'Target user does not exist', statusCode: 404 };
    }

    if (targetAccount.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Target user account is deactivated or unavailable', statusCode: 403 };
    }

    // 4. Enforce bidirectional blocking rules
    if (this.isBlockedBidirectional(callerId, targetUserId)) {
      return {
        success: false,
        error: 'Cannot initiate conversation due to user blocking or privacy restrictions',
        statusCode: 403,
      };
    }

    // 5. Check if direct conversation already exists
    const directKey = this.generateDirectKey(callerId, targetUserId);
    const existingId = this.directKeyToConversationId.get(directKey);

    if (existingId) {
      const existingConv = this.conversations.get(existingId);
      if (existingConv) {
        // Return existing conversation with other participant populated for caller
        const members = this.conversationMembers.get(existingId) || [];
        const enriched: Conversation = {
          ...existingConv,
          members,
          otherParticipant: targetProfile,
        };
        return { success: true, conversation: enriched, isNew: false, statusCode: 200 };
      }
    }

    // 6. Create new atomic direct conversation
    const now = new Date().toISOString();
    const conversationId = CryptoService.generateUUID();

    const callerMember: ConversationMember = {
      id: CryptoService.generateUUID(),
      conversationId,
      userId: callerId,
      user: this.profiles.get(callerId),
      role: ConversationMemberRole.OWNER,
      joinedAt: now,
      status: 'active',
      isMuted: false,
    };

    const targetMember: ConversationMember = {
      id: CryptoService.generateUUID(),
      conversationId,
      userId: targetUserId,
      user: targetProfile,
      role: ConversationMemberRole.MEMBER,
      joinedAt: now,
      status: 'active',
      isMuted: false,
    };

    const newConversation: Conversation = {
      id: conversationId,
      type: ConversationType.DIRECT,
      createdBy: callerId,
      directKey,
      members: [callerMember, targetMember],
      otherParticipant: targetProfile,
      unreadCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.conversations.set(conversationId, newConversation);
    this.directKeyToConversationId.set(directKey, conversationId);
    this.conversationMembers.set(conversationId, [callerMember, targetMember]);
    this.conversationMessages.set(conversationId, []);

    return {
      success: true,
      conversation: newConversation,
      isNew: true,
      statusCode: 201,
    };
  }

  /**
   * Retrieves conversation by ID verifying that caller is an authorized member
   */
  public getConversationById(
    conversationId: string,
    callerId: string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));

    if (!callerMember) {
      return { success: false, error: 'Access denied: You are not an active member of this conversation', statusCode: 403 };
    }

    if (conversation.status === 'disbanded') {
      return { success: false, error: 'Conversation has been disbanded', statusCode: 404 };
    }

    const activeMembers = members
      .filter((m) => !m.status || m.status === 'active')
      .map((m) => ({
        ...m,
        user: this.profiles.get(m.userId),
      }));

    // For direct conversations, resolve other participant
    let otherParticipant: UserProfile | undefined = undefined;
    if (conversation.type === ConversationType.DIRECT) {
      const otherMember = members.find((m) => m.userId !== callerId);
      if (otherMember) {
        // Check if blocked
        if (this.isBlockedBidirectional(callerId, otherMember.userId)) {
          return {
            success: false,
            error: 'Conversation unavailable due to privacy or block restrictions',
            statusCode: 403,
          };
        }
        otherParticipant = this.profiles.get(otherMember.userId);
      }
    }

    // Populate last message if any
    let lastMessage: Message | undefined = undefined;
    if (conversation.lastMessage) {
      this.expireMessageIfNeeded(conversation.lastMessage);
      lastMessage = conversation.lastMessage;
    }

    return {
      success: true,
      conversation: {
        ...conversation,
        disappearingDuration: this.disappearingPolicies.get(conversationId)?.duration || DisappearingMessageDuration.OFF,
        disappearingConfiguredBy: this.disappearingPolicies.get(conversationId)?.configuredBy,
        disappearingConfiguredAt: this.disappearingPolicies.get(conversationId)?.configuredAt,
        members: activeMembers,
        memberCount: activeMembers.length,
        otherParticipant,
        lastMessage,
      },
      statusCode: 200,
    };
  }

  public getActiveConversationMembers(conversationId: string): ConversationMember[] {
    const members = this.conversationMembers.get(conversationId) || [];
    return members.filter((m) => !m.status || m.status === 'active');
  }

  /**
   * Retrieves all conversations for the authenticated user, formatted as summary list
   */
  public getUserConversations(callerId: string): ConversationSummaryItem[] {
    const results: ConversationSummaryItem[] = [];

    for (const [convId, conv] of this.conversations.entries()) {
      const members = this.conversationMembers.get(convId) || [];
      const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
      if (!callerMember) continue;
      if (conv.status === 'disbanded') continue;

      let title = conv.title || (conv.type === ConversationType.GROUP ? 'Group Chat' : 'Conversation');
      let avatarUrl = conv.avatarUrl;
      let otherParticipant: UserProfile | undefined = undefined;
      const activeMembers = members.filter((m) => !m.status || m.status === 'active');
      const memberCount = conv.type === ConversationType.GROUP ? activeMembers.length : undefined;

      if (conv.type === ConversationType.DIRECT) {
        const otherMember = members.find((m) => m.userId !== callerId);
        if (otherMember) {
          // If blocked in either direction, omit from active discovery list
          if (this.isBlockedBidirectional(callerId, otherMember.userId)) {
            continue;
          }
          otherParticipant = this.profiles.get(otherMember.userId);
          if (otherParticipant) {
            title = otherParticipant.fullName;
            avatarUrl = otherParticipant.avatarUrl;
          }
        }
      }

      // Format last message preview
      let lastMsgSummary: ConversationSummaryItem['lastMessage'] = undefined;
      if (conv.lastMessage) {
        this.expireMessageIfNeeded(conv.lastMessage);
        const senderProfile = this.profiles.get(conv.lastMessage.senderId);
        lastMsgSummary = {
          id: conv.lastMessage.id,
          content: conv.lastMessage.content,
          senderId: conv.lastMessage.senderId,
          senderHandle: senderProfile?.handle,
          createdAt: conv.lastMessage.createdAt,
          type: conv.lastMessage.type,
          status: conv.lastMessage.status,
        };
      }

      // Calculate unread count for caller
      const messageIds = this.conversationMessages.get(convId) || [];
      let unread = 0;
      let lastReadIndex = -1;
      if (callerMember.lastReadMessageId) {
        lastReadIndex = messageIds.indexOf(callerMember.lastReadMessageId);
      }

      for (let i = 0; i < messageIds.length; i++) {
        if (i <= lastReadIndex) continue;
        const msg = this.messages.get(messageIds[i]);
        if (msg && msg.senderId !== callerId) {
          unread++;
        }
      }

      results.push({
        id: conv.id,
        type: conv.type,
        title,
        description: conv.description,
        avatarUrl,
        memberCount,
        ownerId: conv.ownerId,
        otherParticipant,
        lastMessage: lastMsgSummary,
        unreadCount: unread,
        isMuted: callerMember.isMuted,
        updatedAt: conv.updatedAt,
        createdAt: conv.createdAt,
      });
    }

    // Sort by latest activity descending
    return results.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  /**
   * Sends a text message to an authorized conversation
   * Server determines sender identity, enforces membership, checks blocking & idempotency
   */
  public sendMessage(
    conversationId: string,
    senderId: string,
    dto: SendMessageDTO
  ): { success: boolean; message?: Message; error?: string; statusCode?: number; deduplicated?: boolean } {
    // 1. Validate content and attachments
    const cleanContent = (dto.content || '').trim();
    if (dto.poll) {
      const poll = this.validatePollDTO(dto.poll);
      if (!poll.success) return { success: false, error: poll.error, statusCode: 400 };
    }
    const hasAttachments = !!(dto.attachmentIds && dto.attachmentIds.length > 0);

    if (!cleanContent && !hasAttachments) {
      return { success: false, error: 'Message content or at least one attachment is required', statusCode: 400 };
    }

    if (cleanContent.length > 4000) {
      return { success: false, error: 'Message exceeds maximum allowed length of 4000 characters', statusCode: 400 };
    }

    // 2. Validate conversation existence
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    // 3. Verify sender membership & group permissions
    const members = this.conversationMembers.get(conversationId) || [];
    const senderMember = members.find((m) => m.userId === senderId && (!m.status || m.status === 'active'));
    if (!senderMember) {
      return { success: false, error: 'Forbidden: Sender is not an active member of this conversation', statusCode: 403 };
    }

    if (conversation.status === 'disbanded') {
      return { success: false, error: 'Cannot send message to a disbanded group', statusCode: 400 };
    }

    if (conversation.type === ConversationType.GROUP) {
      if (conversation.settings?.onlyAdminsCanPost) {
        const isOwnerOrAdmin = senderMember.role === ConversationMemberRole.OWNER || senderMember.role === ConversationMemberRole.ADMIN;
        if (!isOwnerOrAdmin) {
          return { success: false, error: 'Only administrators are permitted to send messages in this group', statusCode: 403 };
        }
      }
    }

    // 4. Verify sender account is active
    const senderAccount = this.accounts.get(senderId);
    const senderProfile = this.profiles.get(senderId);
    if (!senderAccount || senderAccount.status !== AccountStatus.ACTIVE || !senderProfile) {
      return { success: false, error: 'Sender account is inactive or not found', statusCode: 401 };
    }

    // 5. Verify direct conversation participants are not blocked
    if (conversation.type === ConversationType.DIRECT) {
      const recipientMember = members.find((m) => m.userId !== senderId);
      if (recipientMember && this.isBlockedBidirectional(senderId, recipientMember.userId)) {
        return {
          success: false,
          error: 'Cannot send message to a blocked contact',
          statusCode: 403,
        };
      }
    }

    // 6. Validate and collect attachments if provided
    const attachmentsToLink: Attachment[] = [];
    if (hasAttachments) {
      for (const attId of dto.attachmentIds!) {
        const att = this.attachments.get(attId);
        if (!att || att.deletedAt) {
          return { success: false, error: `Attachment ${attId} not found`, statusCode: 404 };
        }
        if (att.ownerId !== senderId) {
          return { success: false, error: 'Forbidden: You do not own this attachment', statusCode: 403 };
        }
        if (att.uploadStatus !== AttachmentStatus.READY) {
          return { success: false, error: `Attachment ${attId} is not ready (status: ${att.uploadStatus})`, statusCode: 400 };
        }
        if (att.messageId) {
          return { success: false, error: `Attachment ${attId} is already linked to another message`, statusCode: 400 };
        }
        attachmentsToLink.push(att);
      }
    }

    // 7. Idempotency protection against duplicate submissions
    if (dto.clientMessageId) {
      const idempotencyKey = `${conversationId}:${dto.clientMessageId}`;
      const existingMsgId = this.idempotencyMap.get(idempotencyKey);
      if (existingMsgId) {
        const existingMsg = this.messages.get(existingMsgId);
        if (existingMsg) {
          return {
            success: true,
            message: existingMsg,
            deduplicated: true,
            statusCode: 200,
          };
        }
      }
    }

    // 8. Determine message type
    let finalType = dto.type || MessageType.TEXT;
    if ((!dto.type || dto.type === MessageType.TEXT) && attachmentsToLink.length > 0) {
      const firstCat = attachmentsToLink[0].mediaCategory;
      if (firstCat === MediaCategory.IMAGE) finalType = MessageType.IMAGE;
      else if (firstCat === MediaCategory.VIDEO) finalType = MessageType.VIDEO;
      else if (firstCat === MediaCategory.AUDIO) finalType = MessageType.AUDIO;
      else if (firstCat === MediaCategory.DOCUMENT) finalType = MessageType.DOCUMENT;
      else finalType = MessageType.FILE;
    }

    // 9. Validate reply reference if provided
    let replyToPreview: Message | undefined = undefined;
    if (dto.replyToId) {
      const targetReply = this.messages.get(dto.replyToId);
      if (!targetReply || targetReply.conversationId !== conversationId) {
        return { success: false, error: 'Referenced reply message not found in this conversation', statusCode: 400 };
      }
      replyToPreview = targetReply.isDeleted
        ? { ...targetReply, content: 'This message was deleted' }
        : targetReply;
    }

    // 10. Construct and persist new message
    const now = new Date().toISOString();
    const messageId = CryptoService.generateUUID();
    const policy = this.disappearingPolicies.get(conversationId);
    const expiresAt = policy && policy.duration > DisappearingMessageDuration.OFF
      ? new Date(Date.parse(now) + policy.duration * 1000).toISOString()
      : undefined;

    // Link attachments
    for (const att of attachmentsToLink) {
      att.messageId = messageId;
      att.conversationId = conversationId;
      att.updatedAt = now;
    }

    const messageAttachmentDTOs = attachmentsToLink.map((att) => ({
      id: att.id,
      url: att.secureUrl,
      fileName: att.originalFileName,
      fileSize: att.fileSizeBytes,
      mimeType: att.mimeType,
      thumbnailUrl: att.thumbnailUrl || undefined,
      duration: att.durationSeconds || undefined,
      width: att.width || undefined,
      height: att.height || undefined,
      mediaCategory: att.mediaCategory,
    }));

    const newMessage: Message = {
      id: messageId,
      conversationId,
      senderId,
      sender: senderProfile,
      content: cleanContent,
      type: finalType,
      status: MessageStatus.SENT,
      clientMessageId: dto.clientMessageId,
      replyToId: dto.replyToId,
      replyTo: replyToPreview,
      attachments: messageAttachmentDTOs.length > 0 ? messageAttachmentDTOs : undefined,
      reactions: [],
      isEdited: false,
      isDeleted: false,
      deletedFor: [],
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    if (dto.poll) {
      const pollId = CryptoService.generateUUID();
      const poll: Poll = { id: pollId, messageId, creatorId: senderId, question: dto.poll.question.trim(), allowsMultiple: !!dto.poll.allowsMultiple, status: 'active', expiresAt: dto.poll.expiresAt, options: dto.poll.options.map((text, position) => ({ id: CryptoService.generateUUID(), text: text.trim(), position })) };
      this.polls.set(pollId, poll);
      this.pollVotes.set(pollId, new Map());
      newMessage.poll = { ...poll, options: poll.options.map((option) => ({ ...option })) };
      newMessage.type = MessageType.POLL;
    }
    if (dto.poll?.mentionAccountIds) {
      const mentionIds = [...new Set(dto.poll.mentionAccountIds)];
      if (mentionIds.length > 20 || mentionIds.some((id) => !this.isConversationMember(conversationId, id) || this.isBlockedBidirectional(senderId, id))) return { success: false, error: 'Mentioned accounts must be eligible conversation members', statusCode: 403 };
      newMessage.mentions = mentionIds.map((accountId) => ({ messageId, accountId, createdAt: now }));
    }

    this.messages.set(messageId, newMessage);
    if (attachmentsToLink.length > 0) {
      this.messageAttachments.set(messageId, attachmentsToLink.map((a) => a.id));
    }

    const messageList = this.conversationMessages.get(conversationId) || [];
    messageList.push(messageId);
    this.conversationMessages.set(conversationId, messageList);

    if (dto.clientMessageId) {
      this.idempotencyMap.set(`${conversationId}:${dto.clientMessageId}`, messageId);
    }

    // Update conversation metadata
    conversation.lastMessage = newMessage;
    conversation.updatedAt = now;

    return {
      success: true,
      message: newMessage,
      statusCode: 201,
    };
  }

  /**
   * Retrieves paginated messages for a conversation with cursor support
   */
  public getConversationMessages(
    conversationId: string,
    callerId: string,
    cursor?: string,
    limit: number = 50
  ): { success: boolean; data?: PaginatedMessagesResult; error?: string; statusCode?: number } {
    // 1. Check conversation exists
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    // 2. Verify membership
    const members = this.conversationMembers.get(conversationId) || [];
    const isMember = members.some((m) => m.userId === callerId);
    if (!isMember) {
      return { success: false, error: 'Access denied: You are not a member of this conversation', statusCode: 403 };
    }

    // 3. Get message IDs
    const messageIds = this.conversationMessages.get(conversationId) || [];
    const safeLimit = Math.min(Math.max(1, limit), 100);

    // If no messages
    if (messageIds.length === 0) {
      return {
        success: true,
        data: {
          messages: [],
          hasMore: false,
          totalCount: 0,
        },
        statusCode: 200,
      };
    }

    // Cursor pagination (cursor is a messageId)
    let endIndex = messageIds.length;
    if (cursor) {
      const cursorIndex = messageIds.indexOf(cursor);
      if (cursorIndex !== -1) {
        endIndex = cursorIndex;
      }
    }

    const startIndex = Math.max(0, endIndex - safeLimit);
    const selectedIds = messageIds.slice(startIndex, endIndex);
    const hasMore = startIndex > 0;
    const nextCursor = hasMore ? messageIds[startIndex] : undefined;

    const messagesList: Message[] = [];
    for (const msgId of selectedIds) {
      const msg = this.messages.get(msgId);
      if (msg) {
        this.expireMessageIfNeeded(msg);
        // Filter out messages deleted for caller (Delete For Me)
        if (msg.deletedFor && msg.deletedFor.includes(callerId)) {
          continue;
        }

        // Attach reactions
        const reactions = this.messageReactions.get(msg.id) || [];
        const pin = this.pinnedMessages.get(msg.id);
        const enrichedMsg: Message = {
          ...msg,
          reactions,
          isPinned: Boolean(pin && !msg.isDeleted),
          pinnedAt: pin?.pinnedAt,
          pinnedBy: pin?.pinnedBy,
          isSaved: this.savedMessages.get(callerId)?.has(msg.id) || false,
        };

        // Attach populated replyTo if replyToId exists
        if (msg.replyToId) {
          const original = this.messages.get(msg.replyToId);
          if (original) {
            enrichedMsg.replyTo = original.isDeleted
              ? { ...original, content: 'This message was deleted' }
              : original;
          }
        }

        messagesList.push(enrichedMsg);
      }
    }

    return {
      success: true,
      data: {
        messages: messagesList,
        nextCursor,
        hasMore,
        totalCount: messageIds.length,
      },
      statusCode: 200,
    };
  }

  /**
   * Checks if a user is an active member of a conversation
   */
  public isConversationMember(conversationId: string, userId: string): boolean {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.status === 'disbanded') return false;
    const members = this.conversationMembers.get(conversationId) || [];
    return members.some((m) => m.userId === userId && (!m.status || m.status === 'active'));
  }

  public recordSyncEvent(input: Omit<SyncEvent, 'sequence' | 'eventId' | 'createdAt'>): SyncEvent {
    const event: SyncEvent = { ...input, sequence: ++this.syncSequence, eventId: CryptoService.randomUUID(), createdAt: new Date().toISOString() };
    this.syncEvents.push(event);
    if (this.syncEvents.length > 10000) this.syncEvents.splice(0, this.syncEvents.length - 10000);
    return event;
  }

  public getSyncChanges(accountId: string, cursor: number = 0, limit: number = 100): { success: boolean; data?: SyncBatch; error?: string; statusCode?: number } {
    if (!this.accounts.has(accountId)) return { success: false, error: 'Account not found', statusCode: 404 };
    const safeCursor = Number.isInteger(cursor) && cursor >= 0 ? cursor : 0;
    const safeLimit = Math.min(Math.max(1, Number.isInteger(limit) ? limit : 100), 200);
    const events = this.syncEvents.filter((event) => event.sequence > safeCursor && (!event.conversationId || this.isConversationMember(event.conversationId, accountId)) && (!event.targetAccountId || event.targetAccountId === accountId)).slice(0, safeLimit).map((event) => ({ ...event, payload: { ...event.payload, message: event.payload.message ? this.safeSyncMessage(event.payload.message.id, accountId) : undefined } })).filter((event) => event.payload.message !== undefined || event.eventType !== 'message:received');
    const nextCursor = events.length ? events[events.length - 1].sequence : safeCursor;
    return { success: true, data: { events, nextCursor, hasMore: this.syncEvents.some((event) => event.sequence > nextCursor), }, statusCode: 200 };
  }

  private safeSyncMessage(messageId: string, accountId: string): Message | undefined {
    const message = this.messages.get(messageId);
    if (!message || !this.isConversationMember(message.conversationId, accountId)) return undefined;
    this.expireMessageIfNeeded(message);
    if (message.isDeleted) return { ...message, content: 'This message was deleted', attachments: undefined, poll: undefined, mentions: undefined, reactions: [] };
    return { ...message, reactions: this.messageReactions.get(message.id) || [] };
  }

  public getDisappearingPolicy(conversationId: string, userId: string): { success: boolean; duration?: DisappearingMessageDuration; configuredBy?: string; configuredAt?: string; error?: string; statusCode?: number } {
    if (!this.conversations.has(conversationId)) return { success: false, error: 'Conversation not found', statusCode: 404 };
    if (!this.isConversationMember(conversationId, userId)) return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    const policy = this.disappearingPolicies.get(conversationId);
    return { success: true, duration: policy?.duration || DisappearingMessageDuration.OFF, configuredBy: policy?.configuredBy, configuredAt: policy?.configuredAt, statusCode: 200 };
  }

  public setDisappearingPolicy(conversationId: string, userId: string, duration: DisappearingMessageDuration): { success: boolean; duration?: DisappearingMessageDuration; configuredBy?: string; configuredAt?: string; error?: string; statusCode?: number } {
    if (!Object.values(DisappearingMessageDuration).filter((value) => typeof value === 'number').includes(duration)) return { success: false, error: 'Unsupported disappearing-message duration', statusCode: 400 };
    const conversation = this.conversations.get(conversationId);
    if (!conversation) return { success: false, error: 'Conversation not found', statusCode: 404 };
    if (!this.isConversationMember(conversationId, userId)) return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    const member = (this.conversationMembers.get(conversationId) || []).find((entry) => entry.userId === userId);
    const authorized = conversation.type !== ConversationType.GROUP || member?.role === ConversationMemberRole.OWNER || member?.role === ConversationMemberRole.ADMIN;
    if (!authorized) return { success: false, error: 'Forbidden: Only group administrators can change disappearing-message settings', statusCode: 403 };
    const configuredAt = new Date().toISOString();
    this.disappearingPolicies.set(conversationId, { duration, configuredBy: userId, configuredAt });
    conversation.updatedAt = configuredAt;
    return { success: true, duration, configuredBy: userId, configuredAt, statusCode: 200 };
  }

  public expireMessagesInConversation(conversationId: string): string[] {
    const expiredIds: string[] = [];
    for (const messageId of this.conversationMessages.get(conversationId) || []) {
      const message = this.messages.get(messageId);
      if (message && this.expireMessageIfNeeded(message)) expiredIds.push(messageId);
    }
    return expiredIds;
  }

  private expireMessageIfNeeded(message: Message): boolean {
    if (message.isDeleted || !message.expiresAt || Date.parse(message.expiresAt) > Date.now()) return false;
    const expiredAt = message.expiresAt;
    message.isDeleted = true;
    message.deletedAt = expiredAt;
    message.deletedBy = undefined;
    message.content = 'This message was deleted';
    message.attachments = undefined;
    message.poll = undefined;
    message.mentions = undefined;
    message.reactions = [];
    message.updatedAt = new Date().toISOString();
    this.messageReactions.delete(message.id);
    this.pinnedMessages.delete(message.id);
    const conversation = this.conversations.get(message.conversationId);
    if (conversation?.lastMessage?.id === message.id) conversation.lastMessage = { ...message };
    return true;
  }

  public isMessageExpired(messageId: string): boolean {
    const message = this.messages.get(messageId);
    return !!message && this.expireMessageIfNeeded(message);
  }

  /**
   * Returns a single message by ID
   */
  public getMessageById(messageId: string): Message | undefined {
    return this.messages.get(messageId);
  }

  /**
   * Edits message content (Step 10)
   * Enforces server-authoritative ownership, text-only type, 15-minute time window,
   * non-deleted status, and updates conversation metadata.
   */
  public editMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    dto: EditMessageDTO
  ): { success: boolean; message?: Message; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    if (!this.isConversationMember(conversationId, userId)) {
      return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    }

    const msg = this.messages.get(messageId);
    if (!msg || msg.conversationId !== conversationId) {
      return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    }

    if (msg.isDeleted) {
      return { success: false, error: 'Cannot edit a deleted message', statusCode: 400 };
    }

    if (this.expireMessageIfNeeded(msg)) return { success: false, error: 'Cannot edit an expired message', statusCode: 410 };

    if (msg.senderId !== userId) {
      return { success: false, error: 'Forbidden: Only the message author can edit this message', statusCode: 403 };
    }

    if (msg.type !== MessageType.TEXT) {
      return { success: false, error: 'Only text messages can be edited', statusCode: 400 };
    }

    // 15 minutes edit eligibility window (900,000 ms)
    const elapsed = Date.now() - new Date(msg.createdAt).getTime();
    if (elapsed > 15 * 60 * 1000) {
      return { success: false, error: 'Messages can only be edited within 15 minutes of sending', statusCode: 400 };
    }

    const cleanContent = (dto.content || '').trim();
    if (!cleanContent) {
      return { success: false, error: 'Edited message content cannot be empty', statusCode: 400 };
    }

    if (cleanContent.length > 4000) {
      return { success: false, error: 'Edited message exceeds maximum length of 4000 characters', statusCode: 400 };
    }

    const now = new Date().toISOString();
    msg.content = cleanContent;
    msg.isEdited = true;
    msg.editedAt = now;
    msg.updatedAt = now;

    if (conversation.lastMessage?.id === messageId) {
      conversation.lastMessage = { ...msg };
      conversation.updatedAt = now;
    }

    return { success: true, message: msg, statusCode: 200 };
  }

  /**
   * Deletes a message for self or everyone (Step 10)
   * Self: Hides message from caller's view (deletedFor array)
   * Everyone: Soft deletion tombstone with permission checks (author or group admin)
   */
  public deleteMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    deleteFor: 'self' | 'everyone'
  ): { success: boolean; isDeletedForEveryone?: boolean; message?: Message; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    if (!this.isConversationMember(conversationId, userId)) {
      return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    }

    const msg = this.messages.get(messageId);
    if (!msg || msg.conversationId !== conversationId) {
      return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    }

    if (this.expireMessageIfNeeded(msg)) return { success: false, error: 'Cannot delete an expired message', statusCode: 410 };

    if (deleteFor === 'self') {
      msg.deletedFor = msg.deletedFor || [];
      if (!msg.deletedFor.includes(userId)) {
        msg.deletedFor.push(userId);
      }
      return { success: true, isDeletedForEveryone: false, message: msg, statusCode: 200 };
    }

    // Delete for Everyone: author OR group admin/owner
    const isAuthor = msg.senderId === userId;
    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === userId);
    const isGroupAdmin = conversation.type === ConversationType.GROUP &&
      (callerMember?.role === ConversationMemberRole.OWNER || callerMember?.role === ConversationMemberRole.ADMIN);

    if (!isAuthor && !isGroupAdmin) {
      return { success: false, error: 'Forbidden: You do not have permission to delete this message for everyone', statusCode: 403 };
    }

    // Authors have a 24-hour window to delete for everyone (group admins can moderate anytime)
    if (isAuthor && !isGroupAdmin) {
      const elapsed = Date.now() - new Date(msg.createdAt).getTime();
      if (elapsed > 24 * 60 * 60 * 1000) {
        return { success: false, error: 'Messages can only be deleted for everyone within 24 hours of sending', statusCode: 400 };
      }
    }

    const now = new Date().toISOString();
    msg.isDeleted = true;
    msg.deletedAt = now;
    msg.deletedBy = userId;
    msg.content = 'This message was deleted';
    msg.attachments = undefined;
    msg.reactions = [];
    this.messageReactions.delete(messageId);
    this.pinnedMessages.delete(messageId);
    msg.updatedAt = now;

    if (conversation.lastMessage?.id === messageId) {
      conversation.lastMessage = { ...msg };
      conversation.updatedAt = now;
    }

    return { success: true, isDeletedForEveryone: true, message: msg, statusCode: 200 };
  }

  /**
   * Adds or toggles a message reaction (Step 10)
   * Enforces approved reaction emoji set, uniqueness per user, and member access
   */
  public reactToMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    emoji: string
  ): {
    success: boolean;
    action?: 'added' | 'removed' | 'updated';
    emoji?: string;
    reactions?: MessageReaction[];
    message?: Message;
    error?: string;
    statusCode?: number;
  } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    if (!this.isConversationMember(conversationId, userId)) {
      return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    }
    if (conversation.type === ConversationType.DIRECT && this.isBlockedBidirectional(userId, conversation.members?.find((member) => member.userId !== userId)?.userId || '')) return { success: false, error: 'Reactions are unavailable for blocked conversations', statusCode: 403 };

    const msg = this.messages.get(messageId);
    if (!msg || msg.conversationId !== conversationId) {
      return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    }

    if (this.expireMessageIfNeeded(msg)) return { success: false, error: 'Cannot react to an expired message', statusCode: 410 };

    if (msg.isDeleted) {
      return { success: false, error: 'Cannot react to a deleted message', statusCode: 400 };
    }

    const isApproved = (APPROVED_REACTIONS as readonly string[]).includes(emoji);
    if (!isApproved) {
      return {
        success: false,
        error: `Reaction emoji '${emoji}' is not supported. Approved reactions: ${APPROVED_REACTIONS.join(' ')}`,
        statusCode: 400,
      };
    }

    let reactions = this.messageReactions.get(messageId) || [];
    const existingIdx = reactions.findIndex((r) => r.userId === userId);
    let action: 'added' | 'removed' | 'updated';

    if (existingIdx !== -1) {
      if (reactions[existingIdx].emoji === emoji) {
        // Toggle off reaction
        reactions.splice(existingIdx, 1);
        action = 'removed';
      } else {
        // Change to new emoji
        reactions[existingIdx].emoji = emoji;
        reactions[existingIdx].createdAt = new Date().toISOString();
        action = 'updated';
      }
    } else {
      const userProfile = this.profiles.get(userId);
      reactions.push({
        id: CryptoService.generateUUID(),
        messageId,
        conversationId,
        emoji,
        userId,
        user: userProfile,
        createdAt: new Date().toISOString(),
      });
      action = 'added';
    }

    this.messageReactions.set(messageId, reactions);
    msg.reactions = [...reactions];

    return { success: true, action, emoji, reactions, message: msg, statusCode: 200 };
  }

  public votePoll(conversationId: string, pollId: string, userId: string, optionIds: string[]): { success: boolean; poll?: Poll; error?: string; statusCode?: number } {
    const poll = this.polls.get(pollId);
    if (!poll) return { success: false, error: 'Poll not found', statusCode: 404 };
    const message = this.messages.get(poll.messageId);
    if (!message || message.conversationId !== conversationId || !this.isConversationMember(conversationId, userId)) return { success: false, error: 'Poll access denied', statusCode: 403 };
    if (this.expireMessageIfNeeded(message)) return { success: false, error: 'Poll message has expired', statusCode: 410 };
    if (message.isDeleted || poll.status !== 'active' || (poll.expiresAt && Date.now() >= new Date(poll.expiresAt).getTime())) { poll.status = poll.expiresAt && Date.now() >= new Date(poll.expiresAt).getTime() ? 'expired' : poll.status; return { success: false, error: 'Poll is no longer active', statusCode: 410 }; }
    const selected = [...new Set(optionIds)];
    if (!poll.allowsMultiple && selected.length !== 1) return { success: false, error: 'Single-choice polls require one option', statusCode: 400 };
    if (poll.allowsMultiple && selected.length > poll.options.length) return { success: false, error: 'Too many poll options selected', statusCode: 400 };
    if (selected.some((id) => !poll.options.some((option) => option.id === id))) return { success: false, error: 'Poll option does not belong to this poll', statusCode: 400 };
    const votes = this.pollVotes.get(pollId)!;
    votes.set(userId, new Set(selected));
    const counts: Record<string, number> = {}; for (const option of poll.options) counts[option.id] = 0; for (const vote of votes.values()) for (const id of vote) counts[id]++;
    return { success: true, poll: { ...poll, voteCounts: counts, totalVotes: votes.size, selectedOptionIds: selected, options: poll.options.map((option) => ({ ...option })) }, statusCode: 200 };
  }

  private validatePollDTO(dto: PollDTO): { success: boolean; error?: string } {
    const options = dto.options?.map((option) => option.trim()).filter(Boolean) || [];
    const normalized = options.map((option) => option.toLowerCase());
    if (!dto.question?.trim() || dto.question.trim().length > 500) return { success: false, error: 'Poll question is required and bounded' };
    if (options.length < 2 || options.length > 10 || new Set(normalized).size !== options.length || options.some((option) => option.length > 120)) return { success: false, error: 'Poll options are invalid' };
    if (dto.expiresAt && new Date(dto.expiresAt).getTime() <= Date.now()) return { success: false, error: 'Poll expiration must be in the future' };
    return { success: true };
  }

  /**
   * Removes a user's reaction from a message (Step 10)
   */
  public removeReaction(
    conversationId: string,
    messageId: string,
    userId: string,
    emoji?: string
  ): { success: boolean; reactions?: MessageReaction[]; message?: Message; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    if (!this.isConversationMember(conversationId, userId)) {
      return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    }

    const msg = this.messages.get(messageId);
    if (!msg || msg.conversationId !== conversationId) {
      return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    }

    if (this.expireMessageIfNeeded(msg)) return { success: false, error: 'Cannot remove a reaction from an expired message', statusCode: 410 };

    if (msg.isDeleted) {
      return { success: false, error: 'Cannot react to a deleted message', statusCode: 400 };
    }

    let reactions = this.messageReactions.get(messageId) || [];
    reactions = reactions.filter((r) => r.userId !== userId || (emoji && r.emoji !== emoji));
    this.messageReactions.set(messageId, reactions);
    msg.reactions = [...reactions];

    return { success: true, reactions, message: msg, statusCode: 200 };
  }

  /**
   * Forwards a message to one or more target conversations (Step 10)
   * Validates access to source and all destinations, checks blocking & admin rules,
   * preserves attachments, and marks messages with forwarded metadata.
   */
  public forwardMessage(
    sourceConversationId: string,
    messageId: string,
    targetConversationIds: string[],
    userId: string
  ): { success: boolean; forwardedMessages?: Message[]; error?: string; statusCode?: number } {
    const sourceConv = this.conversations.get(sourceConversationId);
    if (!sourceConv) {
      return { success: false, error: 'Source conversation not found', statusCode: 404 };
    }

    if (!this.isConversationMember(sourceConversationId, userId)) {
      return { success: false, error: 'Forbidden: You are not a member of the source conversation', statusCode: 403 };
    }

    const sourceMsg = this.messages.get(messageId);
    if (!sourceMsg || sourceMsg.conversationId !== sourceConversationId) {
      return { success: false, error: 'Message not found in source conversation', statusCode: 404 };
    }

    if (this.expireMessageIfNeeded(sourceMsg)) return { success: false, error: 'Cannot forward an expired message', statusCode: 410 };

    if (sourceMsg.isDeleted) {
      return { success: false, error: 'Cannot forward a deleted message', statusCode: 400 };
    }

    if (!targetConversationIds || targetConversationIds.length === 0) {
      return { success: false, error: 'At least one target conversation must be specified', statusCode: 400 };
    }

    if (targetConversationIds.length > 10) {
      return { success: false, error: 'Cannot forward to more than 10 conversations at once', statusCode: 400 };
    }

    // Validate access & rules for all destination conversations
    for (const targetId of targetConversationIds) {
      const targetConv = this.conversations.get(targetId);
      if (!targetConv) {
        return { success: false, error: `Target conversation ${targetId} not found`, statusCode: 404 };
      }

      if (!this.isConversationMember(targetId, userId)) {
        return { success: false, error: `Forbidden: You are not a member of target conversation ${targetId}`, statusCode: 403 };
      }

      if (targetConv.type === ConversationType.DIRECT) {
        const members = this.conversationMembers.get(targetId) || [];
        const other = members.find((m) => m.userId !== userId);
        if (other && this.isBlockedBidirectional(userId, other.userId)) {
          return { success: false, error: 'Cannot forward message to a blocked contact', statusCode: 403 };
        }
      } else if (targetConv.type === ConversationType.GROUP) {
        if (targetConv.settings?.onlyAdminsCanPost) {
          const members = this.conversationMembers.get(targetId) || [];
          const callerMember = members.find((m) => m.userId === userId);
          const isAdmin = callerMember?.role === ConversationMemberRole.OWNER || callerMember?.role === ConversationMemberRole.ADMIN;
          if (!isAdmin) {
            return { success: false, error: `Posting is restricted to administrators in group '${targetConv.title || targetId}'`, statusCode: 403 };
          }
        }
      }
    }

    const senderProfile = this.profiles.get(userId);
    const now = new Date().toISOString();
    const forwardedMessages: Message[] = [];

    for (const targetId of targetConversationIds) {
      const targetConv = this.conversations.get(targetId)!;
      const newMsgId = CryptoService.generateUUID();

      const forwardedMsg: Message = {
        id: newMsgId,
        conversationId: targetId,
        senderId: userId,
        sender: senderProfile,
        content: sourceMsg.content,
        type: sourceMsg.type,
        status: MessageStatus.SENT,
        isForwarded: true,
        forwardedFromMessageId: sourceMsg.id,
        attachments: sourceMsg.attachments ? [...sourceMsg.attachments] : undefined,
        reactions: [],
        isEdited: false,
        isDeleted: false,
        deletedFor: [],
        createdAt: now,
        updatedAt: now,
      };

      this.messages.set(newMsgId, forwardedMsg);
      const msgList = this.conversationMessages.get(targetId) || [];
      msgList.push(newMsgId);
      this.conversationMessages.set(targetId, msgList);

      targetConv.lastMessage = forwardedMsg;
      targetConv.updatedAt = now;

      forwardedMessages.push(forwardedMsg);
    }

    return { success: true, forwardedMessages, statusCode: 201 };
  }

  /**
   * Retrieves message delivery and read details for participants (Step 10)
   */
  public getMessageDetails(
    conversationId: string,
    messageId: string,
    userId: string
  ): { success: boolean; data?: MessageDetailsResponse; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    if (!this.isConversationMember(conversationId, userId)) {
      return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    }

    const msg = this.messages.get(messageId);
    if (!msg || msg.conversationId !== conversationId) {
      return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    }

    this.expireMessageIfNeeded(msg);

    const members = this.conversationMembers.get(conversationId) || [];
    const otherMembers = members.filter((m) => m.userId !== msg.senderId && (!m.status || m.status === 'active'));

    const recipientStatuses: MessageRecipientStatus[] = otherMembers.map((m) => {
      const profile = this.profiles.get(m.userId);
      let status: 'sent' | 'delivered' | 'read' = 'sent';
      let readAt: string | undefined = undefined;
      let deliveredAt: string | undefined = undefined;

      if (m.lastReadAt && new Date(m.lastReadAt) >= new Date(msg.createdAt)) {
        status = 'read';
        readAt = m.lastReadAt;
        deliveredAt = msg.deliveredAt || msg.createdAt;
      } else if (msg.status === MessageStatus.DELIVERED || msg.status === MessageStatus.READ) {
        status = 'delivered';
        deliveredAt = msg.deliveredAt || msg.createdAt;
      } else {
        status = 'sent';
      }

      return {
        userId: m.userId,
        user: profile,
        status,
        deliveredAt,
        readAt,
      };
    });

    return {
      success: true,
      data: {
        message: msg,
        recipientStatuses,
      },
      statusCode: 200,
    };
  }

  /**
   * Retrieves raw message by ID (internal / testing helper)
   */
  public getMessage(messageId: string): Message | undefined {
    return this.messages.get(messageId);
  }

  /**
   * Saves or updates a raw message (internal / testing helper)
   */
  public saveMessage(message: Message): void {
    this.messages.set(message.id, message);
  }

  public pinMessage(
    conversationId: string,
    messageId: string,
    userId: string
  ): { success: boolean; pinned?: boolean; pinnedAt?: string; pinnedBy?: string; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) return { success: false, error: 'Conversation not found', statusCode: 404 };
    if (!this.isConversationMember(conversationId, userId)) return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    const member = (this.conversationMembers.get(conversationId) || []).find((entry) => entry.userId === userId);
    const canPin = conversation.type !== ConversationType.GROUP || member?.role === ConversationMemberRole.OWNER || member?.role === ConversationMemberRole.ADMIN;
    if (!canPin) return { success: false, error: 'Forbidden: Only group administrators can pin messages', statusCode: 403 };
    const message = this.messages.get(messageId);
    if (!message || message.conversationId !== conversationId) return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    if (this.expireMessageIfNeeded(message)) return { success: false, error: 'Cannot pin an expired message', statusCode: 410 };
    if (message.isDeleted) return { success: false, error: 'Cannot pin a deleted message', statusCode: 400 };
    const existing = this.pinnedMessages.get(messageId);
    if (existing) return { success: true, pinned: true, pinnedAt: existing.pinnedAt, pinnedBy: existing.pinnedBy, statusCode: 200 };
    const pinnedAt = new Date().toISOString();
    this.pinnedMessages.set(messageId, { conversationId, messageId, pinnedBy: userId, pinnedAt });
    return { success: true, pinned: true, pinnedAt, pinnedBy: userId, statusCode: 200 };
  }

  public unpinMessage(
    conversationId: string,
    messageId: string,
    userId: string
  ): { success: boolean; pinned?: boolean; pinnedAt?: string; pinnedBy?: string; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) return { success: false, error: 'Conversation not found', statusCode: 404 };
    if (!this.isConversationMember(conversationId, userId)) return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    const member = (this.conversationMembers.get(conversationId) || []).find((entry) => entry.userId === userId);
    const canPin = conversation.type !== ConversationType.GROUP || member?.role === ConversationMemberRole.OWNER || member?.role === ConversationMemberRole.ADMIN;
    if (!canPin) return { success: false, error: 'Forbidden: Only group administrators can unpin messages', statusCode: 403 };
    const message = this.messages.get(messageId);
    if (!message || message.conversationId !== conversationId) return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    this.expireMessageIfNeeded(message);
    if (message.isDeleted) return { success: false, error: 'Cannot unpin an expired or deleted message', statusCode: 410 };
    const existing = this.pinnedMessages.get(messageId);
    this.pinnedMessages.delete(messageId);
    return { success: true, pinned: false, pinnedAt: existing?.pinnedAt, pinnedBy: existing?.pinnedBy, statusCode: 200 };
  }

  public saveMessageForUser(
    conversationId: string,
    messageId: string,
    userId: string
  ): { success: boolean; saved?: SavedMessage; error?: string; statusCode?: number } {
    if (!this.isConversationMember(conversationId, userId)) return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    const message = this.messages.get(messageId);
    if (!message || message.conversationId !== conversationId) return { success: false, error: 'Message not found in this conversation', statusCode: 404 };
    if (this.expireMessageIfNeeded(message)) return { success: false, error: 'Cannot save an expired message', statusCode: 410 };
    if (message.isDeleted) return { success: false, error: 'Cannot save a deleted message', statusCode: 400 };
    let accountSaved = this.savedMessages.get(userId);
    if (!accountSaved) {
      accountSaved = new Map();
      this.savedMessages.set(userId, accountSaved);
    }
    const existing = accountSaved.get(messageId);
    if (existing) return { success: true, saved: { ...existing, message: { ...message, isSaved: true } }, statusCode: 200 };
    const saved: SavedMessage = { id: CryptoService.generateUUID(), accountId: userId, messageId, conversationId, createdAt: new Date().toISOString(), message: { ...message, isSaved: true } };
    accountSaved.set(messageId, saved);
    return { success: true, saved, statusCode: 201 };
  }

  public unsaveMessage(
    messageId: string,
    userId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    this.savedMessages.get(userId)?.delete(messageId);
    return { success: true, statusCode: 200 };
  }

  public getSavedMessages(userId: string): { success: boolean; saved?: SavedMessage[]; error?: string; statusCode?: number } {
    const saved = [...(this.savedMessages.get(userId)?.values() || [])].flatMap((entry) => {
      const message = this.messages.get(entry.messageId);
      if (!message || !this.isConversationMember(message.conversationId, userId)) return [];
      this.expireMessageIfNeeded(message);
      const safeMessage = message.isDeleted
        ? { ...message, content: 'This message was deleted', attachments: undefined, poll: undefined, mentions: undefined, reactions: [], isSaved: true }
        : { ...message, reactions: this.messageReactions.get(message.id) || [], isSaved: true };
      return [{ ...entry, message: safeMessage }];
    });
    return { success: true, saved, statusCode: 200 };
  }

  /**
   * Returns conversation members (optionally filtered to active only)
   */
  public getConversationMembers(conversationId: string, onlyActive: boolean = true): ConversationMember[] {
    const members = this.conversationMembers.get(conversationId) || [];
    if (!onlyActive) return members;
    return members.filter((m) => !m.status || m.status === 'active');
  }

  /**
   * Acknowledges message delivery for recipient
   * Verifies membership, ensures recipient is NOT the sender, and transitions SENT -> DELIVERED
   */
  public acknowledgeDelivery(
    conversationId: string,
    recipientId: string,
    messageIds: string[]
  ): { success: boolean; updatedMessageIds: string[]; error?: string; statusCode?: number } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404, updatedMessageIds: [] };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const isMember = members.some((m) => m.userId === recipientId);
    if (!isMember) {
      return {
        success: false,
        error: 'Forbidden: You are not an authorized participant in this conversation',
        statusCode: 403,
        updatedMessageIds: [],
      };
    }

    const updatedMessageIds: string[] = [];
    const now = new Date().toISOString();

    for (const msgId of messageIds) {
      const msg = this.messages.get(msgId);
      // Validations: must exist, belong to this conversation, recipient cannot acknowledge own message
      if (!msg || msg.conversationId !== conversationId) continue;
      if (msg.senderId === recipientId) continue;

      // Only transition if currently SENT (do not downgrade READ)
      if (msg.status === MessageStatus.SENT) {
        msg.status = MessageStatus.DELIVERED;
        msg.deliveredAt = now;
        msg.updatedAt = now;
        this.messages.set(msgId, msg);
        updatedMessageIds.push(msgId);

        if (conversation.lastMessage && conversation.lastMessage.id === msgId) {
          conversation.lastMessage = msg;
          conversation.updatedAt = now;
        }
      }
    }

    return { success: true, updatedMessageIds, statusCode: 200 };
  }

  /**
   * Marks conversation messages as read up to specified message (or all)
   * Enforces participant authorization, transitions SENT/DELIVERED -> READ, updates unread counts
   */
  public markConversationAsRead(
    conversationId: string,
    callerId: string,
    upToMessageId?: string
  ): {
    success: boolean;
    readMessageIds: string[];
    unreadCount: number;
    lastReadMessageId?: string;
    error?: string;
    statusCode?: number;
  } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404, readMessageIds: [], unreadCount: 0 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId);
    if (!callerMember) {
      return {
        success: false,
        error: 'Forbidden: You are not an authorized participant in this conversation',
        statusCode: 403,
        readMessageIds: [],
        unreadCount: 0,
      };
    }

    const messageIds = this.conversationMessages.get(conversationId) || [];
    if (messageIds.length === 0) {
      return { success: true, readMessageIds: [], unreadCount: 0, lastReadMessageId: undefined, statusCode: 200 };
    }

    // Determine target read index
    let targetIndex = messageIds.length - 1;
    if (upToMessageId) {
      const idx = messageIds.indexOf(upToMessageId);
      if (idx !== -1) {
        targetIndex = idx;
      }
    }

    const targetMessageId = messageIds[targetIndex];
    const now = new Date().toISOString();
    const readMessageIds: string[] = [];

    // Mark messages up to targetIndex as read
    for (let i = 0; i <= targetIndex; i++) {
      const msg = this.messages.get(messageIds[i]);
      if (msg && msg.senderId !== callerId) {
        if (msg.status === MessageStatus.SENT || msg.status === MessageStatus.DELIVERED) {
          msg.status = MessageStatus.READ;
          msg.readAt = now;
          if (!msg.deliveredAt) {
            msg.deliveredAt = now;
          }
          msg.updatedAt = now;
          this.messages.set(msg.id, msg);
          readMessageIds.push(msg.id);

          if (conversation.lastMessage && conversation.lastMessage.id === msg.id) {
            conversation.lastMessage = msg;
            conversation.updatedAt = now;
          }
        }
      }
    }

    // Update member's read position
    callerMember.lastReadMessageId = targetMessageId;
    callerMember.lastReadAt = now;

    // Calculate remaining unread count after targetIndex
    let remainingUnread = 0;
    for (let i = targetIndex + 1; i < messageIds.length; i++) {
      const msg = this.messages.get(messageIds[i]);
      if (msg && msg.senderId !== callerId) {
        remainingUnread++;
      }
    }

    return {
      success: true,
      readMessageIds,
      unreadCount: remainingUnread,
      lastReadMessageId: targetMessageId,
      statusCode: 200,
    };
  }

  /**
   * Synchronizes conversation messages and status updates for reconnection recovery
   */
  public syncConversation(
    conversationId: string,
    callerId: string,
    since?: string
  ): {
    success: boolean;
    messages?: Message[];
    statusUpdates?: { messageId: string; status: 'delivered' | 'read'; updatedAt: string }[];
    unreadCount?: number;
    lastReadMessageId?: string;
    error?: string;
    statusCode?: number;
  } {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId);
    if (!callerMember) {
      return {
        success: false,
        error: 'Forbidden: You are not an authorized participant in this conversation',
        statusCode: 403,
      };
    }

    const messageIds = this.conversationMessages.get(conversationId) || [];
    const sinceTime = since ? new Date(since).getTime() : 0;

    const newOrUpdatedMessages: Message[] = [];
    const statusUpdates: { messageId: string; status: 'delivered' | 'read'; updatedAt: string }[] = [];

    for (const msgId of messageIds) {
      const msg = this.messages.get(msgId);
      if (!msg) continue;

      const createdTime = new Date(msg.createdAt).getTime();
      const updatedTime = new Date(msg.updatedAt).getTime();

      if (!since || createdTime > sinceTime || updatedTime > sinceTime) {
        newOrUpdatedMessages.push(msg);
        if (msg.status === MessageStatus.DELIVERED || msg.status === MessageStatus.READ) {
          statusUpdates.push({
            messageId: msg.id,
            status: msg.status as 'delivered' | 'read',
            updatedAt: msg.updatedAt,
          });
        }
      }
    }

    // Unread count calculation
    let unread = 0;
    let lastReadIndex = -1;
    if (callerMember.lastReadMessageId) {
      lastReadIndex = messageIds.indexOf(callerMember.lastReadMessageId);
    }
    for (let i = 0; i < messageIds.length; i++) {
      if (i <= lastReadIndex) continue;
      const msg = this.messages.get(messageIds[i]);
      if (msg && msg.senderId !== callerId) {
        unread++;
      }
    }

    return {
      success: true,
      messages: newOrUpdatedMessages,
      statusUpdates,
      unreadCount: unread,
      lastReadMessageId: callerMember.lastReadMessageId,
      statusCode: 200,
    };
  }

  /**
   * Returns privacy-filtered presence for a target user relative to the observer
   * Respects Step 04 Privacy Settings (onlineStatusVisibility: EVERYONE, CONTACTS, NOBODY)
   */
  public getUserPresenceFiltered(
    targetUserId: string,
    observerUserId: string,
    actualPresence?: { status: PresenceStatus | string; lastSeenAt?: string | null }
  ): { status: PresenceStatus; lastSeenAt?: string | null } {
    const presence = actualPresence || { status: PresenceStatus.OFFLINE, lastSeenAt: null };
    const targetProfile = this.profiles.get(targetUserId);
    if (!targetProfile) {
      return { status: PresenceStatus.OFFLINE, lastSeenAt: null };
    }

    if (!this.canViewPresence(targetUserId, observerUserId)) {
      return { status: PresenceStatus.OFFLINE, lastSeenAt: null };
    }

    // If querying own presence, always allowed
    if (targetUserId === observerUserId) {
      return {
        status: (presence.status as PresenceStatus) || PresenceStatus.OFFLINE,
        lastSeenAt: presence.lastSeenAt || null,
      };
    }

    const visibility = targetProfile.privacy?.onlineStatusVisibility || PrivacyVisibility.EVERYONE;

    if (visibility === PrivacyVisibility.NOBODY) {
      return { status: PresenceStatus.OFFLINE, lastSeenAt: null };
    }

    if (visibility === PrivacyVisibility.CONTACTS) {
      const isContact = this.isAcceptedContact(targetUserId, observerUserId);
      if (!isContact) {
        return { status: PresenceStatus.OFFLINE, lastSeenAt: null };
      }
    }

    return {
      status: (presence.status as PresenceStatus) || PresenceStatus.OFFLINE,
      lastSeenAt: targetProfile.privacy?.lastSeenVisibility === PrivacyVisibility.NOBODY ||
        (targetProfile.privacy?.lastSeenVisibility === PrivacyVisibility.CONTACTS && !this.isAcceptedContact(targetUserId, observerUserId))
        ? null
        : presence.lastSeenAt || null,
    };
  }

  public canViewPresence(targetUserId: string, observerUserId: string): boolean {
    if (targetUserId === observerUserId) return true;
    if (!this.profiles.has(targetUserId) || !this.profiles.has(observerUserId)) return false;
    if (this.isBlockedBidirectional(targetUserId, observerUserId)) return false;
    const privacy = this.profiles.get(targetUserId)!.privacy;
    if (privacy.onlineStatusVisibility === PrivacyVisibility.NOBODY) return false;
    if (privacy.onlineStatusVisibility === PrivacyVisibility.CONTACTS && !this.isAcceptedContact(targetUserId, observerUserId)) return false;
    return true;
  }

  public isAcceptedContact(userAId: string, userBId: string): boolean {
    const pairKey = this.getPairKey(userAId, userBId);
    const relId = this.pairToRelationshipId.get(pairKey);
    if (!relId) return false;
    const rel = this.relationships.get(relId);
    return !!rel && rel.status === RelationshipStatus.ACCEPTED;
  }

  // ============================================================================
  // Step 08: Media Messaging & Attachments Pipeline
  // ============================================================================

  private buildAttachmentDeliveryDescriptor(attachment: Attachment): Attachment['deliveryDescriptor'] {
    const downloadUrl = attachment.deliveryUrl || attachment.secureUrl;
    const expiresAt = Date.now() + 60 * 60 * 1000;
    const streamUrl = `/api/v1/media/stream?key=${encodeURIComponent(attachment.storageKey)}&expires=${expiresAt}&signature=${CryptoService.sha256(`${attachment.storageKey}:${expiresAt}:${process.env.JWT_SECRET || 'arewalink_secret'}`)}`;
    const variants: NonNullable<Attachment['deliveryDescriptor']>['variants'] = [
      {
        role: 'original',
        storageKey: attachment.storageKey,
        url: downloadUrl,
        mimeType: attachment.mimeType,
        width: attachment.width ?? null,
        height: attachment.height ?? null,
        sizeBytes: attachment.fileSizeBytes || null,
      },
    ];

    if (attachment.thumbnailStorageKey || attachment.thumbnailUrl) {
      variants.push({
        role: 'thumbnail',
        storageKey: attachment.thumbnailStorageKey || attachment.storageKey,
        url: attachment.thumbnailUrl || downloadUrl,
        mimeType: attachment.mimeType,
        width: attachment.width ?? null,
        height: attachment.height ?? null,
        sizeBytes: null,
      });
    }

    if (
      attachment.processedAt !== undefined && attachment.processedAt !== null ||
      typeof attachment.optimizedFileSizeBytes === 'number' ||
      typeof attachment.compressionRatio === 'number'
    ) {
      variants.push({
        role: 'optimized',
        storageKey: attachment.storageKey,
        url: downloadUrl,
        mimeType: attachment.mimeType,
        width: attachment.width ?? null,
        height: attachment.height ?? null,
        sizeBytes: attachment.optimizedFileSizeBytes ?? attachment.fileSizeBytes ?? null,
        compressionRatio: attachment.compressionRatio ?? null,
      });
    }

    return {
      provider: attachment.storageDriver,
      downloadUrl,
      streamUrl,
      variants,
      requiresSignedUrl: true,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Initializes a media upload request with server-side validation and storage scoping
   */
  public initAttachment(
    ownerId: string,
    dto: InitUploadDTO
  ): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number } {
    // 1. Verify owner account is active
    const ownerAccount = this.accounts.get(ownerId);
    if (!ownerAccount || ownerAccount.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Caller account is inactive or not found', statusCode: 401 };
    }

    // 2. If conversationId provided, verify membership & blocking shield
    if (dto.conversationId) {
      const conv = this.conversations.get(dto.conversationId);
      if (!conv) {
        return { success: false, error: 'Target conversation not found', statusCode: 404 };
      }
      const members = this.conversationMembers.get(dto.conversationId) || [];
      const isMember = members.some((m) => m.userId === ownerId);
      if (!isMember) {
        return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
      }
      if (conv.type === ConversationType.DIRECT) {
        const otherMember = members.find((m) => m.userId !== ownerId);
        if (otherMember && this.isBlockedBidirectional(ownerId, otherMember.userId)) {
          return { success: false, error: 'Forbidden: Conversation is blocked', statusCode: 403 };
        }
      }
    }

    // 3. Validate metadata, MIME type and size limits
    const storageService = StorageService.getInstance();
    const validation = storageService.validateUploadMetadata(
      dto.originalFileName,
      dto.mimeType,
      dto.fileSizeBytes,
      dto.mediaCategory
    );

    if (!validation.isValid) {
      return { success: false, error: validation.error || 'Invalid upload metadata', statusCode: 400 };
    }

    const attachmentId = CryptoService.generateUUID();
    const sanitizedFileName = validation.sanitizedFileName!;
    const lastDot = sanitizedFileName.lastIndexOf('.');
    const fileExtension = lastDot !== -1 ? sanitizedFileName.substring(lastDot + 1).toLowerCase() : 'bin';

    const storageKey = storageService.generateScopedStorageKey(
      ownerId,
      attachmentId,
      sanitizedFileName,
      dto.conversationId,
      dto.mediaCategory
    );

    const now = new Date().toISOString();
    const secureUrl = `/api/v1/media/${attachmentId}/download`;

    const attachment: Attachment = {
      id: attachmentId,
      ownerId,
      conversationId: dto.conversationId || null,
      originalFileName: dto.originalFileName,
      sanitizedFileName,
      mimeType: validation.detectedMimeType || dto.mimeType,
      mediaCategory: dto.mediaCategory,
      fileExtension,
      fileSizeBytes: dto.fileSizeBytes,
      storageKey,
      storageDriver: storageService.getProvider().driver,
      uploadStatus: AttachmentStatus.INITIALIZING,
      processingStatus: 'pending',
      checksumSha256: dto.checksumSha256 || null,
      secureUrl,
      deliveryUrl: secureUrl,
      cdnUrl: secureUrl,
      deliveryDescriptor: null,
      createdAt: now,
      updatedAt: now,
    };

    attachment.deliveryDescriptor = this.buildAttachmentDeliveryDescriptor(attachment);
    this.attachments.set(attachmentId, attachment);

    return {
      success: true,
      attachment,
      statusCode: 201,
    };
  }

  /**
   * Directly uploads binary payload for an initialized attachment with magic bytes inspection
   */
  public async uploadAttachmentData(
    attachmentId: string,
    callerId: string,
    data: Buffer | Uint8Array,
    detectedMimeType?: string
  ): Promise<{ success: boolean; attachment?: Attachment; error?: string; statusCode?: number }> {
    const attachment = this.attachments.get(attachmentId);
    if (!attachment || attachment.deletedAt) {
      return { success: false, error: 'Attachment not found', statusCode: 404 };
    }

    if (attachment.ownerId !== callerId) {
      return { success: false, error: 'Forbidden: You do not own this attachment', statusCode: 403 };
    }

    if (
      attachment.uploadStatus !== AttachmentStatus.INITIALIZING &&
      attachment.uploadStatus !== AttachmentStatus.UPLOADING
    ) {
      return { success: false, error: `Attachment cannot be uploaded in status ${attachment.uploadStatus}`, statusCode: 400 };
    }

    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);

    // Validate magic bytes against MIME type
    const storageService = StorageService.getInstance();
    const mimeToVerify = detectedMimeType || attachment.mimeType;
    if (!storageService.verifyMagicBytes(buffer, mimeToVerify)) {
      attachment.uploadStatus = AttachmentStatus.FAILED;
      return { success: false, error: 'File content does not match declared MIME signature (magic bytes mismatch)', statusCode: 400 };
    }

    // Persist to storage provider
    try {
      await storageService.putObject(attachment.storageKey, buffer, attachment.mimeType);
      const now = new Date().toISOString();
      attachment.fileSizeBytes = buffer.length;
      attachment.checksumSha256 = CryptoService.sha256(buffer.toString('binary'));
      attachment.uploadStatus = AttachmentStatus.READY;
      attachment.updatedAt = now;

      return {
        success: true,
        attachment,
        statusCode: 200,
      };
    } catch (err: any) {
      attachment.uploadStatus = AttachmentStatus.FAILED;
      return {
        success: false,
        error: `Storage write failure: ${err?.message || 'unknown error'}`,
        statusCode: 500,
      };
    }
  }

  /**
   * Completes upload with final dimension / duration metadata
   */
  public completeAttachmentUpload(
    attachmentId: string,
    callerId: string,
    dto: CompleteUploadDTO
  ): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number } {
    const attachment = this.attachments.get(attachmentId);
    if (!attachment || attachment.deletedAt) {
      return { success: false, error: 'Attachment not found', statusCode: 404 };
    }

    if (attachment.ownerId !== callerId) {
      return { success: false, error: 'Forbidden: You do not own this attachment', statusCode: 403 };
    }

    const now = new Date().toISOString();
    if (dto.width !== undefined) attachment.width = dto.width;
    if (dto.height !== undefined) attachment.height = dto.height;
    if (dto.durationSeconds !== undefined) attachment.durationSeconds = dto.durationSeconds;
    if (dto.checksumSha256) attachment.checksumSha256 = dto.checksumSha256;
    if (dto.thumbnailUrl !== undefined) attachment.thumbnailUrl = dto.thumbnailUrl;
    if (dto.thumbnailStorageKey !== undefined) attachment.thumbnailStorageKey = dto.thumbnailStorageKey;
    if (dto.processingStatus !== undefined) attachment.processingStatus = dto.processingStatus;
    if (dto.optimizedFileSizeBytes !== undefined) attachment.optimizedFileSizeBytes = dto.optimizedFileSizeBytes;
    if (dto.compressionRatio !== undefined) attachment.compressionRatio = dto.compressionRatio;
    if (dto.processingNotes !== undefined) attachment.processingNotes = dto.processingNotes;
    if (dto.deliveryUrl !== undefined) {
      attachment.deliveryUrl = dto.deliveryUrl;
      attachment.cdnUrl = dto.deliveryUrl;
    }

    attachment.uploadStatus = AttachmentStatus.READY;
    attachment.processedAt = now;
    attachment.deliveryDescriptor = this.buildAttachmentDeliveryDescriptor(attachment);
    attachment.updatedAt = now;

    return {
      success: true,
      attachment,
      statusCode: 200,
    };
  }

  /**
   * Authorizes and retrieves attachment metadata (Anti-IDOR Protection)
   */
  public getAttachment(
    attachmentId: string,
    callerId: string
  ): { success: boolean; attachment?: Attachment; error?: string; statusCode?: number } {
    const attachment = this.attachments.get(attachmentId);
    if (!attachment || attachment.deletedAt) {
      return { success: false, error: 'Attachment not found', statusCode: 404 };
    }

    // Anti-IDOR Authorization Check:
    // 1. Owner always has access
    if (attachment.ownerId === callerId) {
      return { success: true, attachment, statusCode: 200 };
    }

    // 2. If attached to a conversation, caller MUST be a verified member of that conversation
    if (attachment.conversationId) {
      const members = this.conversationMembers.get(attachment.conversationId) || [];
      const isMember = members.some((m) => m.userId === callerId);
      if (!isMember) {
        return { success: false, error: 'Forbidden: You are not authorized to view this attachment', statusCode: 403 };
      }

      // Check if conversation is blocked
      const conv = this.conversations.get(attachment.conversationId);
      if (conv && conv.type === ConversationType.DIRECT) {
        const otherMember = members.find((m) => m.userId === callerId);
        if (otherMember && this.isBlockedBidirectional(callerId, attachment.ownerId)) {
          return { success: false, error: 'Forbidden: Cannot access media from a blocked relationship', statusCode: 403 };
        }
      }

      return { success: true, attachment, statusCode: 200 };
    }

    // 3. Otherwise access forbidden
    return { success: false, error: 'Forbidden: Access denied to private attachment', statusCode: 403 };
  }

  /**
   * Authorizes and retrieves raw binary payload from storage
   */
  public async getAttachmentData(
    attachmentId: string,
    callerId: string
  ): Promise<{ success: boolean; data?: Buffer; mimeType?: string; fileName?: string; error?: string; statusCode?: number }> {
    const authResult = this.getAttachment(attachmentId, callerId);
    if (!authResult.success || !authResult.attachment) {
      return authResult;
    }

    const attachment = authResult.attachment;
    const storageService = StorageService.getInstance();
    const stored = await storageService.getObject(attachment.storageKey);

    if (!stored) {
      return { success: false, error: 'Media object not found in storage', statusCode: 404 };
    }

    return {
      success: true,
      data: stored.data,
      mimeType: stored.mimeType,
      fileName: attachment.sanitizedFileName,
      statusCode: 200,
    };
  }

  /**
   * Deletes an attachment (owner or admin only)
   */
  public async deleteAttachment(
    attachmentId: string,
    callerId: string
  ): Promise<{ success: boolean; error?: string; statusCode?: number }> {
    const attachment = this.attachments.get(attachmentId);
    if (!attachment || attachment.deletedAt) {
      return { success: false, error: 'Attachment not found', statusCode: 404 };
    }

    if (attachment.ownerId !== callerId) {
      return { success: false, error: 'Forbidden: You do not have permission to delete this attachment', statusCode: 403 };
    }

    const now = new Date().toISOString();
    attachment.deletedAt = now;
    attachment.uploadStatus = AttachmentStatus.CANCELLED;
    attachment.updatedAt = now;

    // Remove from storage
    const storageService = StorageService.getInstance();
    await storageService.deleteObject(attachment.storageKey);

    return { success: true, statusCode: 200 };
  }

  /**
   * Retrieves conversation media gallery items
   */
  public getConversationAttachments(
    conversationId: string,
    callerId: string,
    category?: MediaCategory
  ): { success: boolean; attachments?: Attachment[]; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const isMember = members.some((m) => m.userId === callerId);
    if (!isMember) {
      return { success: false, error: 'Forbidden: You are not a member of this conversation', statusCode: 403 };
    }

    const results: Attachment[] = [];
    for (const att of this.attachments.values()) {
      if (
        att.conversationId === conversationId &&
        !att.deletedAt &&
        att.uploadStatus === AttachmentStatus.READY
      ) {
        if (!category || att.mediaCategory === category) {
          results.push(att);
        }
      }
    }

    // Sort newest first
    results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      success: true,
      attachments: results,
      statusCode: 200,
    };
  }

  // ============================================================================
  // STEP 09: GROUP CONVERSATIONS, MEMBER MANAGEMENT & ADMIN ROLES
  // ============================================================================

  /**
   * Creates a new group conversation with creator as OWNER and initial members
   */
  public createGroupConversation(
    creatorId: string,
    dto: CreateGroupConversationDTO
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    // 1. Validate creator
    const creatorAccount = this.accounts.get(creatorId);
    if (!creatorAccount || creatorAccount.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Creator account is inactive or unauthorized', statusCode: 401 };
    }

    // 2. Validate title
    const cleanTitle = (dto.title || '').trim();
    if (!cleanTitle || cleanTitle.length > 100) {
      return { success: false, error: 'Group title is required and must be between 1 and 100 characters', statusCode: 400 };
    }

    // 3. Validate description
    const cleanDescription = dto.description ? dto.description.trim() : undefined;
    if (cleanDescription && cleanDescription.length > 500) {
      return { success: false, error: 'Group description cannot exceed 500 characters', statusCode: 400 };
    }

    // 4. Validate initial members
    const memberIds: string[] = Array.isArray(dto.memberUserIds)
      ? dto.memberUserIds
      : Array.isArray((dto as any).participantIds)
        ? (dto as any).participantIds
        : [];
    const uniqueMemberIds: string[] = Array.from(new Set<string>(memberIds)).filter((id) => id !== creatorId);

    if (uniqueMemberIds.length > 500) {
      return { success: false, error: 'Group cannot exceed 500 initial members', statusCode: 400 };
    }

    for (const mId of uniqueMemberIds) {
      const targetAcc = this.accounts.get(mId);
      if (!targetAcc || targetAcc.status !== AccountStatus.ACTIVE) {
        return { success: false, error: `User ${mId} does not exist or is inactive`, statusCode: 404 };
      }
      if (this.isBlockedBidirectional(creatorId, mId)) {
        return { success: false, error: `Cannot add user ${mId} due to blocking or privacy restrictions`, statusCode: 403 };
      }
    }

    // 5. Build conversation and member entities
    const now = new Date().toISOString();
    const conversationId = CryptoService.generateUUID();

    const creatorMember: ConversationMember = {
      id: CryptoService.generateUUID(),
      conversationId,
      userId: creatorId,
      user: this.profiles.get(creatorId),
      role: ConversationMemberRole.OWNER,
      joinedAt: now,
      status: 'active',
      isMuted: false,
    };

    const initialMembers: ConversationMember[] = [creatorMember];

    for (const mId of uniqueMemberIds) {
      initialMembers.push({
        id: CryptoService.generateUUID(),
        conversationId,
        userId: mId,
        user: this.profiles.get(mId),
        role: ConversationMemberRole.MEMBER,
        joinedAt: now,
        invitedBy: creatorId,
        status: 'active',
        isMuted: false,
      });
    }

    const settings: GroupSettings = {
      onlyAdminsCanPost: dto.settings?.onlyAdminsCanPost ?? false,
      onlyAdminsCanInvite: dto.settings?.onlyAdminsCanInvite ?? false,
      onlyAdminsCanEditInfo: dto.settings?.onlyAdminsCanEditInfo ?? false,
    };

    const newConversation: Conversation = {
      id: conversationId,
      type: ConversationType.GROUP,
      title: cleanTitle,
      description: cleanDescription,
      avatarUrl: dto.avatarUrl ? dto.avatarUrl.trim() : undefined,
      createdBy: creatorId,
      ownerId: creatorId,
      status: 'active',
      settings,
      members: initialMembers,
      memberCount: initialMembers.length,
      unreadCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.conversations.set(conversationId, newConversation);
    this.conversationMembers.set(conversationId, initialMembers);
    this.conversationMessages.set(conversationId, []);

    return {
      success: true,
      conversation: newConversation,
      statusCode: 201,
    };
  }

  /**
   * Adds new members to an existing group conversation
   */
  public addGroupMembers(
    conversationId: string,
    callerId: string,
    memberUserIds: string[]
  ): { success: boolean; addedMembers?: ConversationMember[]; conversation?: Conversation; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Cannot modify disbanded group', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember) {
      return { success: false, error: 'Forbidden: You are not an active member of this group', statusCode: 403 };
    }

    // Role permission check
    const isOwnerOrAdmin = callerMember.role === ConversationMemberRole.OWNER || callerMember.role === ConversationMemberRole.ADMIN;
    if (!isOwnerOrAdmin && conv.settings?.onlyAdminsCanInvite) {
      return { success: false, error: 'Forbidden: Only administrators can invite new members to this group', statusCode: 403 };
    }

    if (!Array.isArray(memberUserIds) || memberUserIds.length === 0) {
      return { success: false, error: 'memberUserIds must be a non-empty array of user UUIDs', statusCode: 400 };
    }

    const uniqueIds = Array.from(new Set(memberUserIds));
    const addedMembers: ConversationMember[] = [];
    const now = new Date().toISOString();

    for (const targetId of uniqueIds) {
      const targetAcc = this.accounts.get(targetId);
      if (!targetAcc || targetAcc.status !== AccountStatus.ACTIVE) {
        return { success: false, error: `User ${targetId} does not exist or is inactive`, statusCode: 404 };
      }

      if (this.isBlockedBidirectional(callerId, targetId)) {
        return { success: false, error: `Cannot add user ${targetId} due to blocking restrictions`, statusCode: 403 };
      }

      // Check existing membership
      const existing = members.find((m) => m.userId === targetId);
      if (existing && (!existing.status || existing.status === 'active')) {
        return { success: false, error: `User ${targetId} is already an active member of this group`, statusCode: 400 };
      }

      if (existing) {
        // Re-activate member
        existing.status = 'active';
        existing.role = ConversationMemberRole.MEMBER;
        existing.joinedAt = now;
        existing.leftAt = undefined;
        existing.invitedBy = callerId;
        existing.user = this.profiles.get(targetId);
        addedMembers.push(existing);
      } else {
        const newMember: ConversationMember = {
          id: CryptoService.generateUUID(),
          conversationId,
          userId: targetId,
          user: this.profiles.get(targetId),
          role: ConversationMemberRole.MEMBER,
          joinedAt: now,
          status: 'active',
          invitedBy: callerId,
          isMuted: false,
        };
        members.push(newMember);
        addedMembers.push(newMember);
      }
    }

    conv.updatedAt = now;
    const activeMembers = members.filter((m) => !m.status || m.status === 'active');
    conv.members = activeMembers;
    conv.memberCount = activeMembers.length;

    return {
      success: true,
      addedMembers,
      conversation: conv,
      statusCode: 200,
    };
  }

  /**
   * Removes a member from a group (Owner can remove anyone; Admin can remove ordinary members)
   */
  public removeGroupMember(
    conversationId: string,
    callerId: string,
    targetUserId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Cannot modify disbanded group', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember) {
      return { success: false, error: 'Forbidden: You are not an active member of this group', statusCode: 403 };
    }

    if (callerId === targetUserId) {
      return { success: false, error: 'Use leave group endpoint to remove yourself from a group', statusCode: 400 };
    }

    const targetMember = members.find((m) => m.userId === targetUserId && (!m.status || m.status === 'active'));
    if (!targetMember) {
      return { success: false, error: 'Target user is not an active member of this group', statusCode: 404 };
    }

    // Authorization checks
    if (callerMember.role === ConversationMemberRole.MEMBER) {
      return { success: false, error: 'Forbidden: Only group owners and administrators can remove members', statusCode: 403 };
    }

    if (callerMember.role === ConversationMemberRole.ADMIN) {
      if (targetMember.role === ConversationMemberRole.OWNER) {
        return { success: false, error: 'Forbidden: Administrators cannot remove the group owner', statusCode: 403 };
      }
      if (targetMember.role === ConversationMemberRole.ADMIN) {
        return { success: false, error: 'Forbidden: Administrators cannot remove other administrators', statusCode: 403 };
      }
    }

    const now = new Date().toISOString();
    targetMember.status = 'removed';
    targetMember.leftAt = now;

    conv.updatedAt = now;
    const activeMembers = members.filter((m) => !m.status || m.status === 'active');
    conv.members = activeMembers;
    conv.memberCount = activeMembers.length;

    return { success: true, statusCode: 200 };
  }

  /**
   * Leave a group. If caller is OWNER, they must designate a new owner if other members remain.
   */
  public leaveGroup(
    conversationId: string,
    callerId: string,
    dto?: LeaveGroupDTO
  ): { success: boolean; disbanded?: boolean; newOwnerId?: string; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Group is already disbanded', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember) {
      return { success: false, error: 'Forbidden: You are not an active member of this group', statusCode: 403 };
    }

    const now = new Date().toISOString();
    const otherActiveMembers = members.filter((m) => m.userId !== callerId && (!m.status || m.status === 'active'));

    let disbanded = false;
    let newOwnerId: string | undefined = undefined;

    if (callerMember.role === ConversationMemberRole.OWNER) {
      if (otherActiveMembers.length === 0) {
        // Last member leaving disbands the group
        conv.status = 'disbanded';
        disbanded = true;
      } else {
        if (!dto || !dto.newOwnerUserId) {
          return {
            success: false,
            error: 'Group owner must transfer ownership or provide newOwnerUserId before leaving',
            statusCode: 400,
          };
        }

        const candidate = otherActiveMembers.find((m) => m.userId === dto.newOwnerUserId);
        if (!candidate) {
          return { success: false, error: 'Designated new owner is not an active member of this group', statusCode: 400 };
        }

        candidate.role = ConversationMemberRole.OWNER;
        conv.ownerId = candidate.userId;
        newOwnerId = candidate.userId;
      }
    }

    callerMember.status = 'left';
    callerMember.leftAt = now;
    conv.updatedAt = now;

    const remainingActive = members.filter((m) => !m.status || m.status === 'active');
    conv.members = remainingActive;
    conv.memberCount = remainingActive.length;

    return {
      success: true,
      disbanded,
      newOwnerId,
      statusCode: 200,
    };
  }

  /**
   * Promotes or demotes a group member's role (Owner only)
   */
  public updateMemberRole(
    conversationId: string,
    callerId: string,
    targetUserId: string,
    role: ConversationMemberRole
  ): { success: boolean; member?: ConversationMember; conversation?: Conversation; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Cannot modify disbanded group', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember) {
      return { success: false, error: 'Forbidden: You are not an active member of this group', statusCode: 403 };
    }

    if (callerMember.role !== ConversationMemberRole.OWNER) {
      return { success: false, error: 'Forbidden: Only the group owner can modify member roles', statusCode: 403 };
    }

    if (callerId === targetUserId) {
      return { success: false, error: 'Cannot modify own role; use ownership transfer instead', statusCode: 400 };
    }

    const targetMember = members.find((m) => m.userId === targetUserId && (!m.status || m.status === 'active'));
    if (!targetMember) {
      return { success: false, error: 'Target member not found in this group', statusCode: 404 };
    }

    if (role !== ConversationMemberRole.ADMIN && role !== ConversationMemberRole.MEMBER) {
      return { success: false, error: 'Invalid target role. Must be admin or member', statusCode: 400 };
    }

    const now = new Date().toISOString();
    targetMember.role = role;
    conv.updatedAt = now;

    const activeMembers = members
      .filter((m) => !m.status || m.status === 'active')
      .map((m) => ({
        ...m,
        user: this.profiles.get(m.userId),
      }));

    return {
      success: true,
      member: targetMember,
      conversation: {
        ...conv,
        members: activeMembers,
        memberCount: activeMembers.length,
      },
      statusCode: 200,
    };
  }

  /**
   * Transfers group ownership from current owner to another active member (Owner only)
   */
  public transferGroupOwnership(
    conversationId: string,
    callerId: string,
    newOwnerUserId: string
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Cannot transfer ownership of a disbanded group', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember || callerMember.role !== ConversationMemberRole.OWNER) {
      return { success: false, error: 'Forbidden: Only the current group owner can transfer ownership', statusCode: 403 };
    }

    if (callerId === newOwnerUserId) {
      return { success: false, error: 'You are already the owner of this group', statusCode: 400 };
    }

    const targetMember = members.find((m) => m.userId === newOwnerUserId && (!m.status || m.status === 'active'));
    if (!targetMember) {
      return { success: false, error: 'Target user is not an active member of this group', statusCode: 404 };
    }

    const now = new Date().toISOString();
    callerMember.role = ConversationMemberRole.ADMIN;
    targetMember.role = ConversationMemberRole.OWNER;
    conv.ownerId = newOwnerUserId;
    conv.updatedAt = now;

    return {
      success: true,
      conversation: conv,
      statusCode: 200,
    };
  }

  /**
   * Updates group information and/or settings
   */
  public updateGroup(
    conversationId: string,
    callerId: string,
    dto: UpdateGroupConversationDTO
  ): { success: boolean; conversation?: Conversation; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Cannot update a disbanded group', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember) {
      return { success: false, error: 'Forbidden: You are not an active member of this group', statusCode: 403 };
    }

    const isOwnerOrAdmin = callerMember.role === ConversationMemberRole.OWNER || callerMember.role === ConversationMemberRole.ADMIN;

    // If updating settings, requires Owner or Admin
    if (dto.settings && !isOwnerOrAdmin) {
      return { success: false, error: 'Forbidden: Only administrators can update group settings', statusCode: 403 };
    }

    // If onlyAdminsCanEditInfo is true, editing title/desc/avatar requires Owner or Admin
    const isEditingInfo = dto.title !== undefined || dto.description !== undefined || dto.avatarUrl !== undefined;
    if (isEditingInfo && conv.settings?.onlyAdminsCanEditInfo && !isOwnerOrAdmin) {
      return { success: false, error: 'Forbidden: Only administrators can edit group information', statusCode: 403 };
    }

    if (dto.title !== undefined) {
      const cleanTitle = dto.title.trim();
      if (!cleanTitle || cleanTitle.length > 100) {
        return { success: false, error: 'Group title must be between 1 and 100 characters', statusCode: 400 };
      }
      conv.title = cleanTitle;
    }

    if (dto.description !== undefined) {
      const cleanDesc = dto.description.trim();
      if (cleanDesc.length > 500) {
        return { success: false, error: 'Group description cannot exceed 500 characters', statusCode: 400 };
      }
      conv.description = cleanDesc || undefined;
    }

    if (dto.avatarUrl !== undefined) {
      conv.avatarUrl = dto.avatarUrl.trim() || undefined;
    }

    if (dto.settings) {
      conv.settings = {
        onlyAdminsCanPost: dto.settings.onlyAdminsCanPost ?? conv.settings?.onlyAdminsCanPost ?? false,
        onlyAdminsCanInvite: dto.settings.onlyAdminsCanInvite ?? conv.settings?.onlyAdminsCanInvite ?? false,
        onlyAdminsCanEditInfo: dto.settings.onlyAdminsCanEditInfo ?? conv.settings?.onlyAdminsCanEditInfo ?? false,
      };
    }

    const now = new Date().toISOString();
    conv.updatedAt = now;

    return {
      success: true,
      conversation: conv,
      statusCode: 200,
    };
  }

  /**
   * Retrieves active members of a conversation with full user profiles
   */
  public getGroupMembers(
    conversationId: string,
    callerId: string
  ): { success: boolean; members?: ConversationMember[]; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv) {
      return { success: false, error: 'Conversation not found', statusCode: 404 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember) {
      return { success: false, error: 'Forbidden: You are not an active member of this conversation', statusCode: 403 };
    }

    const activeMembers = members.filter((m) => !m.status || m.status === 'active');
    const enriched = activeMembers.map((m) => ({
      ...m,
      user: this.profiles.get(m.userId),
    }));

    return {
      success: true,
      members: enriched,
      statusCode: 200,
    };
  }

  /**
   * Disbands a group conversation (Owner only)
   */
  public disbandGroup(
    conversationId: string,
    callerId: string
  ): { success: boolean; error?: string; statusCode?: number } {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.type !== ConversationType.GROUP) {
      return { success: false, error: 'Group conversation not found', statusCode: 404 };
    }
    if (conv.status === 'disbanded') {
      return { success: false, error: 'Group is already disbanded', statusCode: 400 };
    }

    const members = this.conversationMembers.get(conversationId) || [];
    const callerMember = members.find((m) => m.userId === callerId && (!m.status || m.status === 'active'));
    if (!callerMember || callerMember.role !== ConversationMemberRole.OWNER) {
      return { success: false, error: 'Forbidden: Only the group owner can disband the group', statusCode: 403 };
    }

    const now = new Date().toISOString();
    conv.status = 'disbanded';
    conv.updatedAt = now;

    for (const m of members) {
      if (!m.status || m.status === 'active') {
        m.status = 'left';
        m.leftAt = now;
      }
    }

    return { success: true, statusCode: 200 };
  }

  // ============================================================================
  // STEP 11: NOTIFICATIONS, ALERT CENTER & DEVICE TOKEN REPOSITORIES
  // ============================================================================

  /**
   * Seeds demo notifications for key accounts across multiple categories
   */
  private seedInitialNotifications(
    aminaId: string,
    adminId: string,
    modId: string,
    zainabId: string
  ): void {
    const now = Date.now();
    const minAgo = (mins: number) => new Date(now - mins * 60 * 1000).toISOString();
    const hourAgo = (hours: number) => new Date(now - hours * 3600 * 1000).toISOString();
    const dayAgo = (days: number) => new Date(now - days * 86400 * 1000).toISOString();

    // 1. Amina Notifications
    this.createNotificationDirect({
      id: 'notif_amina_001',
      recipientId: aminaId,
      actorId: adminId,
      type: NotificationType.MESSAGE,
      category: NotificationCategory.MESSAGE,
      priority: NotificationPriority.NORMAL,
      title: 'Abubakar Sadiq',
      body: 'Ina son sanar da kai cewa an kammala sabon tsarin!',
      metadata: {
        actorName: 'Abubakar Sadiq',
        actorHandle: 'abubakar_sadiq',
        deepLink: '/chats/conv_amina_abubakar_001',
      },
      targetEntityReference: { entityType: 'conversation', entityId: 'conv_amina_abubakar_001' },
      isRead: false,
      createdAt: minAgo(5),
    });

    this.createNotificationDirect({
      id: 'notif_amina_002',
      recipientId: aminaId,
      actorId: adminId,
      type: NotificationType.REACTION,
      category: NotificationCategory.MESSAGE,
      priority: NotificationPriority.LOW,
      title: 'Abubakar reacted to your message',
      body: 'Abubakar reacted with 👍: "Checking the quarterly roadmap..."',
      metadata: {
        actorName: 'Abubakar Sadiq',
        emoji: '👍',
        deepLink: '/chats/conv_amina_abubakar_001',
      },
      targetEntityReference: { entityType: 'conversation', entityId: 'conv_amina_abubakar_001' },
      isRead: false,
      createdAt: minAgo(25),
    });

    this.createNotificationDirect({
      id: 'notif_amina_003',
      recipientId: aminaId,
      actorId: modId,
      type: NotificationType.CONNECTION_REQUEST,
      category: NotificationCategory.CONNECTION,
      priority: NotificationPriority.HIGH,
      title: 'New Connection Request',
      body: 'Fatima Bello (@fatima_bello) wants to connect with you on ArewaLink.',
      metadata: {
        actorName: 'Fatima Bello',
        actorHandle: 'fatima_bello',
        deepLink: '/contacts',
      },
      targetEntityReference: { entityType: 'user', entityId: modId },
      isRead: false,
      createdAt: hourAgo(2),
    });

    this.createNotificationDirect({
      id: 'notif_amina_004',
      recipientId: aminaId,
      actorId: zainabId,
      type: NotificationType.GROUP_INVITE,
      category: NotificationCategory.GROUP,
      priority: NotificationPriority.NORMAL,
      title: 'Group Invitation: Arewa Tech Innovators',
      body: 'Zainab invited you to join the group "Arewa Tech Innovators".',
      metadata: {
        actorName: 'Zainab Al-Hassan',
        groupName: 'Arewa Tech Innovators',
        deepLink: '/groups',
      },
      targetEntityReference: { entityType: 'group', entityId: 'group_tech_innovators' },
      isRead: true,
      readAt: hourAgo(1),
      createdAt: hourAgo(4),
    });

    this.createNotificationDirect({
      id: 'notif_amina_005',
      recipientId: aminaId,
      type: NotificationType.SECURITY_NEW_LOGIN,
      category: NotificationCategory.SECURITY,
      priority: NotificationPriority.CRITICAL,
      title: 'Security Alert: New Sign-In Detected',
      body: 'A new session was authenticated for your account from Chrome on Linux (Kano, Nigeria).',
      metadata: {
        deviceInfo: 'Chrome / Linux',
        ipAddress: '102.89.44.12',
        location: 'Kano, NG',
        deepLink: '/settings/sessions',
      },
      targetEntityReference: { entityType: 'security', entityId: 'sec_event_001' },
      isRead: true,
      readAt: dayAgo(1),
      createdAt: dayAgo(1),
    });

    this.createNotificationDirect({
      id: 'notif_amina_006',
      recipientId: aminaId,
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      category: NotificationCategory.SYSTEM,
      priority: NotificationPriority.LOW,
      title: 'ArewaLink 2.0 Notification Foundation Live',
      body: 'Welcome to the Alert Center! Real-time alerts, quiet hours, and granular push preferences are now active.',
      metadata: {
        deepLink: '/settings/notifications',
      },
      targetEntityReference: { entityType: 'system', entityId: 'sys_announcement_001' },
      isRead: true,
      readAt: dayAgo(2),
      createdAt: dayAgo(2),
    });

    // 2. Register sample device tokens
    this.registerDeviceToken(aminaId, {
      platform: DevicePlatform.WEB,
      token: 'fcm_web_token_amina_alpha_demo_2026',
      deviceId: 'web_browser_session_01',
    });
    this.registerDeviceToken(aminaId, {
      platform: DevicePlatform.ANDROID,
      token: 'fcm_android_token_amina_mobile_2026',
      deviceId: 'pixel_8_pro_device_02',
    });
  }

  private createNotificationDirect(notification: Notification): void {
    this.notifications.set(notification.id, notification);
    if (!this.userNotifications.has(notification.recipientId)) {
      this.userNotifications.set(notification.recipientId, []);
    }
    const list = this.userNotifications.get(notification.recipientId)!;
    if (!list.includes(notification.id)) {
      list.unshift(notification.id);
    }
  }

  /**
   * Retrieves user's notification preferences, defaulting if not yet customized
   */
  public getNotificationPreferences(userId: string): NotificationPreferences {
    let prefs = this.notificationPreferences.get(userId);
    if (!prefs) {
      prefs = {
        userId,
        messages: true,
        groups: true,
        calls: true,
        mentions: true,
        connections: true,
        reactions: true,
        security: true, // Always true and non-modifiable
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
      };
      this.notificationPreferences.set(userId, prefs);
    }
    return { ...prefs };
  }

  /**
   * Updates user's notification preferences with strict validation
   */
  public updateNotificationPreferences(
    userId: string,
    updates: UpdateNotificationPreferencesDTO
  ): NotificationPreferences {
    const current = this.getNotificationPreferences(userId);
    const updated: NotificationPreferences = {
      ...current,
      ...(updates.messages !== undefined && { messages: Boolean(updates.messages) }),
      ...(updates.groups !== undefined && { groups: Boolean(updates.groups) }),
      ...(updates.calls !== undefined && { calls: Boolean(updates.calls) }),
      ...(updates.mentions !== undefined && { mentions: Boolean(updates.mentions) }),
      ...(updates.connections !== undefined && { connections: Boolean(updates.connections) }),
      ...(updates.reactions !== undefined && { reactions: Boolean(updates.reactions) }),
      security: true, // Security alerts remain immutable
      ...(updates.sound !== undefined && { sound: Boolean(updates.sound) }),
      ...(updates.vibration !== undefined && { vibration: Boolean(updates.vibration) }),
      ...(updates.messagePreviews !== undefined && { messagePreviews: Boolean(updates.messagePreviews) }),
      ...(updates.quietHoursEnabled !== undefined && { quietHoursEnabled: Boolean(updates.quietHoursEnabled) }),
      ...(updates.quietHoursStart && { quietHoursStart: updates.quietHoursStart }),
      ...(updates.quietHoursEnd && { quietHoursEnd: updates.quietHoursEnd }),
      ...(updates.quietHoursTimezone && { quietHoursTimezone: updates.quietHoursTimezone }),
      ...(updates.frequency && { frequency: updates.frequency }),
      ...(updates.deliveryChannels && {
        deliveryChannels: {
          ...(current.deliveryChannels ?? {
            in_app: true,
            push: true,
            email: false,
            sms: false,
          }),
          ...updates.deliveryChannels,
        },
      }),
      updatedAt: new Date().toISOString(),
    };
    this.notificationPreferences.set(userId, updated);
    return { ...updated };
  }

  /**
   * Evaluates whether quiet hours are currently in effect for a given user
   */
  public isQuietHoursActive(userId: string, targetDate?: Date): boolean {
    return this.isQuietHoursActiveForPreferences(this.getNotificationPreferences(userId), targetDate);
  }

  private isQuietHoursActiveForPreferences(prefs: NotificationPreferences, targetDate?: Date): boolean {
    if (!prefs.quietHoursEnabled) {
      return false;
    }

    const now = targetDate || new Date();
    const timeZone = prefs.quietHoursTimezone || 'UTC';

    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const currentHour = Number.parseInt(parts.find((part) => part.type === 'hour')?.value ?? '0', 10);
    const currentMinute = Number.parseInt(parts.find((part) => part.type === 'minute')?.value ?? '0', 10);

    const currentMinutes = currentHour * 60 + currentMinute;

    const [startH, startM] = prefs.quietHoursStart.split(':').map((n) => parseInt(n, 10) || 0);
    const [endH, endM] = prefs.quietHoursEnd.split(':').map((n) => parseInt(n, 10) || 0);

    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes < endMinutes) {
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    }

    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  }

  /**
   * Creates and stores a new notification with preference enforcement, privacy masking, and quiet-hours evaluation
   */
  public createNotification(params: {
    recipientId: string;
    actorId?: string;
    type: NotificationType;
    category: NotificationCategory;
    priority?: NotificationPriority;
    title: string;
    body: string;
    metadata?: Record<string, any>;
    targetEntityReference?: {
      entityType: 'conversation' | 'user' | 'group' | 'security' | 'system' | 'call' | 'status';
      entityId: string;
    };
    expiresAt?: string;
  }, preferenceOverride?: NotificationPreferences): {
    notification: Notification;
    suppressedPush: boolean;
    suppressedInApp: boolean;
    suppressedByPreferences: boolean;
  } {
    const prefs = preferenceOverride || this.getNotificationPreferences(params.recipientId);
    const isSecurity =
      params.type === NotificationType.SECURITY_NEW_LOGIN ||
      params.type === NotificationType.SECURITY_PASSWORD_CHANGED ||
      params.category === NotificationCategory.SECURITY;

    // Check relationship blocking: if actor is blocked by recipient, suppress completely
    if (params.actorId && this.isBlocked(params.recipientId, params.actorId)) {
      return {
        notification: {
          id: `suppressed_${Date.now()}`,
          recipientId: params.recipientId,
          type: params.type,
          category: params.category,
          priority: NotificationPriority.LOW,
          title: params.title,
          body: '',
          metadata: {},
          isRead: true,
          createdAt: new Date().toISOString(),
        },
        suppressedPush: true,
        suppressedInApp: true,
        suppressedByPreferences: true,
      };
    }

    // Determine priority
    let priority = params.priority;
    if (!priority) {
      if (isSecurity) priority = NotificationPriority.CRITICAL;
      else if (
        params.type === NotificationType.MENTION ||
        params.type === NotificationType.CALL_MISSED ||
        params.type === NotificationType.CONNECTION_REQUEST
      ) {
        priority = NotificationPriority.HIGH;
      } else if (params.type === NotificationType.REACTION) {
        priority = NotificationPriority.LOW;
      } else {
        priority = NotificationPriority.NORMAL;
      }
    }

    // Category and type preference enforcement
    let suppressedByPreferences = false;
    if (!isSecurity) {
      if (params.category === NotificationCategory.MESSAGE && !prefs.messages) {
        suppressedByPreferences = true;
      } else if (params.category === NotificationCategory.GROUP && !prefs.groups) {
        suppressedByPreferences = true;
      } else if (params.type === NotificationType.REACTION && !prefs.reactions) {
        suppressedByPreferences = true;
      } else if (params.type === NotificationType.MENTION && !prefs.mentions) {
        suppressedByPreferences = true;
      } else if (params.category === NotificationCategory.CALL && !prefs.calls) {
        suppressedByPreferences = true;
      } else if (params.category === NotificationCategory.CONNECTION && !prefs.connections) {
        suppressedByPreferences = true;
      }
    }

    // Quiet hours evaluation: non-critical notifications suppress push/sound alerts
    const inQuietHours = this.isQuietHoursActiveForPreferences(prefs);
    const channelPreferences = prefs.deliveryChannels;
    const suppressedPush = suppressedByPreferences
      || channelPreferences?.push === false
      || (inQuietHours && priority !== NotificationPriority.CRITICAL);
    const suppressedInApp = suppressedByPreferences || channelPreferences?.in_app === false;

    // In-app notifications retain the full message body for the authenticated user,
    // while push delivery sanitization handles preview masking based on recipient preferences.
    const body = params.body;

    const id = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    const notification: Notification = {
      id,
      recipientId: params.recipientId,
      actorId: params.actorId,
      type: params.type,
      category: params.category,
      priority,
      title: params.title,
      body,
      metadata: params.metadata || {},
      targetEntityReference: params.targetEntityReference,
      isRead: false,
      createdAt: now,
      expiresAt: params.expiresAt,
    };

    // Persist notification record
    this.notifications.set(id, notification);
    if (!this.userNotifications.has(params.recipientId)) {
      this.userNotifications.set(params.recipientId, []);
    }
    this.userNotifications.get(params.recipientId)!.unshift(id);

    return {
      notification: { ...notification },
      suppressedPush,
      suppressedInApp,
      suppressedByPreferences,
    };
  }

  /**
   * Retrieves notifications with category filtering and cursor-based pagination
   */
  public getNotifications(
    userId: string,
    query?: GetNotificationsQueryDTO
  ): PaginatedNotificationsResult {
    const notifIds = this.userNotifications.get(userId) || [];
    let items: Notification[] = [];

    for (const id of notifIds) {
      const notif = this.notifications.get(id);
      if (notif) {
        items.push(notif);
      }
    }

    // Category filter
    if (query?.category && query.category !== NotificationCategory.ALL) {
      items = items.filter((n) => n.category === query.category);
    }

    // Unread filter
    if (query?.unreadOnly) {
      items = items.filter((n) => !n.isRead);
    }

    const totalUnread = this.getUnreadNotificationCount(userId);
    const limit = Math.min(query?.limit || 20, 50);

    let startIndex = 0;
    if (query?.cursor) {
      const cursorIdx = items.findIndex((n) => n.id === query.cursor);
      if (cursorIdx !== -1) {
        startIndex = cursorIdx + 1;
      }
    }

    const paginated = items.slice(startIndex, startIndex + limit);
    const nextCursor = startIndex + limit < items.length ? paginated[paginated.length - 1]?.id : undefined;

    return {
      notifications: paginated.map((n) => ({ ...n })),
      nextCursor,
      totalUnread,
      hasMore: startIndex + limit < items.length,
    };
  }

  /**
   * Returns current count of unread notifications for a user
   */
  public getUnreadNotificationCount(userId: string): number {
    const notifIds = this.userNotifications.get(userId) || [];
    let count = 0;
    for (const id of notifIds) {
      const n = this.notifications.get(id);
      if (n && !n.isRead) {
        count++;
      }
    }
    return count;
  }

  /**
   * Marks a single notification as read
   */
  public markNotificationAsRead(
    userId: string,
    notificationId: string
  ): {
    success: boolean;
    unreadCount: number;
    notification?: Notification;
    error?: string;
    statusCode?: number;
  } {
    const notif = this.notifications.get(notificationId);
    if (!notif) {
      return { success: false, unreadCount: this.getUnreadNotificationCount(userId), error: 'Notification not found', statusCode: 404 };
    }
    if (notif.recipientId !== userId) {
      return { success: false, unreadCount: this.getUnreadNotificationCount(userId), error: 'Forbidden: Cannot update notification of another user', statusCode: 403 };
    }

    if (!notif.isRead) {
      notif.isRead = true;
      notif.readAt = new Date().toISOString();
    }

    return {
      success: true,
      unreadCount: this.getUnreadNotificationCount(userId),
      notification: { ...notif },
      statusCode: 200,
    };
  }

  /**
   * Marks all notifications (or all in a category) for a user as read
   */
  public markAllNotificationsAsRead(
    userId: string,
    category?: NotificationCategory
  ): { success: boolean; readCount: number; unreadCount: number } {
    const notifIds = this.userNotifications.get(userId) || [];
    const now = new Date().toISOString();
    let readCount = 0;

    for (const id of notifIds) {
      const notif = this.notifications.get(id);
      if (notif && !notif.isRead) {
        if (!category || category === NotificationCategory.ALL || notif.category === category) {
          notif.isRead = true;
          notif.readAt = now;
          readCount++;
        }
      }
    }

    return {
      success: true,
      readCount,
      unreadCount: this.getUnreadNotificationCount(userId),
    };
  }

  /**
   * Deletes a notification belonging to the user
   */
  public deleteNotification(
    userId: string,
    notificationId: string
  ): { success: boolean; unreadCount: number; error?: string; statusCode?: number } {
    const notif = this.notifications.get(notificationId);
    if (!notif) {
      return { success: false, unreadCount: this.getUnreadNotificationCount(userId), error: 'Notification not found', statusCode: 404 };
    }
    if (notif.recipientId !== userId) {
      return { success: false, unreadCount: this.getUnreadNotificationCount(userId), error: 'Forbidden: Cannot delete notification of another user', statusCode: 403 };
    }

    this.notifications.delete(notificationId);
    const userList = this.userNotifications.get(userId);
    if (userList) {
      const idx = userList.indexOf(notificationId);
      if (idx !== -1) {
        userList.splice(idx, 1);
      }
    }

    return {
      success: true,
      unreadCount: this.getUnreadNotificationCount(userId),
      statusCode: 200,
    };
  }

  /**
   * Registers or updates a device push token for mobile/web delivery
   */
  public registerDeviceToken(
    userId: string,
    dto: RegisterDeviceTokenDTO
  ): DeviceToken {
    const now = new Date().toISOString();
    if (!this.userDeviceTokens.has(userId)) {
      this.userDeviceTokens.set(userId, new Set());
    }

    // Check if token already exists for this user
    const tokenSet = this.userDeviceTokens.get(userId)!;
    for (const tId of tokenSet) {
      const existing = this.deviceTokens.get(tId);
      if (existing && existing.token === dto.token) {
        existing.platform = dto.platform;
        existing.deviceId = dto.deviceId;
        existing.isActive = true;
        existing.lastUsedAt = now;
        return { ...existing };
      }
    }

    const id = `dtoken_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const newRecord: DeviceToken = {
      id,
      userId,
      platform: dto.platform,
      token: dto.token,
      deviceId: dto.deviceId,
      isActive: true,
      createdAt: now,
      lastUsedAt: now,
    };

    this.deviceTokens.set(id, newRecord);
    tokenSet.add(id);
    return { ...newRecord };
  }

  /**
   * Unregisters a device token (e.g. on logout or app uninstall)
   */
  public unregisterDeviceToken(
    userId: string,
    tokenIdOrToken: string
  ): { success: boolean; error?: string; statusCode?: number } {
    let token = this.deviceTokens.get(tokenIdOrToken);
    if (!token) {
      for (const t of this.deviceTokens.values()) {
        if (t.userId === userId && t.token === tokenIdOrToken) {
          token = t;
          break;
        }
      }
    }

    if (!token) {
      return { success: false, error: 'Device token not found', statusCode: 404 };
    }
    if (token.userId !== userId) {
      return { success: false, error: 'Forbidden: Token does not belong to user', statusCode: 403 };
    }

    token.isActive = false;
    this.deviceTokens.delete(token.id);
    this.userDeviceTokens.get(userId)?.delete(token.id);

    return { success: true, statusCode: 200 };
  }

  /**
   * Retrieves all active device push tokens for a recipient
   */
  public getUserActiveDeviceTokens(userId: string): DeviceToken[] {
    const tokenSet = this.userDeviceTokens.get(userId);
    if (!tokenSet) return [];

    const active: DeviceToken[] = [];
    for (const tId of tokenSet) {
      const t = this.deviceTokens.get(tId);
      if (t && t.isActive) {
        active.push({ ...t });
      }
    }
    return active;
  }

  // ============================================================================
  // ============================================================================
  // Step 13 Methods: Ephemeral Status / Stories
  // ============================================================================

  // ============================================================================
  // Step 16 Methods: Broadcast Channels & Subscriber Distribution
  // ============================================================================

  // ============================================================================
  // Step 17 Methods: Communities & Federated Groups
  // ============================================================================

  public createCommunity(ownerId: string, dto: CreateCommunityDTO): { success: boolean; community?: Community; error?: string; statusCode?: number } {
    const account = this.accounts.get(ownerId);
    const slug = dto.slug.trim().toLowerCase();
    const name = dto.name.trim();
    if (!account || account.status !== AccountStatus.ACTIVE) return { success: false, error: 'Owner account is not active', statusCode: 403 };
    if (!/^[a-z0-9][a-z0-9_-]{2,79}$/.test(slug) || !name || name.length > 120) return { success: false, error: 'Invalid community identity or name', statusCode: 400 };
    if ([...this.communities.values()].some((community) => community.slug === slug && community.status === 'active')) return { success: false, error: 'Community slug is already in use', statusCode: 409 };
    const now = new Date().toISOString();
    const community: Community = { id: `community_${CryptoService.randomUUID()}`, slug, ownerId, name, description: dto.description?.trim(), avatarUrl: dto.avatarUrl, visibility: dto.visibility || 'public', status: 'active', createdAt: now, updatedAt: now, memberCount: 1, groupCount: 0, isMember: true };
    this.communities.set(community.id, community);
    this.communityMembers.set(`${community.id}:${ownerId}`, { communityId: community.id, accountId: ownerId, role: 'owner', state: 'active', moderationState: 'active', joinedAt: now, updatedAt: now });
    this.communityGovernanceConfig.set(community.id, { communityId: community.id, whoMayModerate: 'owner_admin_moderator', moderatorsMayRemoveMembers: false, adminsMayManageModerators: true, createdAt: now, updatedAt: now });
    this.communityModerationRecords.set(community.id, []);
    return { success: true, community, statusCode: 201 };
  }

  private getCommunityRoleRank(role: CommunityRole): number {
    switch (role) {
      case 'owner': return 4;
      case 'admin': return 3;
      case 'moderator': return 2;
      default: return 1;
    }
  }

  private getCommunityMemberRole(communityId: string, accountId: string): CommunityRole {
    return this.communityMembers.get(`${communityId}:${accountId}`)?.role || 'member';
  }

  private getModeratorAccessLevel(actorRole: CommunityRole, targetRole: CommunityRole): boolean {
    return this.getCommunityRoleRank(actorRole) > this.getCommunityRoleRank(targetRole);
  }

  public getCommunityGovernanceConfig(communityId: string, viewerId: string): { success: boolean; config?: CommunityGovernanceConfig; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    const member = this.communityMembers.get(`${communityId}:${viewerId}`);
    if (!member && community.ownerId !== viewerId) return { success: false, error: 'Community access required', statusCode: 403 };
    const config = this.communityGovernanceConfig.get(communityId) || { communityId, whoMayModerate: 'owner_admin_moderator', moderatorsMayRemoveMembers: false, adminsMayManageModerators: true, createdAt: community.createdAt, updatedAt: community.updatedAt };
    return { success: true, config, statusCode: 200 };
  }

  public getCommunityModerationHistory(communityId: string, viewerId: string): { success: boolean; records?: CommunityModerationRecord[]; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    const actorRole = this.getCommunityMemberRole(communityId, viewerId);
    if (community.ownerId !== viewerId && actorRole !== 'admin' && actorRole !== 'moderator') return { success: false, error: 'Moderation history unavailable', statusCode: 403 };
    return { success: true, records: [...(this.communityModerationRecords.get(communityId) || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), statusCode: 200 };
  }

  public assignCommunityMemberRole(communityId: string, actorId: string, accountId: string, role: CommunityRole): { success: boolean; member?: CommunityMember; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    if (accountId === community.ownerId) return { success: false, error: 'Owner role is protected', statusCode: 403 };
    if (actorId === accountId) return { success: false, error: 'Self role changes are not allowed', statusCode: 403 };
    const actorMember = this.communityMembers.get(`${communityId}:${actorId}`);
    const targetMember = this.communityMembers.get(`${communityId}:${accountId}`);
    if (!actorMember || actorMember.state !== 'active') return { success: false, error: 'Actor is not an active community member', statusCode: 403 };
    if (!targetMember || targetMember.state !== 'active') return { success: false, error: 'Target membership is not active', statusCode: 404 };

    const actorRole = actorMember.role;
    const targetRole = targetMember.role;
    if (actorRole === 'member' || actorRole === 'moderator') return { success: false, error: 'Insufficient role to manage community roles', statusCode: 403 };
    if (actorRole === 'admin' && (role === 'owner' || role === 'admin')) return { success: false, error: 'Admins may only assign moderator or member roles', statusCode: 403 };
    if (this.getCommunityRoleRank(role) >= this.getCommunityRoleRank(actorRole)) return { success: false, error: 'A lower role cannot assign a role at or above its own level', statusCode: 403 };
    if (this.getCommunityRoleRank(targetRole) > this.getCommunityRoleRank(actorRole)) return { success: false, error: 'A lower role cannot modify a higher role', statusCode: 403 };
    if (role === 'member' && targetRole === 'owner') return { success: false, error: 'Owner role is protected', statusCode: 403 };

    const now = new Date().toISOString();
    targetMember.role = role;
    targetMember.updatedAt = now;
    return { success: true, member: { ...targetMember }, statusCode: 200 };
  }

  public removeCommunityMemberRole(communityId: string, actorId: string, accountId: string): { success: boolean; role?: CommunityRole; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    if (accountId === community.ownerId) return { success: false, error: 'Owner role is protected', statusCode: 403 };
    const actorMember = this.communityMembers.get(`${communityId}:${actorId}`);
    const targetMember = this.communityMembers.get(`${communityId}:${accountId}`);
    if (!actorMember || actorMember.state !== 'active') return { success: false, error: 'Actor is not an active community member', statusCode: 403 };
    if (!targetMember || targetMember.state !== 'active') return { success: false, error: 'Target membership is not active', statusCode: 404 };
    if (actorMember.role !== 'owner' && actorMember.role !== 'admin') return { success: false, error: 'Insufficient role to remove privileges', statusCode: 403 };
    if (this.getCommunityRoleRank(targetMember.role) >= this.getCommunityRoleRank(actorMember.role)) return { success: false, error: 'Higher or equal roles cannot be demoted', statusCode: 403 };
    const previous = targetMember.role;
    targetMember.role = 'member';
    targetMember.updatedAt = new Date().toISOString();
    return { success: true, role: previous, statusCode: 200 };
  }

  public moderateCommunityMember(communityId: string, actorId: string, accountId: string, action: CommunityModerationAction, reason?: string): { success: boolean; member?: CommunityMember; record?: CommunityModerationRecord; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    if (accountId === community.ownerId) return { success: false, error: 'Owner is protected from moderation', statusCode: 403 };
    const actorMember = this.communityMembers.get(`${communityId}:${actorId}`);
    const targetMember = this.communityMembers.get(`${communityId}:${accountId}`);
    if (!actorMember || actorMember.state !== 'active') return { success: false, error: 'Actor is not an active community member', statusCode: 403 };
    if (!targetMember) return { success: false, error: 'Target membership is not active', statusCode: 404 };
    if (actorId === accountId) return { success: false, error: 'Self moderation is not permitted', statusCode: 403 };

    const actorRole = actorMember.role;
    const targetRole = targetMember.role;
    if (actorRole === 'member') return { success: false, error: 'Members cannot moderate other members', statusCode: 403 };
    if (this.getCommunityRoleRank(targetRole) > this.getCommunityRoleRank(actorRole)) return { success: false, error: 'A lower role cannot moderate a higher role', statusCode: 403 };
    if (action !== 'reinstate' && targetMember.state !== 'active') return { success: false, error: 'Target membership is not active', statusCode: 404 };
    if (action === 'reinstate' && targetMember.state !== 'removed' && targetMember.state !== 'active') return { success: false, error: 'Target membership is not reinstatable', statusCode: 404 };

    const config = this.communityGovernanceConfig.get(communityId) || { communityId, whoMayModerate: 'owner_admin_moderator', moderatorsMayRemoveMembers: false, adminsMayManageModerators: true, createdAt: community.createdAt, updatedAt: community.updatedAt };
    const previousState = targetMember.moderationState || 'active';
    const invalidTransition = (state: CommunityModerationState) => previousState === state;

    let nextState: CommunityModerationState = previousState;
    if (action === 'mute') {
      if (actorRole === 'moderator' && targetRole === 'admin') return { success: false, error: 'Moderators cannot moderate admins', statusCode: 403 };
      if (invalidTransition('muted')) return { success: false, error: 'Member is already muted', statusCode: 409 };
      nextState = 'muted';
    } else if (action === 'unmute') {
      if (invalidTransition('active')) return { success: false, error: 'Member is already active', statusCode: 409 };
      if (previousState !== 'muted') return { success: false, error: 'Member is not muted', statusCode: 409 };
      nextState = 'active';
    } else if (action === 'suspend') {
      if (invalidTransition('suspended')) return { success: false, error: 'Member is already suspended', statusCode: 409 };
      if (actorRole === 'moderator' && targetRole === 'admin') return { success: false, error: 'Moderators cannot moderate admins', statusCode: 403 };
      nextState = 'suspended';
    } else if (action === 'unsuspend') {
      if (invalidTransition('active')) return { success: false, error: 'Member is already active', statusCode: 409 };
      if (previousState !== 'suspended') return { success: false, error: 'Member is not suspended', statusCode: 409 };
      nextState = 'active';
    } else if (action === 'remove') {
      if (actorRole === 'moderator' && !config.moderatorsMayRemoveMembers) return { success: false, error: 'Moderators are not allowed to remove members', statusCode: 403 };
      if (actorRole === 'admin' && targetRole === 'owner') return { success: false, error: 'Admin cannot moderate owner', statusCode: 403 };
      if (invalidTransition('removed')) return { success: false, error: 'Member is already removed', statusCode: 409 };
      nextState = 'removed';
      targetMember.state = 'removed';
    } else if (action === 'reinstate') {
      if (actorRole === 'moderator' && targetRole === 'admin') return { success: false, error: 'Moderators cannot moderate admins', statusCode: 403 };
      if (previousState === 'active') return { success: false, error: 'Member is already active', statusCode: 409 };
      nextState = 'active';
      targetMember.state = 'active';
    } else {
      return { success: false, error: 'Unsupported moderation action', statusCode: 400 };
    }

    const now = new Date().toISOString();
    targetMember.moderationState = nextState;
    targetMember.updatedAt = now;

    if (action === 'remove' && targetMember.state === 'removed') {
      const communityRecord = this.communities.get(communityId);
      if (communityRecord) communityRecord.memberCount = Math.max(0, communityRecord.memberCount - 1);
    }
    if (action === 'reinstate' && nextState === 'active') {
      const communityRecord = this.communities.get(communityId);
      if (communityRecord) communityRecord.memberCount += 1;
    }

    const record: CommunityModerationRecord = {
      id: `mod_${CryptoService.randomUUID()}`,
      communityId,
      actorAccountId: actorId,
      targetAccountId: accountId,
      action,
      reason: reason?.trim() || undefined,
      previousState,
      resultingState: nextState,
      createdAt: now,
    };
    const records = this.communityModerationRecords.get(communityId) || [];
    records.push(record);
    this.communityModerationRecords.set(communityId, records);
    return { success: true, member: { ...targetMember }, record, statusCode: 200 };
  }

  public getCommunityMembership(communityId: string, accountId: string): CommunityMember | undefined {
    const member = this.communityMembers.get(`${communityId}:${accountId}`);
    return member ? { ...member } : undefined;
  }

  public listCommunities(viewerId: string, query: CommunityListQuery = {}): { success: boolean; communities?: Community[]; error?: string; statusCode?: number } {
    const normalizedQuery = query.query?.trim().toLowerCase();
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 100);
    const offset = Math.max(query.offset ?? 0, 0);
    const communities = [...this.communities.values()]
      .filter((community) => community.status === 'active')
      .filter((community) => community.visibility === 'public' || community.ownerId === viewerId || this.getCommunityMembership(community.id, viewerId)?.state === 'active')
      .filter((community) => !normalizedQuery || community.name.toLowerCase().includes(normalizedQuery) || community.slug.includes(normalizedQuery))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(offset, offset + limit)
      .map((community) => this.decorateCommunity(community, viewerId));
    return { success: true, communities, statusCode: 200 };
  }

  public getCommunity(communityId: string, viewerId?: string): { success: boolean; community?: Community; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    if (community.visibility === 'private' && community.ownerId !== viewerId && this.getCommunityMembership(communityId, viewerId || '')?.state !== 'active') {
      return { success: false, error: 'Community access required', statusCode: 403 };
    }
    return { success: true, community: this.decorateCommunity(community, viewerId), statusCode: 200 };
  }

  public addCommunityMember(communityId: string, actorId: string, accountId: string): { success: boolean; member?: CommunityMember; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    if (community.ownerId !== actorId && this.getCommunityMemberRole(communityId, actorId) !== 'admin') return { success: false, error: 'Only owners and admins can add members', statusCode: 403 };
    const account = this.accounts.get(accountId);
    if (!account || account.status !== AccountStatus.ACTIVE) return { success: false, error: 'Account not found', statusCode: 404 };
    const key = `${communityId}:${accountId}`;
    const existing = this.communityMembers.get(key);
    if (existing?.state === 'active') return { success: false, error: 'Account is already a community member', statusCode: 409 };
    const now = new Date().toISOString();
    const member: CommunityMember = existing
      ? { ...existing, state: 'active', moderationState: 'active', joinedAt: existing.joinedAt || now, updatedAt: now }
      : { communityId, accountId, role: 'member', state: 'active', moderationState: 'active', joinedAt: now, updatedAt: now };
    this.communityMembers.set(key, member);
    community.memberCount += 1;
    return { success: true, member: { ...member }, statusCode: existing ? 200 : 201 };
  }

  public removeCommunityMember(communityId: string, actorId: string, accountId: string): { success: boolean; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    const member = this.communityMembers.get(`${communityId}:${accountId}`);
    if (!community || !member) return { success: false, error: 'Community member not found', statusCode: 404 };
    if (community.ownerId !== actorId && this.getCommunityMemberRole(communityId, actorId) !== 'admin') return { success: false, error: 'Only owners and admins can remove members', statusCode: 403 };
    if (accountId === community.ownerId) return { success: false, error: 'Community owner cannot be removed', statusCode: 403 };
    if (member.state === 'active') community.memberCount = Math.max(0, community.memberCount - 1);
    member.state = 'left';
    member.updatedAt = new Date().toISOString();
    return { success: true, statusCode: 200 };
  }

  public listCommunityMembers(communityId: string, viewerId: string): { success: boolean; members?: CommunityMember[]; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community) return { success: false, error: 'Community not found', statusCode: 404 };
    if (community.visibility === 'private' && community.ownerId !== viewerId && this.getCommunityMembership(communityId, viewerId)?.state !== 'active') return { success: false, error: 'Private membership list', statusCode: 403 };
    return { success: true, members: [...this.communityMembers.values()].filter((member) => member.communityId === communityId && member.state === 'active').map((member) => ({ ...member })) };
  }

  public associateCommunityGroup(communityId: string, actorId: string, conversationId: string): { success: boolean; group?: CommunityGroup; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community || community.status !== 'active') return { success: false, error: 'Community not found', statusCode: 404 };
    if (community.ownerId !== actorId) return { success: false, error: 'Only the owner can associate groups', statusCode: 403 };
    const conversation = this.conversations.get(conversationId);
    if (!conversation || conversation.type !== ConversationType.GROUP || conversation.status === 'disbanded') return { success: false, error: 'Active group conversation required', statusCode: 400 };
    const key = `${communityId}:${conversationId}`;
    const existing = this.communityGroups.get(key);
    const now = new Date().toISOString();
    const group = existing || { communityId, conversationId, state: 'active' as const, createdAt: now, updatedAt: now };
    group.state = 'active'; group.updatedAt = now;
    this.communityGroups.set(key, group);
    if (!existing) community.groupCount += 1;
    return { success: true, group: { ...group }, statusCode: existing ? 200 : 201 };
  }

  public removeCommunityGroup(communityId: string, actorId: string, conversationId: string): { success: boolean; error?: string; statusCode?: number } {
    const community = this.communities.get(communityId);
    if (!community) return { success: false, error: 'Community not found', statusCode: 404 };
    if (community.ownerId !== actorId) return { success: false, error: 'Only the owner can remove groups', statusCode: 403 };
    const group = this.communityGroups.get(`${communityId}:${conversationId}`);
    if (group?.state === 'active') community.groupCount = Math.max(0, community.groupCount - 1);
    if (group) { group.state = 'removed'; group.updatedAt = new Date().toISOString(); }
    return { success: true, statusCode: 200 };
  }

  public listCommunityGroups(communityId: string, viewerId: string): { success: boolean; groups?: CommunityGroup[]; error?: string; statusCode?: number } {
    const access = this.getCommunity(communityId, viewerId);
    if (!access.success) return { success: false, error: access.error, statusCode: access.statusCode };
    return { success: true, groups: [...this.communityGroups.values()].filter((group) => group.communityId === communityId && group.state === 'active').map((group) => ({ ...group })) };
  }

  private decorateCommunity(community: Community, viewerId?: string): Community {
    return { ...community, isMember: viewerId ? this.getCommunityMembership(community.id, viewerId)?.state === 'active' : false };
  }

  public createBroadcastChannel(ownerId: string, dto: CreateChannelDTO): { success: boolean; channel?: BroadcastChannel; error?: string; statusCode?: number } {
    const owner = this.accounts.get(ownerId);
    if (!owner || owner.status !== AccountStatus.ACTIVE) return { success: false, error: 'Owner account is not active', statusCode: 403 };
    const slug = dto.slug.trim().toLowerCase();
    const name = dto.name.trim();
    if (!/^[a-z0-9][a-z0-9-_-]{2,79}$/.test(slug)) return { success: false, error: 'Channel slug must be 3-80 characters using letters, numbers, hyphens, or underscores', statusCode: 400 };
    if (!name || name.length > 120) return { success: false, error: 'Channel name is required and must be at most 120 characters', statusCode: 400 };
    if ([...this.broadcastChannels.values()].some((channel) => channel.slug === slug && channel.status === 'active')) return { success: false, error: 'Channel slug is already in use', statusCode: 409 };
    const now = new Date().toISOString();
    const channel: BroadcastChannel = { id: `channel_${CryptoService.randomUUID()}`, slug, ownerId, name, description: dto.description?.trim(), avatarUrl: dto.avatarUrl, visibility: dto.visibility || 'public', status: 'active', createdAt: now, updatedAt: now, subscriberCount: 0 };
    this.broadcastChannels.set(channel.id, channel);
    return { success: true, channel: { ...channel }, statusCode: 201 };
  }

  public getBroadcastChannel(channelId: string, viewerId?: string): { success: boolean; channel?: BroadcastChannel; error?: string; statusCode?: number } {
    const channel = this.broadcastChannels.get(channelId);
    if (!channel || channel.status !== 'active') return { success: false, error: 'Channel not found', statusCode: 404 };
    if (!this.canViewChannel(channel, viewerId)) return { success: false, error: 'Channel is not accessible', statusCode: 403 };
    return { success: true, channel: this.decorateChannel(channel, viewerId) };
  }

  public updateBroadcastChannel(channelId: string, ownerId: string, dto: UpdateChannelDTO): { success: boolean; channel?: BroadcastChannel; error?: string; statusCode?: number } {
    const channel = this.broadcastChannels.get(channelId);
    if (!channel || channel.status !== 'active') return { success: false, error: 'Channel not found', statusCode: 404 };
    if (channel.ownerId !== ownerId) return { success: false, error: 'Only the channel owner can update it', statusCode: 403 };
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name || name.length > 120) return { success: false, error: 'Channel name is invalid', statusCode: 400 };
      channel.name = name;
    }
    if (dto.description !== undefined) channel.description = dto.description.trim();
    if (dto.avatarUrl !== undefined) channel.avatarUrl = dto.avatarUrl;
    if (dto.visibility !== undefined) channel.visibility = dto.visibility;
    channel.updatedAt = new Date().toISOString();
    return { success: true, channel: this.decorateChannel(channel, ownerId), statusCode: 200 };
  }

  public listBroadcastChannels(viewerId: string, query: ChannelListQuery = {}): { success: boolean; channels: BroadcastChannel[]; total: number; limit: number; offset: number; hasMore: boolean } {
    const normalized = query.query?.trim().toLowerCase() || '';
    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    const offset = Math.max(0, query.offset || 0);
    const channels = [...this.broadcastChannels.values()].filter((channel) => channel.status === 'active' && channel.visibility === 'public' && (!normalized || `${channel.name} ${channel.slug} ${channel.description || ''}`.toLowerCase().includes(normalized))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
    const page = channels.slice(offset, offset + limit).map((channel) => this.decorateChannel(channel, viewerId));
    return { success: true, channels: page, total: channels.length, limit, offset, hasMore: offset + limit < channels.length };
  }

  public subscribeToBroadcastChannel(channelId: string, accountId: string): { success: boolean; subscription?: ChannelSubscription; error?: string; statusCode?: number } {
    const channel = this.broadcastChannels.get(channelId);
    const account = this.accounts.get(accountId);
    if (!account || account.status !== AccountStatus.ACTIVE) return { success: false, error: 'Account is not active', statusCode: 403 };
    if (!channel || channel.status !== 'active') return { success: false, error: 'Channel not found', statusCode: 404 };
    if (channel.visibility === 'private' && channel.ownerId !== accountId) return { success: false, error: 'Channel is private', statusCode: 403 };
    if (this.isBlockedBidirectional(channel.ownerId, accountId)) return { success: false, error: 'Channel is unavailable', statusCode: 403 };
    const key = `${channelId}:${accountId}`;
    const existing = this.channelSubscriptions.get(key);
    const now = new Date().toISOString();
    if (existing) {
      existing.state = 'active';
      existing.updatedAt = now;
      return { success: true, subscription: { ...existing }, statusCode: 200 };
    }
    const subscription: ChannelSubscription = { channelId, accountId, state: 'active', subscribedAt: now, updatedAt: now };
    this.channelSubscriptions.set(key, subscription);
    channel.subscriberCount += 1;
    return { success: true, subscription: { ...subscription }, statusCode: 201 };
  }

  public unsubscribeFromBroadcastChannel(channelId: string, accountId: string): { success: boolean; subscription?: ChannelSubscription; error?: string; statusCode?: number } {
    const key = `${channelId}:${accountId}`;
    const existing = this.channelSubscriptions.get(key);
    if (!existing) return { success: true, statusCode: 200 };
    if (existing.state === 'active') {
      existing.state = 'unsubscribed';
      existing.updatedAt = new Date().toISOString();
      const channel = this.broadcastChannels.get(channelId);
      if (channel) channel.subscriberCount = Math.max(0, channel.subscriberCount - 1);
    }
    return { success: true, subscription: { ...existing }, statusCode: 200 };
  }

  public getChannelSubscription(channelId: string, accountId: string): ChannelSubscription | undefined {
    const subscription = this.channelSubscriptions.get(`${channelId}:${accountId}`);
    return subscription ? { ...subscription } : undefined;
  }

  public publishToBroadcastChannel(channelId: string, publisherId: string, dto: PublishChannelDTO): { success: boolean; publication?: ChannelPublication; error?: string; statusCode?: number } {
    const channel = this.broadcastChannels.get(channelId);
    const account = this.accounts.get(publisherId);
    if (!account || account.status !== AccountStatus.ACTIVE) return { success: false, error: 'Publisher account is not active', statusCode: 403 };
    if (!channel || channel.status !== 'active') return { success: false, error: 'Channel not found', statusCode: 404 };
    if (channel.ownerId !== publisherId) return { success: false, error: 'Only the channel owner can publish', statusCode: 403 };
    const content = dto.content.trim();
    if (!content || content.length > 4000) return { success: false, error: 'Publication content is required and must be at most 4000 characters', statusCode: 400 };
    if (dto.clientPublicationId) {
      const existingId = this.channelPublicationKeys.get(`${channelId}:${dto.clientPublicationId}`);
      if (existingId) return { success: true, publication: { ...this.channelPublications.get(existingId)! }, statusCode: 200 };
    }
    const now = new Date().toISOString();
    const publication: ChannelPublication = { id: `publication_${CryptoService.randomUUID()}`, channelId, publisherId, content, attachmentIds: dto.attachmentIds, status: 'published', clientPublicationId: dto.clientPublicationId, publishedAt: now, updatedAt: now };
    this.channelPublications.set(publication.id, publication);
    if (dto.clientPublicationId) this.channelPublicationKeys.set(`${channelId}:${dto.clientPublicationId}`, publication.id);
    channel.updatedAt = now;
    return { success: true, publication: { ...publication }, statusCode: 201 };
  }

  public listChannelPublications(channelId: string, viewerId: string, query: ChannelPublicationQuery = {}): { success: boolean; publications: ChannelPublication[]; hasMore: boolean; nextCursor?: string; error?: string; statusCode?: number } {
    const channel = this.broadcastChannels.get(channelId);
    if (!channel || channel.status !== 'active') return { success: false, publications: [], hasMore: false, error: 'Channel not found', statusCode: 404 };
    if (!this.canViewChannel(channel, viewerId)) return { success: false, publications: [], hasMore: false, error: 'Not authorized to view channel publications', statusCode: 403 };
    if (channel.ownerId !== viewerId && this.getChannelSubscription(channelId, viewerId)?.state !== 'active') return { success: false, publications: [], hasMore: false, error: 'Active channel subscription required', statusCode: 403 };
    const limit = Math.min(Math.max(1, query.limit || 20), 50);
    let publications = [...this.channelPublications.values()].filter((publication) => publication.channelId === channelId && publication.status === 'published').sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id));
    if (query.after) {
      const index = publications.findIndex((publication) => publication.id === query.after);
      if (index >= 0) publications = publications.slice(index + 1);
    }
    const page = publications.slice(0, limit);
    return { success: true, publications: page.map((publication) => ({ ...publication })), hasMore: publications.length > limit, nextCursor: page.length ? page[page.length - 1].id : undefined, statusCode: 200 };
  }

  public markChannelRead(channelId: string, accountId: string, publicationId?: string): { success: boolean; error?: string; statusCode?: number } {
    const subscription = this.channelSubscriptions.get(`${channelId}:${accountId}`);
    if (!subscription || subscription.state !== 'active') return { success: false, error: 'Active subscription required', statusCode: 403 };
    if (publicationId && !this.channelPublications.has(publicationId)) return { success: false, error: 'Publication not found', statusCode: 404 };
    subscription.lastReadPublicationId = publicationId;
    subscription.updatedAt = new Date().toISOString();
    return { success: true, statusCode: 200 };
  }

  public canPublishToBroadcastChannel(channelId: string, accountId: string): boolean {
    const channel = this.broadcastChannels.get(channelId);
    return !!channel && channel.status === 'active' && channel.ownerId === accountId && this.accounts.get(accountId)?.status === AccountStatus.ACTIVE;
  }

  private canViewChannel(channel: BroadcastChannel, viewerId?: string): boolean {
    if (!viewerId) return channel.visibility === 'public';
    if (channel.ownerId === viewerId) return true;
    if (this.isBlockedBidirectional(channel.ownerId, viewerId)) return false;
    if (channel.visibility === 'private') return this.getChannelSubscription(channel.id, viewerId)?.state === 'active';
    return true;
  }

  private decorateChannel(channel: BroadcastChannel, viewerId?: string): BroadcastChannel {
    return { ...channel, isSubscribed: viewerId ? this.getChannelSubscription(channel.id, viewerId)?.state === 'active' : false };
  }

  // ============================================================================
  // Step 14 Methods: Authorized Global Search & Discovery
  // ============================================================================

  public globalSearch(
    callerId: string,
    query: string,
    scope: GlobalSearchScope = 'all',
    limit: number = 20,
    offset: number = 0
  ): { success: boolean; data?: GlobalSearchResponse; error?: string; statusCode?: number } {
    const normalizedQuery = query.trim().toLowerCase().replace(/^@/, '');
    if (normalizedQuery.length < 2) {
      return { success: false, error: 'Search query must contain at least 2 characters', statusCode: 400 };
    }

    const safeLimit = Math.min(Math.max(1, limit), 50);
    const safeOffset = Math.max(0, offset);
    const results: GlobalSearchResult[] = [];

    if (scope === 'all' || scope === 'users') {
      const users = this.searchDiscoverableUsers(callerId, normalizedQuery, 100, 1).users;
      for (const user of users) {
        const handleExact = user.handle.toLowerCase() === normalizedQuery;
        const nameExact = user.fullName.toLowerCase() === normalizedQuery;
        results.push({ kind: 'user', user, score: handleExact ? 100 : nameExact ? 90 : user.handle.toLowerCase().startsWith(normalizedQuery) ? 75 : 60 });
      }
    }

    if (scope === 'all' || scope === 'channels') {
      const channels = this.listBroadcastChannels(callerId, { query: normalizedQuery, limit: 100, offset: 0 }).channels;
      for (const channel of channels) {
        results.push({ kind: 'channel', channel, score: channel.name.toLowerCase().startsWith(normalizedQuery) ? 88 : 58 });
      }
    }

    if (scope === 'all' || scope === 'communities') {
      const communities = this.listCommunities(callerId, { query: normalizedQuery, limit: 100, offset: 0 }).communities;
      for (const community of communities) results.push({ kind: 'community', community, score: community.name.toLowerCase().startsWith(normalizedQuery) ? 86 : 56 });
    }

    const accessibleConversations = this.getUserConversations(callerId);
    if (scope === 'all' || scope === 'conversations' || scope === 'groups') {
      for (const conversation of accessibleConversations) {
        const isGroup = conversation.type === ConversationType.GROUP;
        if (scope === 'groups' && !isGroup) continue;
        if (scope === 'conversations' && isGroup) continue;
        const haystack = [conversation.title, conversation.description, conversation.otherParticipant?.fullName, conversation.otherParticipant?.handle]
          .filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(normalizedQuery)) continue;
        results.push({ kind: isGroup ? 'group' : 'conversation', conversation, score: conversation.title.toLowerCase().startsWith(normalizedQuery) ? 85 : 55 });
      }
    }

    if (scope === 'all' || scope === 'messages') {
      for (const conversation of accessibleConversations) {
        const messageIds = this.conversationMessages.get(conversation.id) || [];
        for (const messageId of messageIds) {
          const message = this.messages.get(messageId);
          if (!message || message.isDeleted || message.deletedFor?.includes(callerId)) continue;
          const content = message.content.trim();
          if (!content || !content.toLowerCase().includes(normalizedQuery)) continue;
          const sender = this.profiles.get(message.senderId);
          results.push({
            kind: 'message',
            message: { id: message.id, conversationId: message.conversationId, senderId: message.senderId, senderHandle: sender?.handle, content, type: message.type, createdAt: message.createdAt },
            conversation: { id: conversation.id, type: conversation.type, title: conversation.title },
            score: content.toLowerCase().startsWith(normalizedQuery) ? 70 : 45,
          });
        }
      }
    }

    results.sort((left, right) => right.score - left.score || this.searchResultTimestamp(right).localeCompare(this.searchResultTimestamp(left)));
    const page = results.slice(safeOffset, safeOffset + safeLimit);
    return { success: true, data: { results: page, total: results.length, limit: safeLimit, offset: safeOffset, hasMore: safeOffset + safeLimit < results.length }, statusCode: 200 };
  }

  private searchResultTimestamp(result: GlobalSearchResult): string {
    if (result.kind === 'user') return result.user.lastSeenAt || '';
    if (result.kind === 'message') return result.message.createdAt;
    if (result.kind === 'channel') return result.channel.updatedAt;
    if (result.kind === 'community') return result.community.updatedAt;
    return result.conversation.updatedAt;
  }

  public createStatus(userId: string, dto: CreateStatusDTO): { success: boolean; status?: Status; error?: string; statusCode?: number } {
    const account = this.accounts.get(userId);
    if (!account || account.status !== AccountStatus.ACTIVE) return { success: false, error: 'User account is not active', statusCode: 403 };
    const content = dto.content?.trim();
    if (dto.type === StatusType.TEXT && !content) return { success: false, error: 'Text status content is required', statusCode: 400 };
    if (dto.type !== StatusType.TEXT && !dto.mediaId) return { success: false, error: 'Media status requires a media reference', statusCode: 400 };
    if (content && content.length > 700) return { success: false, error: 'Status content exceeds 700 characters', statusCode: 400 };
    const attachment = dto.mediaId ? this.attachments.get(dto.mediaId) : undefined;
    if (dto.mediaId && (!attachment || attachment.ownerId !== userId || attachment.uploadStatus !== AttachmentStatus.READY)) {
      return { success: false, error: 'Media is unavailable or not owned by this user', statusCode: 403 };
    }
    if (dto.type === StatusType.IMAGE && attachment && attachment.mediaCategory !== MediaCategory.IMAGE) return { success: false, error: 'Image status requires an image attachment', statusCode: 400 };
    if (dto.type === StatusType.VIDEO && attachment && attachment.mediaCategory !== MediaCategory.VIDEO) return { success: false, error: 'Video status requires a video attachment', statusCode: 400 };

    const requestedAudience = dto.visibility || StatusVisibility.MY_CONNECTIONS;
    const requestedIds = Array.from(new Set([...(dto.allowedUserIds || []), ...(dto.excludedUserIds || [])]));
    for (const targetId of requestedIds) {
      const target = this.accounts.get(targetId);
      if (!target || target.status !== AccountStatus.ACTIVE) return { success: false, error: 'Audience contains an inactive or unknown account', statusCode: 404 };
      if (targetId === userId) return { success: false, error: 'The status owner cannot be selected as an audience target', statusCode: 400 };
      if (this.isBlockedBidirectional(userId, targetId)) return { success: false, error: 'Audience contains an account restricted by privacy or blocking', statusCode: 403 };
      if (requestedAudience === StatusVisibility.CUSTOM && dto.allowedUserIds?.includes(targetId) && this.getRelationshipStatusForUser(userId, targetId) !== RelationshipStatus.ACCEPTED) {
        return { success: false, error: 'Custom status audience requires an accepted contact relationship', statusCode: 403 };
      }
    }
    if (requestedAudience === StatusVisibility.CUSTOM && (!dto.allowedUserIds || dto.allowedUserIds.length === 0)) {
      return { success: false, error: 'Custom status audience must include at least one account', statusCode: 400 };
    }

    const now = new Date().toISOString();
    const audienceSnapshot = requestedAudience === StatusVisibility.MY_CONNECTIONS
      ? this.getUserContacts(userId).map((contact) => contact.userId)
      : requestedAudience === StatusVisibility.CUSTOM
        ? Array.from(new Set(dto.allowedUserIds))
        : undefined;
    const status: Status = {
      id: `status_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      userId,
      type: dto.type,
      content,
      mediaId: dto.mediaId,
      mediaUrl: attachment?.secureUrl || dto.mediaUrl,
      mediaMimeType: attachment?.mimeType || dto.mediaMimeType,
      mediaThumbnailUrl: attachment?.thumbnailUrl || dto.mediaThumbnailUrl,
      mediaDuration: attachment?.durationSeconds || dto.mediaDuration,
      backgroundColor: dto.backgroundColor,
      textColor: dto.textColor,
      fontStyle: dto.fontStyle,
      visibility: requestedAudience,
      allowedUserIds: audienceSnapshot,
      excludedUserIds: dto.excludedUserIds ? [...new Set(dto.excludedUserIds)] : undefined,
      audienceSnapshotAt: now,
      lifecycle: StatusLifecycle.ACTIVE,
      publishedAt: now,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      createdAt: now,
      updatedAt: now,
      isExpired: false,
      viewsCount: 0,
      reactionsCount: 0,
      user: this.toStatusUserSummary(userId),
    };
    this.statuses.set(status.id, status);
    this.statusViews.set(status.id, []);
    this.statusReactions.set(status.id, []);
    return { success: true, status: { ...status }, statusCode: 201 };
  }

  public getStatusById(statusId: string, viewerId: string): { success: boolean; status?: Status; error?: string; statusCode?: number } {
    const status = this.statuses.get(statusId);
    if (!status) return { success: false, error: 'Status not found', statusCode: 404 };
    if (this.refreshStatusExpiry(status)) return { success: false, error: 'Status has expired', statusCode: 410 };
    if (status.lifecycle !== StatusLifecycle.ACTIVE) return { success: false, error: 'Status is unavailable', statusCode: 410 };
    if (!this.canViewStatus(status, viewerId)) return { success: false, error: 'Not authorized to view this status', statusCode: 403 };
    return { success: true, status: this.decorateStatus(status, viewerId) };
  }

  public getStatusFeed(viewerId: string): { success: boolean; feed: StatusFeedResponse; statusCode?: number } {
    this.expireStatuses();
    const grouped = new Map<string, Status[]>();
    for (const status of this.statuses.values()) {
      if (status.lifecycle !== StatusLifecycle.ACTIVE || !this.canViewStatus(status, viewerId)) continue;
      const list = grouped.get(status.userId) || [];
      list.push(this.decorateStatus(status, viewerId));
      grouped.set(status.userId, list);
    }
    const groups = [...grouped.entries()].map(([userId, statuses]) => ({
      user: this.toStatusUserSummary(userId),
      statuses: statuses.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      hasUnseen: statuses.some((status) => !status.hasViewed),
      lastUpdatedAt: statuses[0]?.createdAt || '',
    })).sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
    const myStatus = groups.find((group) => group.user.id === viewerId);
    const otherGroups = groups.filter((group) => group.user.id !== viewerId);
    return { success: true, feed: { myStatus, recentUpdates: otherGroups.filter((group) => group.hasUnseen), viewedUpdates: otherGroups.filter((group) => !group.hasUnseen), totalActiveCount: groups.reduce((total, group) => total + group.statuses.length, 0) }, statusCode: 200 };
  }

  public recordStatusView(statusId: string, viewerId: string): { success: boolean; view?: StatusView; isNewView: boolean; viewsCount?: number; error?: string; statusCode?: number } {
    const access = this.getStatusById(statusId, viewerId);
    if (!access.success || !access.status) return { success: false, isNewView: false, error: access.error, statusCode: access.statusCode };
    const views = this.statusViews.get(statusId) || [];
    const existing = views.find((view) => view.viewerId === viewerId);
    if (existing) return { success: true, view: { ...existing }, isNewView: false, viewsCount: views.length };
    const now = new Date().toISOString();
    const view: StatusView = { id: `status_view_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, statusId, viewerId, viewedAt: now, createdAt: now, viewer: this.toStatusUserSummary(viewerId) };
    views.push(view);
    this.statusViews.set(statusId, views);
    return { success: true, view: { ...view }, isNewView: true, viewsCount: views.length };
  }

  public getStatusViewers(statusId: string, callerId: string): { success: boolean; views?: StatusView[]; viewsCount?: number; error?: string; statusCode?: number } {
    const status = this.statuses.get(statusId);
    if (!status) return { success: false, error: 'Status not found', statusCode: 404 };
    if (status.userId !== callerId) return { success: false, error: 'Only the status owner can view viewers', statusCode: 403 };
    const views = this.statusViews.get(statusId) || [];
    return { success: true, views: views.map((view) => ({ ...view })), viewsCount: views.length };
  }

  public addStatusReaction(statusId: string, userId: string, reaction: string): { success: boolean; reactionRecord?: StatusReaction; action?: 'added' | 'updated'; reactionsCount?: number; error?: string; statusCode?: number } {
    if (!reaction || reaction.length > 16) return { success: false, error: 'Invalid reaction', statusCode: 400 };
    const access = this.getStatusById(statusId, userId);
    if (!access.success) return { success: false, error: access.error, statusCode: access.statusCode };
    const reactions = this.statusReactions.get(statusId) || [];
    const existing = reactions.find((item) => item.userId === userId);
    const now = new Date().toISOString();
    if (existing) {
      existing.reaction = reaction;
      existing.updatedAt = now;
      return { success: true, reactionRecord: { ...existing }, action: 'updated', reactionsCount: reactions.length };
    }
    const record: StatusReaction = { id: `status_reaction_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, statusId, userId, reaction, createdAt: now, updatedAt: now, user: this.toStatusUserSummary(userId) };
    reactions.push(record);
    this.statusReactions.set(statusId, reactions);
    const status = this.statuses.get(statusId)!;
    status.reactionsCount = reactions.length;
    status.updatedAt = now;
    return { success: true, reactionRecord: { ...record }, action: 'added', reactionsCount: reactions.length };
  }

  public removeStatusReaction(statusId: string, userId: string): { success: boolean; reactionsCount?: number; error?: string; statusCode?: number } {
    const status = this.statuses.get(statusId);
    if (!status) return { success: false, error: 'Status not found', statusCode: 404 };
    const reactions = this.statusReactions.get(statusId) || [];
    const remaining = reactions.filter((item) => item.userId !== userId);
    this.statusReactions.set(statusId, remaining);
    status.reactionsCount = remaining.length;
    return { success: true, reactionsCount: remaining.length };
  }

  public deleteStatus(statusId: string, callerId: string): { success: boolean; error?: string; statusCode?: number } {
    const status = this.statuses.get(statusId);
    if (!status) return { success: false, error: 'Status not found', statusCode: 404 };
    if (status.userId !== callerId) return { success: false, error: 'Only the status owner can delete it', statusCode: 403 };
    status.lifecycle = StatusLifecycle.DELETED;
    status.deletedAt = new Date().toISOString();
    status.updatedAt = status.deletedAt;
    return { success: true };
  }

  public expireStatuses(): { expiredCount: number; expiredIds: string[] } {
    const expiredIds: string[] = [];
    for (const status of this.statuses.values()) if (this.refreshStatusExpiry(status)) expiredIds.push(status.id);
    return { expiredCount: expiredIds.length, expiredIds };
  }

  private refreshStatusExpiry(status: Status): boolean {
    if (status.lifecycle === StatusLifecycle.ACTIVE && Date.now() >= new Date(status.expiresAt).getTime()) {
      status.lifecycle = StatusLifecycle.EXPIRED;
      status.isExpired = true;
      status.updatedAt = new Date().toISOString();
      return true;
    }
    return false;
  }

  private canViewStatus(status: Status, viewerId: string): boolean {
    if (status.userId === viewerId) return true;
    if (this.isBlockedBidirectional(status.userId, viewerId) || status.excludedUserIds?.includes(viewerId)) return false;
    if (status.visibility === StatusVisibility.EVERYONE) return true;
    if (status.visibility === StatusVisibility.CUSTOM) return !!status.allowedUserIds?.includes(viewerId);
    if (status.visibility === StatusVisibility.MY_CONNECTIONS) return !!status.allowedUserIds?.includes(viewerId);
    return true;
  }

  private decorateStatus(status: Status, viewerId: string): Status {
    const decorated = { ...status, user: this.toStatusUserSummary(status.userId), hasViewed: (this.statusViews.get(status.id) || []).some((view) => view.viewerId === viewerId), viewerReaction: (this.statusReactions.get(status.id) || []).find((reaction) => reaction.userId === viewerId)?.reaction, viewsCount: (this.statusViews.get(status.id) || []).length, reactionsCount: (this.statusReactions.get(status.id) || []).length };
    if (status.userId !== viewerId) {
      delete decorated.allowedUserIds;
      delete decorated.excludedUserIds;
    }
    return decorated;
  }

  private toStatusUserSummary(userId: string) {
    const account = this.accounts.get(userId);
    const profile = this.profiles.get(userId);
    return { id: userId, handle: profile?.handle || account?.handle || 'user', displayName: profile?.fullName || account?.handle || 'User', avatarUrl: profile?.avatarUrl };
  }

  // Step 20 Methods: Server-authoritative voice rooms layered beside Step 12 calls
  public createVoiceRoom(ownerId: string, dto: CreateVoiceRoomDTO): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const account = this.accounts.get(ownerId);
    const conversation = this.conversations.get(dto.conversationId);
    if (!account || account.status !== AccountStatus.ACTIVE) return { success: false, error: 'Owner account is not active', statusCode: 403 };
    if (!conversation || conversation.type !== ConversationType.GROUP || conversation.status === 'disbanded') return { success: false, error: 'An active group conversation is required', statusCode: 400 };
    if (!this.isConversationMember(dto.conversationId, ownerId)) return { success: false, error: 'Room owner must belong to the group', statusCode: 403 };
    const now = new Date().toISOString();
    const room: VoiceRoom = { id: `room_${CryptoService.generateUUID()}`, conversationId: dto.conversationId, ownerId, title: dto.title?.trim() || undefined, type: dto.type, status: 'created', createdAt: now, participants: [] };
    this.voiceRooms.set(room.id, room);
    this.voiceRoomParticipants.set(room.id, new Map());
    return { success: true, room: this.cloneVoiceRoom(room), statusCode: 201 };
  }

  public getVoiceRoom(roomId: string, userId?: string): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const room = this.voiceRooms.get(roomId);
    if (!room) return { success: false, error: 'Voice room not found', statusCode: 404 };
    if (userId && !this.canAccessVoiceRoom(room, userId)) return { success: false, error: 'Not authorized to access this voice room', statusCode: 403 };
    return { success: true, room: this.cloneVoiceRoom(room), statusCode: 200 };
  }

  public joinVoiceRoom(roomId: string, userId: string, dto: JoinVoiceRoomDTO): { success: boolean; room?: VoiceRoom; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const room = this.voiceRooms.get(roomId);
    if (!room) return { success: false, error: 'Voice room not found', statusCode: 404 };
    if (room.status === 'ended') return { success: false, error: 'Voice room has ended', statusCode: 410 };
    if (!dto.deviceId) return { success: false, error: 'Authenticated deviceId is required', statusCode: 400 };
    if (!this.accounts.get(userId) || !this.isConversationMember(room.conversationId, userId)) return { success: false, error: 'Active group membership is required', statusCode: 403 };
    if (this.isBlockedBidirectional(room.ownerId, userId)) return { success: false, error: 'Room access is unavailable due to blocking restrictions', statusCode: 403 };
    const participants = this.voiceRoomParticipants.get(roomId)!;
    const existing = participants.get(userId);
    if (existing?.state === 'removed') return { success: false, error: 'Participant was removed from this room', statusCode: 403 };
    const now = new Date().toISOString();
    const participant: VoiceRoomParticipant = existing || { roomId, userId, role: userId === room.ownerId ? 'host' : 'participant', state: 'active', deviceIds: [], sessionIds: [], isMuted: false, isVideoOff: room.type === 'voice', joinedAt: now };
    if (!participant.deviceIds.includes(dto.deviceId)) participant.deviceIds.push(dto.deviceId);
    if (dto.sessionId && !participant.sessionIds.includes(dto.sessionId)) participant.sessionIds.push(dto.sessionId);
    participant.state = 'active';
    participant.leftAt = undefined;
    participants.set(userId, participant);
    if (room.status === 'created') { room.status = 'active'; room.startedAt = now; }
    room.participants = [...participants.values()];
    return { success: true, room: this.cloneVoiceRoom(room), participant: { ...participant, deviceIds: [...participant.deviceIds], sessionIds: [...participant.sessionIds] }, statusCode: existing ? 200 : 201 };
  }

  public leaveVoiceRoom(roomId: string, userId: string, deviceId: string): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const room = this.voiceRooms.get(roomId);
    const participant = this.voiceRoomParticipants.get(roomId)?.get(userId);
    if (!room || !participant) return { success: false, error: 'Voice room participant not found', statusCode: 404 };
    if (!participant.deviceIds.includes(deviceId)) return { success: false, error: 'Device is not joined to this room', statusCode: 403 };
    participant.deviceIds = participant.deviceIds.filter((id) => id !== deviceId);
    if (participant.deviceIds.length === 0) { participant.state = 'left'; participant.leftAt = new Date().toISOString(); }
    room.participants = [...this.voiceRoomParticipants.get(roomId)!.values()];
    return { success: true, room: this.cloneVoiceRoom(room), statusCode: 200 };
  }

  public disconnectVoiceRoomDevice(roomId: string, userId: string, deviceId: string): void {
    const participant = this.voiceRoomParticipants.get(roomId)?.get(userId);
    if (participant?.deviceIds.includes(deviceId)) void this.leaveVoiceRoom(roomId, userId, deviceId);
  }

  public updateVoiceRoomMedia(userId: string, dto: VoiceRoomMediaDTO): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const participant = this.voiceRoomParticipants.get(dto.roomId)?.get(userId);
    if (!participant || participant.state !== 'active') return { success: false, error: 'Active room participation is required', statusCode: 403 };
    if (dto.isMuted !== undefined) participant.isMuted = dto.isMuted;
    if (dto.isVideoOff !== undefined) participant.isVideoOff = dto.isVideoOff;
    return { success: true, participant: { ...participant, deviceIds: [...participant.deviceIds], sessionIds: [...participant.sessionIds] }, statusCode: 200 };
  }

  public muteVoiceRoomParticipant(actorId: string, roomId: string, targetUserId: string, isMuted: boolean): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const auth = this.voiceRoomCommandAuthorization(actorId, roomId, targetUserId);
    if (!auth.success || !auth.actor || !auth.target) return auth;
    if (auth.actor.role === 'participant' && actorId !== targetUserId) return { success: false, error: 'Only hosts and moderators may mute other participants', statusCode: 403 };
    auth.target.isMuted = isMuted;
    return { success: true, participant: { ...auth.target, deviceIds: [...auth.target.deviceIds], sessionIds: [...auth.target.sessionIds] }, statusCode: 200 };
  }

  public removeVoiceRoomParticipant(actorId: string, roomId: string, targetUserId: string): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const auth = this.voiceRoomCommandAuthorization(actorId, roomId, targetUserId);
    if (!auth.success || !auth.actor || !auth.target) return auth;
    if (auth.actor.role === 'participant') return { success: false, error: 'Only hosts and moderators may remove participants', statusCode: 403 };
    if (auth.target.role === 'host' || (auth.actor.role === 'moderator' && auth.target.role === 'moderator')) return { success: false, error: 'Insufficient room authority', statusCode: 403 };
    auth.target.state = 'removed'; auth.target.deviceIds = []; auth.target.sessionIds = []; auth.target.leftAt = new Date().toISOString();
    return { success: true, participant: { ...auth.target, deviceIds: [], sessionIds: [] }, statusCode: 200 };
  }

  public assignVoiceRoomModerator(ownerId: string, roomId: string, targetUserId: string): { success: boolean; participant?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const room = this.voiceRooms.get(roomId);
    const target = this.voiceRoomParticipants.get(roomId)?.get(targetUserId);
    if (!room || !target) return { success: false, error: 'Room participant not found', statusCode: 404 };
    if (room.ownerId !== ownerId) return { success: false, error: 'Only the room host may manage moderators', statusCode: 403 };
    if (target.state !== 'active' || target.role === 'host') return { success: false, error: 'Active non-host participant required', statusCode: 400 };
    target.role = 'moderator';
    return { success: true, participant: { ...target, deviceIds: [...target.deviceIds], sessionIds: [...target.sessionIds] }, statusCode: 200 };
  }

  public endVoiceRoom(ownerId: string, roomId: string): { success: boolean; room?: VoiceRoom; error?: string; statusCode?: number } {
    const room = this.voiceRooms.get(roomId);
    if (!room) return { success: false, error: 'Voice room not found', statusCode: 404 };
    if (room.ownerId !== ownerId) return { success: false, error: 'Only the room host may end the room', statusCode: 403 };
    if (room.status === 'ended') return { success: false, error: 'Voice room has already ended', statusCode: 409 };
    const now = new Date().toISOString(); room.status = 'ended'; room.endedAt = now;
    for (const participant of this.voiceRoomParticipants.get(roomId)!.values()) { participant.state = participant.state === 'removed' ? 'removed' : 'left'; participant.deviceIds = []; participant.sessionIds = []; participant.leftAt = participant.leftAt || now; }
    room.participants = [...this.voiceRoomParticipants.get(roomId)!.values()];
    return { success: true, room: this.cloneVoiceRoom(room), statusCode: 200 };
  }

  private canAccessVoiceRoom(room: VoiceRoom, userId: string): boolean {
    return !!this.accounts.get(userId) && this.isConversationMember(room.conversationId, userId) && !this.isBlockedBidirectional(room.ownerId, userId);
  }

  private voiceRoomCommandAuthorization(actorId: string, roomId: string, targetUserId: string): { success: boolean; actor?: VoiceRoomParticipant; target?: VoiceRoomParticipant; error?: string; statusCode?: number } {
    const participants = this.voiceRoomParticipants.get(roomId);
    const actor = participants?.get(actorId); const target = participants?.get(targetUserId);
    if (!actor || actor.state !== 'active') return { success: false, error: 'Active actor participation is required', statusCode: 403 };
    if (!target || target.state !== 'active') return { success: false, error: 'Active target participation is required', statusCode: 404 };
    return { success: true, actor, target, statusCode: 200 };
  }

  private cloneVoiceRoom(room: VoiceRoom): VoiceRoom {
    return { ...room, participants: room.participants.map((participant) => ({ ...participant, deviceIds: [...participant.deviceIds], sessionIds: [...participant.sessionIds] })) };
  }

  // Step 21 Methods: Conversation-scoped, latest-point-only live location.
  public startLiveLocation(ownerId: string, dto: StartLiveLocationDTO): { success: boolean; session?: LiveLocationSession; error?: string; statusCode?: number } {
    if (!this.isConversationMember(dto.conversationId, ownerId)) return { success: false, error: 'Active conversation membership is required', statusCode: 403 };
    if (!this.validateLiveLocation(dto.initialLocation.latitude, dto.initialLocation.longitude, dto.initialLocation.accuracy)) return { success: false, error: 'Invalid location coordinates', statusCode: 400 };
    const durationMinutes = Math.min(Math.max(Math.floor(dto.durationMinutes || 30), 1), 120);
    const existing = [...this.liveLocationSessions.values()].find((session) => session.conversationId === dto.conversationId && session.ownerId === ownerId && session.state === 'active');
    if (existing) return { success: false, error: 'An active live-location share already exists', statusCode: 409 };
    const now = new Date().toISOString();
    const session: LiveLocationSession = { id: `location_${CryptoService.generateUUID()}`, conversationId: dto.conversationId, ownerId, state: 'active', startedAt: now, expiresAt: new Date(Date.now() + durationMinutes * 60000).toISOString(), createdAt: now, updatedAt: now, latestLocation: { ...dto.initialLocation, recordedAt: now } };
    this.liveLocationSessions.set(session.id, session);
    this.liveLocationLastUpdateAt.set(session.id, Date.now());
    return { success: true, session: this.cloneLiveLocation(session), statusCode: 201 };
  }

  public getLiveLocation(sessionId: string, viewerId: string): { success: boolean; session?: LiveLocationSession; error?: string; statusCode?: number } {
    const session = this.liveLocationSessions.get(sessionId);
    if (!session) return { success: false, error: 'Live-location session not found', statusCode: 404 };
    this.refreshLiveLocationExpiry(session);
    if (session.state !== 'active') return { success: false, error: 'Live-location session is no longer active', statusCode: 410 };
    if (!this.canAccessLiveLocation(session, viewerId)) return { success: false, error: 'Not authorized to view this live location', statusCode: 403 };
    return { success: true, session: this.cloneLiveLocation(session), statusCode: 200 };
  }

  public updateLiveLocation(ownerId: string, dto: UpdateLiveLocationDTO): { success: boolean; session?: LiveLocationSession; error?: string; statusCode?: number } {
    const session = this.liveLocationSessions.get(dto.sessionId);
    if (!session) return { success: false, error: 'Live-location session not found', statusCode: 404 };
    this.refreshLiveLocationExpiry(session);
    if (session.ownerId !== ownerId) return { success: false, error: 'Only the location owner may update it', statusCode: 403 };
    if (session.state !== 'active') return { success: false, error: 'Live-location session is no longer active', statusCode: 410 };
    if (!this.validateLiveLocation(dto.location.latitude, dto.location.longitude, dto.location.accuracy)) return { success: false, error: 'Invalid location coordinates', statusCode: 400 };
    const nowMs = Date.now();
    if (nowMs - (this.liveLocationLastUpdateAt.get(session.id) || 0) < 5000) return { success: false, error: 'Location updates are temporarily rate limited', statusCode: 429 };
    const now = new Date(nowMs).toISOString();
    session.latestLocation = { ...dto.location, recordedAt: now };
    session.updatedAt = now;
    this.liveLocationLastUpdateAt.set(session.id, nowMs);
    return { success: true, session: this.cloneLiveLocation(session), statusCode: 200 };
  }

  public endLiveLocation(ownerId: string, sessionId: string): { success: boolean; session?: LiveLocationSession; error?: string; statusCode?: number } {
    const session = this.liveLocationSessions.get(sessionId);
    if (!session) return { success: false, error: 'Live-location session not found', statusCode: 404 };
    if (session.ownerId !== ownerId) return { success: false, error: 'Only the location owner may end it', statusCode: 403 };
    if (session.state !== 'active') return { success: false, error: 'Live-location session is no longer active', statusCode: 409 };
    const now = new Date().toISOString(); session.state = 'ended'; session.endedAt = now; session.updatedAt = now;
    return { success: true, session: this.cloneLiveLocation(session), statusCode: 200 };
  }

  public expireLiveLocations(): string[] {
    const expired: string[] = [];
    for (const session of this.liveLocationSessions.values()) if (this.refreshLiveLocationExpiry(session)) expired.push(session.id);
    return expired;
  }

  public getLiveLocationSessionForEvent(sessionId: string): LiveLocationSession | undefined {
    const session = this.liveLocationSessions.get(sessionId);
    return session ? this.cloneLiveLocation(session) : undefined;
  }

  private refreshLiveLocationExpiry(session: LiveLocationSession): boolean {
    if (session.state !== 'active' || Date.now() < new Date(session.expiresAt).getTime()) return false;
    session.state = 'expired'; session.updatedAt = new Date().toISOString(); return true;
  }

  private canAccessLiveLocation(session: LiveLocationSession, viewerId: string): boolean {
    if (!this.isConversationMember(session.conversationId, viewerId)) return false;
    if (viewerId === session.ownerId) return true;
    return !this.isBlockedBidirectional(session.ownerId, viewerId);
  }

  private validateLiveLocation(latitude: number, longitude: number, accuracy?: number): boolean {
    return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 && (accuracy === undefined || (Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100000));
  }

  private cloneLiveLocation(session: LiveLocationSession): LiveLocationSession {
    return { ...session, latestLocation: session.latestLocation ? { ...session.latestLocation } : undefined };
  }

  public attachLinkPreview(conversationId: string, messageId: string, senderId: string, linkPreview: import('../../../../../packages/shared-types/src/index.ts').LinkPreview): { success: boolean; message?: Message; error?: string; statusCode?: number } {
    if (!this.isConversationMember(conversationId, senderId)) return { success: false, error: 'Conversation membership required', statusCode: 403 };
    const message = this.messages.get(messageId);
    if (!message || message.conversationId !== conversationId || message.senderId !== senderId) return { success: false, error: 'Message not found', statusCode: 404 };
    message.linkPreview = { ...linkPreview };
    message.updatedAt = new Date().toISOString();
    return { success: true, message: { ...message, linkPreview: { ...linkPreview } }, statusCode: 200 };
  }

  // Step 12 Methods: Voice & Video Calling Foundation
  // ============================================================================

  /**
   * Authoritatively initiates a call session between caller and recipient
   */
  public createCallSession(
    callerId: string,
    recipientId: string,
    type: CallType,
    conversationId?: string
  ): { success: boolean; call?: CallSession; error?: string; statusCode?: number } {
    if (!callerId || !recipientId) {
      return { success: false, error: 'Caller and recipient IDs are required', statusCode: 400 };
    }

    if (callerId === recipientId) {
      return { success: false, error: 'Cannot initiate a call with yourself', statusCode: 400 };
    }

    const callerAcc = this.accounts.get(callerId);
    if (!callerAcc || callerAcc.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Caller account not found or not active', statusCode: 403 };
    }

    const recipientAcc = this.accounts.get(recipientId);
    if (!recipientAcc || recipientAcc.status !== AccountStatus.ACTIVE) {
      return { success: false, error: 'Recipient account not found or not active', statusCode: 404 };
    }

    // Bidirectional blocking shield: neither party can call if blocked
    if (this.isBlockedBidirectional(callerId, recipientId)) {
      return { success: false, error: 'Cannot call user: relationship blocked', statusCode: 403 };
    }

    // Busy check for caller: cannot start a new call if caller already in active call
    const activeCallerCall = this.getActiveCallForUser(callerId);
    if (activeCallerCall) {
      return { success: false, error: 'Caller is already in an active call', statusCode: 409 };
    }

    // Verify or find direct conversation
    let targetConvId = conversationId;
    if (!targetConvId) {
      const directConv = this.getOrCreateDirectConversation(callerId, recipientId);
      if (!directConv.conversation) {
        return { success: false, error: 'Could not create or find direct conversation', statusCode: 500 };
      }
      targetConvId = directConv.conversation.id;
    } else {
      const conv = this.conversations.get(targetConvId);
      if (!conv) {
        return { success: false, error: 'Conversation not found', statusCode: 404 };
      }
      const callerIsMember = this.isConversationMember(targetConvId, callerId);
      const recipientIsMember = this.isConversationMember(targetConvId, recipientId);
      if (!callerIsMember || !recipientIsMember) {
        return { success: false, error: 'Both call participants must belong to this conversation', statusCode: 403 };
      }
    }

    const callerProfile = this.profiles.get(callerId);
    const recipientProfile = this.profiles.get(recipientId);

    const callId = `call_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    const newCall: CallSession = {
      id: callId,
      conversationId: targetConvId,
      callerId,
      recipientId,
      caller: {
        id: callerAcc.id,
        handle: callerAcc.handle,
        displayName: callerProfile?.fullName || callerAcc.handle,
        avatarUrl: callerProfile?.avatarUrl,
      },
      recipient: {
        id: recipientAcc.id,
        handle: recipientAcc.handle,
        displayName: recipientProfile?.fullName || recipientAcc.handle,
        avatarUrl: recipientProfile?.avatarUrl,
      },
      type,
      status: CallStatus.INITIATING,
      durationSeconds: 0,
      createdAt: now,
      updatedAt: now,
    };

    // Store call session
    this.callSessions.set(callId, newCall);

    // Track calls by user
    if (!this.userCalls.has(callerId)) this.userCalls.set(callerId, new Set());
    if (!this.userCalls.has(recipientId)) this.userCalls.set(recipientId, new Set());
    this.userCalls.get(callerId)!.add(callId);
    this.userCalls.get(recipientId)!.add(callId);

    // Track participants
    const participantsMap = new Map<string, CallParticipant>();
    participantsMap.set(callerId, {
      userId: callerId,
      role: 'caller',
      isMuted: false,
      isVideoOff: type === CallType.AUDIO,
      joinedAt: now,
    });
    participantsMap.set(recipientId, {
      userId: recipientId,
      role: 'callee',
      isMuted: false,
      isVideoOff: type === CallType.AUDIO,
    });
    this.callParticipants.set(callId, participantsMap);

    return { success: true, call: newCall, statusCode: 201 };
  }

  /**
   * Retrieves a call session by ID with Anti-IDOR participant validation
   */
  public getCallSession(
    callId: string,
    requestingUserId?: string
  ): { success: boolean; call?: CallSession; error?: string; statusCode?: number } {
    const call = this.callSessions.get(callId);
    if (!call) {
      return { success: false, error: 'Call session not found', statusCode: 404 };
    }

    if (requestingUserId) {
      const user = this.accounts.get(requestingUserId);
      const isAdmin = user && (user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN);
      if (call.callerId !== requestingUserId && call.recipientId !== requestingUserId && !isAdmin) {
        return { success: false, error: 'Not authorized to access this call session', statusCode: 403 };
      }
    }

    return { success: true, call: { ...call } };
  }

  /**
   * Checks if user has an active call session
   */
  public getActiveCallForUser(userId: string): CallSession | undefined {
    const userCallIds = this.userCalls.get(userId);
    if (!userCallIds) return undefined;

    const activeStatuses = new Set([
      CallStatus.INITIATING,
      CallStatus.RINGING,
      CallStatus.ACCEPTED,
      CallStatus.CONNECTING,
      CallStatus.CONNECTED,
    ]);

    for (const callId of userCallIds) {
      const call = this.callSessions.get(callId);
      if (call && activeStatuses.has(call.status)) {
        return { ...call };
      }
    }
    return undefined;
  }

  /**
   * Authoritatively transitions call state with state machine enforcement
   */
  public updateCallStatus(
    callId: string,
    requestingUserId: string,
    newStatus: CallStatus,
    options?: {
      reason?: CallEndReason;
      failureReason?: string;
      answeredAt?: string;
      endedAt?: string;
      durationSeconds?: number;
    }
  ): { success: boolean; call?: CallSession; error?: string; statusCode?: number } {
    const call = this.callSessions.get(callId);
    if (!call) {
      return { success: false, error: 'Call session not found', statusCode: 404 };
    }

    // Authorization: only caller, recipient, or admin
    const isCaller = call.callerId === requestingUserId;
    const isRecipient = call.recipientId === requestingUserId;
    const user = this.accounts.get(requestingUserId);
    const isAdmin = user && (user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN);

    if (!isCaller && !isRecipient && !isAdmin) {
      return { success: false, error: 'Not authorized to update this call session', statusCode: 403 };
    }

    const currentStatus = call.status;

    // Terminal statuses cannot transition further
    const terminalStatuses = new Set([
      CallStatus.ENDED,
      CallStatus.DECLINED,
      CallStatus.MISSED,
      CallStatus.BUSY,
      CallStatus.CANCELLED,
      CallStatus.FAILED,
      CallStatus.TIMEOUT,
    ]);

    if (terminalStatuses.has(currentStatus)) {
      return { success: false, error: `Cannot transition call from terminal state: ${currentStatus}`, statusCode: 400 };
    }

    // State machine definition
    const validTransitions: Record<CallStatus, Set<CallStatus>> = {
      [CallStatus.IDLE]: new Set([CallStatus.INITIATING]),
      [CallStatus.INITIATING]: new Set([
        CallStatus.RINGING,
        CallStatus.ACCEPTED,
        CallStatus.DECLINED,
        CallStatus.CANCELLED,
        CallStatus.BUSY,
        CallStatus.TIMEOUT,
        CallStatus.FAILED,
        CallStatus.ENDED,
      ]),
      [CallStatus.RINGING]: new Set([
        CallStatus.ACCEPTED,
        CallStatus.DECLINED,
        CallStatus.CANCELLED,
        CallStatus.BUSY,
        CallStatus.TIMEOUT,
        CallStatus.FAILED,
        CallStatus.ENDED,
      ]),
      [CallStatus.ACCEPTED]: new Set([
        CallStatus.CONNECTING,
        CallStatus.CONNECTED,
        CallStatus.FAILED,
        CallStatus.ENDED,
      ]),
      [CallStatus.CONNECTING]: new Set([
        CallStatus.CONNECTED,
        CallStatus.FAILED,
        CallStatus.ENDED,
      ]),
      [CallStatus.CONNECTED]: new Set([
        CallStatus.ENDED,
        CallStatus.FAILED,
      ]),
      [CallStatus.ENDED]: new Set(),
      [CallStatus.DECLINED]: new Set(),
      [CallStatus.MISSED]: new Set(),
      [CallStatus.BUSY]: new Set(),
      [CallStatus.CANCELLED]: new Set(),
      [CallStatus.FAILED]: new Set(),
      [CallStatus.TIMEOUT]: new Set(),
    };

    const allowed = validTransitions[currentStatus];
    if (!allowed || !allowed.has(newStatus)) {
      return {
        success: false,
        error: `Invalid call transition from ${currentStatus} to ${newStatus}`,
        statusCode: 400,
      };
    }

    const now = new Date().toISOString();
    call.status = newStatus;
    call.updatedAt = now;

    if (newStatus === CallStatus.CONNECTED) {
      call.answeredAt = options?.answeredAt || now;
      if (!call.startedAt) call.startedAt = call.answeredAt;
      const participants = this.callParticipants.get(callId);
      if (participants) {
        for (const p of participants.values()) {
          if (!p.joinedAt) p.joinedAt = now;
        }
      }
    }

    if (terminalStatuses.has(newStatus)) {
      call.endedAt = options?.endedAt || now;
      if (call.answeredAt) {
        const startMs = new Date(call.answeredAt).getTime();
        const endMs = new Date(call.endedAt).getTime();
        call.durationSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000));
      } else {
        call.durationSeconds = 0;
      }
      call.endedReason = options?.reason || this.getDefaultEndReasonForStatus(newStatus);
      if (options?.failureReason) {
        call.failureReason = options.failureReason;
      }

      const participants = this.callParticipants.get(callId);
      if (participants) {
        for (const p of participants.values()) {
          if (!p.leftAt) p.leftAt = now;
        }
      }
    }

    this.callSessions.set(callId, call);
    return { success: true, call: { ...call } };
  }

  private getDefaultEndReasonForStatus(status: CallStatus): CallEndReason {
    switch (status) {
      case CallStatus.DECLINED:
        return CallEndReason.DECLINED;
      case CallStatus.MISSED:
        return CallEndReason.MISSED;
      case CallStatus.BUSY:
        return CallEndReason.BUSY;
      case CallStatus.CANCELLED:
        return CallEndReason.CANCELLED;
      case CallStatus.TIMEOUT:
        return CallEndReason.TIMEOUT;
      case CallStatus.FAILED:
        return CallEndReason.FAILED;
      default:
        return CallEndReason.NORMAL;
    }
  }

  /**
   * Updates media state (mute, video disabled) for a call participant
   */
  public updateCallMediaState(
    callId: string,
    userId: string,
    isMuted?: boolean,
    isVideoOff?: boolean
  ): { success: boolean; error?: string; statusCode?: number } {
    const call = this.callSessions.get(callId);
    if (!call) {
      return { success: false, error: 'Call session not found', statusCode: 404 };
    }
    const participants = this.callParticipants.get(callId);
    if (!participants || !participants.has(userId)) {
      return { success: false, error: 'Participant not found in call session', statusCode: 404 };
    }
    const participant = participants.get(userId)!;
    if (isMuted !== undefined) participant.isMuted = isMuted;
    if (isVideoOff !== undefined) participant.isVideoOff = isVideoOff;

    return { success: true };
  }

  /**
   * Returns paginated call history for a user
   */
  public getCallHistory(
    userId: string,
    options?: CallHistoryQueryDTO
  ): { success: boolean; calls: CallHistoryItem[]; total: number; statusCode?: number } {
    const userCallIds = this.userCalls.get(userId);
    if (!userCallIds || userCallIds.size === 0) {
      return { success: true, calls: [], total: 0 };
    }

    const items: CallHistoryItem[] = [];

    for (const callId of userCallIds) {
      const call = this.callSessions.get(callId);
      if (!call) continue;

      if (options?.type && call.type !== options.type) continue;
      if (options?.status && call.status !== options.status) continue;

      const isCaller = call.callerId === userId;
      const peerId = isCaller ? call.recipientId : call.callerId;
      const peerAcc = this.accounts.get(peerId);
      const peerProf = this.profiles.get(peerId);

      const peer = {
        id: peerId,
        handle: peerAcc?.handle || 'unknown',
        displayName: peerProf?.fullName || peerAcc?.handle || 'Unknown User',
        avatarUrl: peerProf?.avatarUrl,
      };

      items.push({
        id: call.id,
        conversationId: call.conversationId,
        direction: isCaller ? 'outgoing' : 'incoming',
        type: call.type,
        status: call.status,
        durationSeconds: call.durationSeconds,
        peer,
        startedAt: call.startedAt,
        answeredAt: call.answeredAt,
        endedAt: call.endedAt,
        createdAt: call.createdAt,
        endedReason: call.endedReason,
      });
    }

    // Sort descending by createdAt
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = items.length;
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;
    const paginated = items.slice(offset, offset + limit);

    return { success: true, calls: paginated, total };
  }

  /**
   * Seeds demo call records
   */
  private seedInitialCalls(
    aminaId: string,
    adminId: string,
    modId: string,
    zainabId: string
  ): void {
    const now = Date.now();
    const minAgo = (mins: number) => new Date(now - mins * 60 * 1000).toISOString();
    const hourAgo = (hours: number) => new Date(now - hours * 3600 * 1000).toISOString();
    const dayAgo = (days: number) => new Date(now - days * 86400 * 1000).toISOString();

    const aminaAcc = this.accounts.get(aminaId);
    const adminAcc = this.accounts.get(adminId);
    const modAcc = this.accounts.get(modId);
    const zainabAcc = this.accounts.get(zainabId);

    const aminaProf = this.profiles.get(aminaId);
    const adminProf = this.profiles.get(adminId);
    const modProf = this.profiles.get(modId);
    const zainabProf = this.profiles.get(zainabId);

    const callsToSeed: CallSession[] = [
      // 1. Incoming Voice Call from Abubakar (Admin) to Amina (Ended, duration 145s)
      {
        id: 'call_demo_001',
        conversationId: 'conv_amina_abubakar_001',
        callerId: adminId,
        recipientId: aminaId,
        caller: {
          id: adminId,
          handle: adminAcc?.handle || 'abubakar_sadiq',
          displayName: adminProf?.fullName || 'Abubakar Sadiq',
          avatarUrl: adminProf?.avatarUrl,
        },
        recipient: {
          id: aminaId,
          handle: aminaAcc?.handle || 'amina_bello',
          displayName: aminaProf?.fullName || 'Dr. Amina Bello',
          avatarUrl: aminaProf?.avatarUrl,
        },
        type: CallType.AUDIO,
        status: CallStatus.ENDED,
        startedAt: hourAgo(2),
        answeredAt: hourAgo(2),
        endedAt: new Date(new Date(hourAgo(2)).getTime() + 145000).toISOString(),
        durationSeconds: 145,
        endedReason: CallEndReason.NORMAL,
        createdAt: hourAgo(2),
        updatedAt: new Date(new Date(hourAgo(2)).getTime() + 145000).toISOString(),
      },
      // 2. Outgoing Video Call from Amina to Abubakar (Ended, duration 320s)
      {
        id: 'call_demo_002',
        conversationId: 'conv_amina_abubakar_001',
        callerId: aminaId,
        recipientId: adminId,
        caller: {
          id: aminaId,
          handle: aminaAcc?.handle || 'amina_bello',
          displayName: aminaProf?.fullName || 'Dr. Amina Bello',
          avatarUrl: aminaProf?.avatarUrl,
        },
        recipient: {
          id: adminId,
          handle: adminAcc?.handle || 'abubakar_sadiq',
          displayName: adminProf?.fullName || 'Abubakar Sadiq',
          avatarUrl: adminProf?.avatarUrl,
        },
        type: CallType.VIDEO,
        status: CallStatus.ENDED,
        startedAt: dayAgo(1),
        answeredAt: dayAgo(1),
        endedAt: new Date(new Date(dayAgo(1)).getTime() + 320000).toISOString(),
        durationSeconds: 320,
        endedReason: CallEndReason.NORMAL,
        createdAt: dayAgo(1),
        updatedAt: new Date(new Date(dayAgo(1)).getTime() + 320000).toISOString(),
      },
      // 3. Missed Voice Call from Zainab to Amina
      {
        id: 'call_demo_003',
        conversationId: 'conv_amina_zainab_001',
        callerId: zainabId,
        recipientId: aminaId,
        caller: {
          id: zainabId,
          handle: zainabAcc?.handle || 'zainab_kano',
          displayName: zainabProf?.fullName || 'Zainab Ahmed',
          avatarUrl: zainabProf?.avatarUrl,
        },
        recipient: {
          id: aminaId,
          handle: aminaAcc?.handle || 'amina_bello',
          displayName: aminaProf?.fullName || 'Dr. Amina Bello',
          avatarUrl: aminaProf?.avatarUrl,
        },
        type: CallType.AUDIO,
        status: CallStatus.MISSED,
        durationSeconds: 0,
        endedReason: CallEndReason.MISSED,
        createdAt: dayAgo(2),
        updatedAt: dayAgo(2),
      },
      // 4. Declined Voice Call from Amina to Fatima Mod
      {
        id: 'call_demo_004',
        conversationId: 'conv_amina_fatima_001',
        callerId: aminaId,
        recipientId: modId,
        caller: {
          id: aminaId,
          handle: aminaAcc?.handle || 'amina_bello',
          displayName: aminaProf?.fullName || 'Dr. Amina Bello',
          avatarUrl: aminaProf?.avatarUrl,
        },
        recipient: {
          id: modId,
          handle: modAcc?.handle || 'fatima_mod',
          displayName: modProf?.fullName || 'Fatima Kabir',
          avatarUrl: modProf?.avatarUrl,
        },
        type: CallType.AUDIO,
        status: CallStatus.DECLINED,
        durationSeconds: 0,
        endedReason: CallEndReason.DECLINED,
        createdAt: dayAgo(3),
        updatedAt: dayAgo(3),
      },
    ];

    for (const call of callsToSeed) {
      this.callSessions.set(call.id, call);
      if (!this.userCalls.has(call.callerId)) this.userCalls.set(call.callerId, new Set());
      if (!this.userCalls.has(call.recipientId)) this.userCalls.set(call.recipientId, new Set());
      this.userCalls.get(call.callerId)!.add(call.id);
      this.userCalls.get(call.recipientId)!.add(call.id);
    }
  }

  /**
   * Clears in-memory data (useful for test isolation)
   */
  public resetForTesting(): void {
    this.accounts.clear();
    this.profiles.clear();
    this.sessions.clear();
    this.accountSettings.clear();
    this.deactivations.clear();
    this.deletionRequests.clear();
    this.relationships.clear();
    this.pairToRelationshipId.clear();
    this.blocks.clear();
    this.reports.clear();
    this.conversations.clear();
    this.directKeyToConversationId.clear();
    this.conversationMembers.clear();
    this.messages.clear();
    this.conversationMessages.clear();
    this.idempotencyMap.clear();
    this.attachments.clear();
    this.messageAttachments.clear();
    this.messageReactions.clear();
    this.notifications.clear();
    this.userNotifications.clear();
    this.notificationPreferences.clear();
    this.deviceTokens.clear();
    this.userDeviceTokens.clear();
    this.callSessions.clear();
    this.callParticipants.clear();
    this.userCalls.clear();
    this.voiceRooms.clear();
    this.voiceRoomParticipants.clear();
    this.liveLocationSessions.clear();
    this.liveLocationLastUpdateAt.clear();
    this.polls.clear();
    this.pollVotes.clear();
    this.disappearingPolicies.clear();
    this.syncSequence = 0;
    this.syncEvents = [];
    this.pinnedMessages.clear();
    this.savedMessages.clear();
    this.broadcastChannels.clear();
    this.channelSubscriptions.clear();
    this.channelPublications.clear();
    this.channelPublicationKeys.clear();
    this.communities.clear();
    this.communityMembers.clear();
    this.communityGroups.clear();
    this.communityGovernanceConfig.clear();
    this.communityModerationRecords.clear();
    this.phoneToId.clear();
    this.handleToId.clear();
    this.emailToId.clear();
    this.seedInitialAccounts();
  }
}


