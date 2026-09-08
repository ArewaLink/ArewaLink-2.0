import { AuthStore } from '../auth/auth.store.ts';
import {
  ContactSummary,
  DiscoverableUser,
  RelationshipStatus,
  ReportCategory,
  UserBlockRecord,
  UserReportRecord,
  UserRelationship,
  PrivacyVisibility,
  PresenceStatus,
} from '../../../../../packages/shared-types/src/index.ts';

export class ContactsService {
  constructor(private store: AuthStore = AuthStore.getInstance()) {}

  /**
   * Searches for discoverable users with strict privacy filtering & shield enforcement
   */
  public searchUsers(
    currentUserId: string,
    query: string,
    limit: number = 20,
    page: number = 1
  ): { users: DiscoverableUser[]; total: number; page: number; limit: number } {
    return this.store.searchDiscoverableUsers(currentUserId, query, limit, page);
  }

  /**
   * Retrieves public profile for a target user with contextual relationship state and privacy masking
   */
  public getUserProfileById(
    currentUserId: string,
    targetUserId: string
  ): { success: boolean; user?: DiscoverableUser; error?: string } {
    if (this.store.isBlockedBidirectional(currentUserId, targetUserId)) {
      return { success: false, error: 'User unavailable due to privacy or block restrictions' };
    }

    const profile = this.store.findProfileByUserId(targetUserId);
    const account = this.store.findAccountById(targetUserId);
    if (!profile || !account) {
      return { success: false, error: 'User profile not found' };
    }

    const callerProfile = this.store.findProfileByUserId(currentUserId);
    const callerAllowsLastSeen = callerProfile?.privacy.lastSeenVisibility !== PrivacyVisibility.NOBODY;
    const relStatus = this.store.getRelationshipStatusForUser(currentUserId, targetUserId);

    let visiblePhone: string | undefined = undefined;
    if (profile.privacy.phoneNumberVisibility === PrivacyVisibility.EVERYONE) {
      visiblePhone = profile.phoneNumber;
    } else if (
      profile.privacy.phoneNumberVisibility === PrivacyVisibility.CONTACTS &&
      relStatus === RelationshipStatus.ACCEPTED
    ) {
      visiblePhone = profile.phoneNumber;
    }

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

    const discoverable: DiscoverableUser = {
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
    };

    return { success: true, user: discoverable };
  }

  /**
   * Returns list of accepted contacts for user
   */
  public getContacts(userId: string): ContactSummary[] {
    return this.store.getUserContacts(userId);
  }

  /**
   * Returns incoming and outgoing pending relationship requests
   */
  public getPendingRequests(userId: string): {
    incoming: ContactSummary[];
    outgoing: ContactSummary[];
  } {
    return this.store.getUserPendingRequests(userId);
  }

  /**
   * Privacy-safe contact matching from device contact candidates.
   */
  public matchContactCandidates(
    currentUserId: string,
    candidates: Array<{ phoneNumber: string; fullName?: string }>
  ): { hasMatch: boolean; matches: Array<{ userId: string; username: string; normalized: string; displayName: string; avatarUrl?: string; bio?: string; statusMessage?: string; isVerified?: boolean }>; ignoredCount: number } {
    return this.store.matchContactCandidates(currentUserId, candidates);
  }

  /**
   * Sends connection invitation request
   */
  public sendConnectionRequest(
    currentUserId: string,
    targetUserId: string
  ): { success: boolean; relationship?: UserRelationship; error?: string } {
    return this.store.createRelationshipRequest(currentUserId, targetUserId);
  }

  /**
   * Accepts incoming connection request
   */
  public acceptConnectionRequest(
    currentUserId: string,
    relationshipId: string
  ): { success: boolean; relationship?: UserRelationship; error?: string } {
    return this.store.acceptRelationship(relationshipId, currentUserId);
  }

  /**
   * Declines incoming connection request
   */
  public declineConnectionRequest(
    currentUserId: string,
    relationshipId: string
  ): { success: boolean; error?: string } {
    return this.store.declineRelationship(relationshipId, currentUserId);
  }

  /**
   * Cancels outgoing connection request
   */
  public cancelConnectionRequest(
    currentUserId: string,
    relationshipId: string
  ): { success: boolean; error?: string } {
    return this.store.cancelRelationship(relationshipId, currentUserId);
  }

  /**
   * Removes contact from user's address book
   */
  public removeContact(
    currentUserId: string,
    targetUserId: string
  ): { success: boolean; error?: string } {
    return this.store.removeRelationship(currentUserId, targetUserId);
  }

  /**
   * Blocks user
   */
  public blockUser(
    currentUserId: string,
    targetUserId: string,
    reason?: string
  ): { success: boolean; blockRecord?: UserBlockRecord; error?: string } {
    return this.store.blockUser(currentUserId, targetUserId, reason);
  }

  /**
   * Unblocks user
   */
  public unblockUser(
    currentUserId: string,
    targetUserId: string
  ): { success: boolean; error?: string } {
    return this.store.unblockUser(currentUserId, targetUserId);
  }

  /**
   * Returns list of users blocked by caller
   */
  public getBlockedUsers(userId: string): UserBlockRecord[] {
    return this.store.getBlockedUsers(userId);
  }

  /**
   * Submits user report for moderation
   */
  public submitReport(
    reporterId: string,
    reportedUserId: string,
    category: ReportCategory,
    explanation?: string
  ): { success: boolean; report?: UserReportRecord; error?: string } {
    return this.store.submitReport(reporterId, reportedUserId, category, explanation);
  }
}
