import { ApiErrorEnvelope, ApiResponseEnvelope, ProfessionalConnection, NetworkingConnectionState, DiscoveryFilters, NetworkingProfileSummary, PaginatedNetworkingResult, ProfileVisibility, ProfessionalProfile, VendorProfile, BusinessProfile, UserRole, RecommendationFilters, NetworkingRecommendation, MatchReasonCode, RecommendationPage, RelationshipStatus } from '../../../../../packages/shared-types/src/index.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { CryptoService } from '../auth/crypto.service.ts';
import { InMemoryNetworkingRepository, NetworkingRepository } from './networking.repository.ts';
import { PostgresNetworkingRepository } from './postgres-networking.repository.ts';
import { ProfileIdentityRepository, InMemoryProfileIdentityRepository } from '../profiles/profile.repository.ts';
import { PostgresProfileIdentityRepository } from '../profiles/postgres-profile.repository.ts';

const VALID_STATES = new Set<NetworkingConnectionState>(['none', 'requested', 'pending', 'connected', 'rejected', 'cancelled', 'removed']);
const IDENTITY_TYPES = new Set(['professional', 'vendor', 'business', 'all']);

export class NetworkingService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private repository: NetworkingRepository = process.env.NETWORKING_REPOSITORY === 'postgres' ? new PostgresNetworkingRepository() : new InMemoryNetworkingRepository(),
    private profileRepository: ProfileIdentityRepository = process.env.PROFILE_REPOSITORY === 'postgres' ? new PostgresProfileIdentityRepository() : new InMemoryProfileIdentityRepository()
  ) {}

  /**
   * Discover discoverable professional identities with filters and relationship context
   */
  async discoverProfiles(
    viewerId: string,
    filters: DiscoveryFilters = {}
  ): Promise<ApiResponseEnvelope<PaginatedNetworkingResult> | ApiErrorEnvelope> {
    try {
      const limit = Math.min(filters.limit || 20, 100);
      const offset = filters.offset || 0;
      const account = this.store.findAccountById(viewerId);
      if (!account) return this.error(401, 'UNAUTHENTICATED', 'Viewer not found.');

      // Gather all discoverable professional identities matching filters
      const results: NetworkingProfileSummary[] = [];
      const seenAccounts = new Set<string>();

      // Discover from all accounts with professional/vendor/business profiles
      const allAccounts = this.store.listAccounts ? this.store.listAccounts() : [];
      
      for (const otherAccount of allAccounts) {
        // Skip self
        if (otherAccount.id === viewerId) continue;
        // Skip blocked
        if (this.store.isBlockedBidirectional(viewerId, otherAccount.id)) continue;
        // Skip already added
        if (seenAccounts.has(otherAccount.id)) continue;

        // Check professional profile
        if (!filters.identityType || filters.identityType === 'professional' || filters.identityType === 'all') {
          const prof = await this.profileRepository.getProfessional(otherAccount.id);
          if (prof && prof.visibility === 'public') {
            if (this.matchesFilters(prof, filters, 'professional')) {
              results.push(this.professionalToSummary(prof, viewerId));
              seenAccounts.add(otherAccount.id);
              continue;
            }
          } else if (prof && prof.visibility === 'contacts') {
            const rel = this.store.getRelationshipStatusForUser(viewerId, otherAccount.id);
            if (rel === 'accepted' && this.matchesFilters(prof, filters, 'professional')) {
              results.push(this.professionalToSummary(prof, viewerId));
              seenAccounts.add(otherAccount.id);
              continue;
            }
          }
        }

        // Check vendor profile
        if (!filters.identityType || filters.identityType === 'vendor' || filters.identityType === 'all') {
          const vendor = await this.profileRepository.getVendor(otherAccount.id);
          if (vendor && vendor.visibility === 'public') {
            if (this.matchesFilters(vendor, filters, 'vendor')) {
              results.push(this.vendorToSummary(vendor, viewerId));
              seenAccounts.add(otherAccount.id);
              continue;
            }
          } else if (vendor && vendor.visibility === 'contacts') {
            const rel = this.store.getRelationshipStatusForUser(viewerId, otherAccount.id);
            if (rel === 'accepted' && this.matchesFilters(vendor, filters, 'vendor')) {
              results.push(this.vendorToSummary(vendor, viewerId));
              seenAccounts.add(otherAccount.id);
              continue;
            }
          }
        }

        // Check business profile
        if (!filters.identityType || filters.identityType === 'business' || filters.identityType === 'all') {
          const business = await this.profileRepository.getBusiness(otherAccount.id);
          if (business && business.visibility === 'public') {
            if (this.matchesFilters(business, filters, 'business')) {
              results.push(this.businessToSummary(business, viewerId));
              seenAccounts.add(otherAccount.id);
            }
          } else if (business && business.visibility === 'contacts') {
            const rel = this.store.getRelationshipStatusForUser(viewerId, otherAccount.id);
            if (rel === 'accepted' && this.matchesFilters(business, filters, 'business')) {
              results.push(this.businessToSummary(business, viewerId));
              seenAccounts.add(otherAccount.id);
            }
          }
        }
      }

      // Sort deterministically
      results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const paginated = results.slice(offset, offset + limit);
      return this.success<PaginatedNetworkingResult>({
        results: paginated,
        total: results.length,
        limit,
        offset
      });
    } catch (err: any) {
      return this.error(500, 'DISCOVERY_ERROR', err.message);
    }
  }

  /**
   * Send a professional networking request
   */
  async sendRequest(
    requesterId: string,
    recipientId: string,
    identityType: string = 'all'
  ): Promise<ApiResponseEnvelope<ProfessionalConnection> | ApiErrorEnvelope> {
    if (requesterId === recipientId) return this.error(400, 'SELF_CONNECTION_NOT_ALLOWED', 'Cannot send request to yourself.');
    if (!IDENTITY_TYPES.has(identityType)) return this.error(400, 'INVALID_IDENTITY_TYPE', 'Invalid identity type.');

    const requester = this.store.findAccountById(requesterId);
    const recipient = this.store.findAccountById(recipientId);
    if (!requester || !recipient) return this.error(404, 'ACCOUNT_NOT_FOUND', 'Requester or recipient not found.');

    if (this.store.isBlockedBidirectional(requesterId, recipientId)) {
      return this.error(403, 'NETWORKING_BLOCKED', 'Cannot send request to blocked user.');
    }

    const existing = await this.repository.getConnectionBetween(requesterId, recipientId, identityType);
    if (existing && (existing.state === 'requested' || existing.state === 'connected')) {
      return this.error(409, 'DUPLICATE_REQUEST', 'Active connection or request already exists.');
    }

    const connection: ProfessionalConnection = {
      id: CryptoService.randomUUID(),
      requesterId,
      recipientId,
      identityType: identityType as any,
      state: 'requested',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const saved = await this.repository.saveConnection(connection);
    return this.success(saved);
  }

  /**
   * Accept a networking request
   */
  async acceptRequest(
    recipientId: string,
    connectionId: string
  ): Promise<ApiResponseEnvelope<ProfessionalConnection> | ApiErrorEnvelope> {
    const conn = await this.repository.getConnection(connectionId);
    if (!conn) return this.error(404, 'CONNECTION_NOT_FOUND', 'Connection not found.');
    if (conn.recipientId !== recipientId) return this.error(403, 'UNAUTHORIZED', 'Only recipient can accept.');
    if (conn.state !== 'requested' && conn.state !== 'pending') {
      return this.error(409, 'INVALID_STATE_TRANSITION', `Cannot accept from state: ${conn.state}`);
    }

    const updated = await this.repository.updateConnectionState(connectionId, 'connected', new Date().toISOString());
    return updated ? this.success(updated) : this.error(500, 'UPDATE_FAILED', 'Failed to update connection.');
  }

  /**
   * Reject a networking request
   */
  async rejectRequest(
    recipientId: string,
    connectionId: string
  ): Promise<ApiResponseEnvelope<{ state: NetworkingConnectionState }> | ApiErrorEnvelope> {
    const conn = await this.repository.getConnection(connectionId);
    if (!conn) return this.error(404, 'CONNECTION_NOT_FOUND', 'Connection not found.');
    if (conn.recipientId !== recipientId) return this.error(403, 'UNAUTHORIZED', 'Only recipient can reject.');
    if (conn.state !== 'requested' && conn.state !== 'pending') {
      return this.error(409, 'INVALID_STATE_TRANSITION', `Cannot reject from state: ${conn.state}`);
    }

    const updated = await this.repository.updateConnectionState(connectionId, 'rejected', new Date().toISOString());
    return updated ? this.success({ state: updated.state }) : this.error(500, 'UPDATE_FAILED', 'Failed to reject.');
  }

  /**
   * Cancel an outgoing request
   */
  async cancelRequest(
    requesterId: string,
    connectionId: string
  ): Promise<ApiResponseEnvelope<{ state: NetworkingConnectionState }> | ApiErrorEnvelope> {
    const conn = await this.repository.getConnection(connectionId);
    if (!conn) return this.error(404, 'CONNECTION_NOT_FOUND', 'Connection not found.');
    if (conn.requesterId !== requesterId) return this.error(403, 'UNAUTHORIZED', 'Only requester can cancel.');
    if (conn.state !== 'requested' && conn.state !== 'pending') {
      return this.error(409, 'INVALID_STATE_TRANSITION', `Cannot cancel from state: ${conn.state}`);
    }

    const updated = await this.repository.updateConnectionState(connectionId, 'cancelled', new Date().toISOString());
    return updated ? this.success({ state: updated.state }) : this.error(500, 'UPDATE_FAILED', 'Failed to cancel.');
  }

  /**
   * Remove an established connection
   */
  async removeConnection(
    userId: string,
    connectionId: string
  ): Promise<ApiResponseEnvelope<{ removed: boolean }> | ApiErrorEnvelope> {
    const conn = await this.repository.getConnection(connectionId);
    if (!conn) return this.error(404, 'CONNECTION_NOT_FOUND', 'Connection not found.');
    if (conn.state !== 'connected') {
      return this.error(409, 'INVALID_STATE_TRANSITION', 'Can only remove established connections.');
    }
    if (conn.requesterId !== userId && conn.recipientId !== userId) {
      return this.error(403, 'UNAUTHORIZED', 'Only connected parties can remove.');
    }

    const deleted = await this.repository.deleteConnection(connectionId);
    return deleted ? this.success({ removed: true }) : this.error(500, 'DELETE_FAILED', 'Failed to remove connection.');
  }

  /**
   * Get incoming requests
   */
  async getIncomingRequests(
    recipientId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<ApiResponseEnvelope<{ requests: ProfessionalConnection[]; total: number }> | ApiErrorEnvelope> {
    const result = await this.repository.getIncomingRequests(recipientId, limit, offset);
    return this.success(result);
  }

  /**
   * Get outgoing requests
   */
  async getOutgoingRequests(
    requesterId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<ApiResponseEnvelope<{ requests: ProfessionalConnection[]; total: number }> | ApiErrorEnvelope> {
    const result = await this.repository.getOutgoingRequests(requesterId, limit, offset);
    return this.success(result);
  }

  /**
   * Get established connections
   */
  async getConnections(
    userId: string,
    limit: number = 20,
    offset: number = 0
  ): Promise<ApiResponseEnvelope<{ connections: ProfessionalConnection[]; total: number }> | ApiErrorEnvelope> {
    const result = await this.repository.getConnections(userId, limit, offset);
    return this.success(result);
  }

  async getRecommendations(
    viewerId: string,
    filters: RecommendationFilters = {}
  ): Promise<ApiResponseEnvelope<RecommendationPage> | ApiErrorEnvelope> {
    try {
      const viewer = this.store.findAccountById(viewerId);
      if (!viewer) return this.error(401, 'UNAUTHENTICATED', 'Viewer not found.');

      const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100);
      const allAccounts = this.store.listAccounts ? this.store.listAccounts() : [];
      const viewerProfileData = await this.getProfileBundle(viewerId);
      const recommendations: NetworkingRecommendation[] = [];

      for (const candidate of allAccounts) {
        if (candidate.id === viewerId) continue;
        if (this.store.isBlockedBidirectional(viewerId, candidate.id)) continue;

        const relationshipStatus = this.store.getRelationshipStatusForUser(viewerId, candidate.id);
        if (relationshipStatus === RelationshipStatus.ACCEPTED || relationshipStatus === RelationshipStatus.PENDING_INCOMING || relationshipStatus === RelationshipStatus.PENDING_OUTGOING) continue;

        const profileEntry = await this.resolveCandidateProfile(candidate.id);
        if (!profileEntry) continue;
        if (filters.identityType && filters.identityType !== 'all' && profileEntry.profileType !== filters.identityType) continue;
        if (profileEntry.visibility === 'private') continue;
        if (profileEntry.visibility === 'contacts') continue;

        if (filters.industry && profileEntry.industry?.toLowerCase() !== filters.industry.toLowerCase()) continue;
        if (filters.occupation && profileEntry.occupation?.toLowerCase() !== filters.occupation.toLowerCase()) continue;
        if (filters.location) {
          const locationText = [profileEntry.location, profileEntry.serviceArea].filter(Boolean).join(' ');
          if (!locationText.toLowerCase().includes(filters.location.toLowerCase())) continue;
        }

        const scoreData = this.calculateRecommendationScore(viewerProfileData, profileEntry);
        if (!scoreData.reasons.length && scoreData.score === 0) {
          continue;
        }

        recommendations.push({
          accountId: candidate.id,
          profileType: profileEntry.profileType,
          displayName: profileEntry.displayName,
          headline: profileEntry.headline,
          description: profileEntry.description,
          company: profileEntry.company,
          occupation: profileEntry.occupation,
          industry: profileEntry.industry,
          category: profileEntry.category,
          location: profileEntry.location,
          serviceArea: profileEntry.serviceArea,
          score: scoreData.score,
          reasons: scoreData.reasons,
          relationshipStatus,
          createdAt: profileEntry.createdAt,
        });
      }

      recommendations.sort((a, b) => b.score - a.score || a.accountId.localeCompare(b.accountId));

      const startIndex = filters.cursor ? recommendations.findIndex((candidate) => candidate.accountId === filters.cursor) + 1 : 0;
      const page = recommendations.slice(startIndex, startIndex + limit);

      return this.success<RecommendationPage>({
        results: page,
        total: recommendations.length,
        limit,
        nextCursor: page.length === limit && startIndex + limit < recommendations.length ? page[page.length - 1].accountId : undefined,
      });
    } catch (err: any) {
      return this.error(500, 'RECOMMENDATION_ERROR', err.message || 'Recommendation generation failed.');
    }
  }

  // Helper methods
  private matchesFilters(profile: any, filters: DiscoveryFilters, type: string): boolean {
    if (filters.query) {
      const q = filters.query.toLowerCase();
      const searchFields = [
        profile.headline,
        profile.displayName,
        profile.businessName,
        profile.company,
        profile.description,
        profile.occupation,
        profile.category
      ];
      if (!searchFields.some(f => f && f.toLowerCase().includes(q))) return false;
    }
    if (filters.industry && profile.industry !== filters.industry) return false;
    if (filters.occupation && profile.occupation !== filters.occupation) return false;
    if (filters.category && profile.category !== filters.category) return false;
    if (filters.location && profile.location !== filters.location) return false;
    if (filters.verificationState && profile.verificationState !== filters.verificationState) return false;
    return true;
  }

  private professionalToSummary(prof: ProfessionalProfile, viewerId: string): NetworkingProfileSummary {
    return {
      accountId: prof.accountId,
      profileType: 'professional',
      displayName: prof.headline || 'Professional',
      headline: prof.headline,
      description: prof.professionalBio,
      company: prof.company,
      occupation: prof.occupation,
      industry: prof.industry,
      skills: prof.skills,
      verificationState: prof.verificationState,
      connectionState: 'none',
      createdAt: prof.createdAt
    };
  }

  private vendorToSummary(vendor: VendorProfile, viewerId: string): NetworkingProfileSummary {
    return {
      accountId: vendor.accountId,
      profileType: 'vendor',
      displayName: vendor.displayName,
      description: vendor.description,
      category: vendor.category,
      verificationState: vendor.verificationState,
      connectionState: 'none',
      createdAt: vendor.createdAt
    };
  }

  private businessToSummary(business: BusinessProfile, viewerId: string): NetworkingProfileSummary {
    return {
      accountId: business.accountId,
      profileType: 'business',
      displayName: business.businessName,
      description: business.description,
      industry: business.industry,
      location: business.location,
      verificationState: business.verificationState,
      connectionState: 'none',
      createdAt: business.createdAt
    };
  }

  private async getProfileBundle(accountId: string): Promise<{ profileType?: string; visibility?: ProfileVisibility; industry?: string; occupation?: string; location?: string; serviceArea?: string; category?: string; headline?: string; displayName?: string; description?: string; company?: string; skills?: string[]; createdAt?: string; } | undefined> {
    const professional = await this.profileRepository.getProfessional(accountId);
    if (professional) return {
      profileType: 'professional',
      visibility: professional.visibility,
      industry: professional.industry,
      occupation: professional.occupation,
      headline: professional.headline,
      description: professional.professionalBio,
      company: professional.company,
      skills: professional.skills,
      createdAt: professional.createdAt,
      displayName: professional.headline || 'Professional Profile',
    };

    const vendor = await this.profileRepository.getVendor(accountId);
    if (vendor) return {
      profileType: 'vendor',
      visibility: vendor.visibility,
      category: vendor.category,
      serviceArea: vendor.serviceArea,
      location: vendor.serviceArea,
      description: vendor.description,
      displayName: vendor.displayName,
      skills: [],
      createdAt: vendor.createdAt,
    };

    const business = await this.profileRepository.getBusiness(accountId);
    if (business) return {
      profileType: 'business',
      visibility: business.visibility,
      industry: business.industry,
      location: business.location,
      description: business.description,
      displayName: business.businessName,
      skills: [],
      createdAt: business.createdAt,
      serviceArea: business.location,
    };

    return undefined;
  }

  private async resolveCandidateProfile(accountId: string): Promise<{ profileType: 'professional' | 'vendor' | 'business'; visibility: ProfileVisibility; industry?: string; occupation?: string; location?: string; serviceArea?: string; category?: string; headline?: string; displayName: string; description?: string; company?: string; skills?: string[]; createdAt: string; } | undefined> {
    const professional = await this.profileRepository.getProfessional(accountId);
    if (professional) {
      return {
        profileType: 'professional',
        visibility: professional.visibility,
        industry: professional.industry,
        occupation: professional.occupation,
        headline: professional.headline,
        description: professional.professionalBio,
        company: professional.company,
        skills: professional.skills,
        displayName: professional.headline || 'Professional Profile',
        createdAt: professional.createdAt,
      };
    }

    const vendor = await this.profileRepository.getVendor(accountId);
    if (vendor) {
      return {
        profileType: 'vendor',
        visibility: vendor.visibility,
        category: vendor.category,
        serviceArea: vendor.serviceArea,
        location: vendor.serviceArea,
        description: vendor.description,
        displayName: vendor.displayName,
        skills: [],
        createdAt: vendor.createdAt,
      };
    }

    const business = await this.profileRepository.getBusiness(accountId);
    if (business) {
      return {
        profileType: 'business',
        visibility: business.visibility,
        industry: business.industry,
        location: business.location,
        serviceArea: business.location,
        description: business.description,
        displayName: business.businessName,
        skills: [],
        createdAt: business.createdAt,
      };
    }

    return undefined;
  }

  private calculateRecommendationScore(
    viewerProfile: { industry?: string; occupation?: string; location?: string; serviceArea?: string; category?: string; displayName?: string; skills?: string[] } | undefined,
    candidate: { profileType: 'professional' | 'vendor' | 'business'; industry?: string; occupation?: string; location?: string; serviceArea?: string; category?: string; displayName?: string; skills?: string[] }
  ): { score: number; reasons: MatchReasonCode[] } {
    const reasons: MatchReasonCode[] = [];
    let score = 0;

    const viewerIndustry = viewerProfile?.industry?.trim().toLowerCase();
    const candidateIndustry = candidate.industry?.trim().toLowerCase();
    if (viewerIndustry && candidateIndustry && viewerIndustry === candidateIndustry) {
      reasons.push('SAME_INDUSTRY');
      score += 30;
    }

    const viewerOccupation = viewerProfile?.occupation?.trim().toLowerCase();
    const candidateOccupation = candidate.occupation?.trim().toLowerCase();
    if (viewerOccupation && candidateOccupation && viewerOccupation === candidateOccupation) {
      reasons.push('SAME_OCCUPATION');
      score += 20;
    }

    const viewerSkills = this.extractSkills(viewerProfile);
    const candidateSkills = this.extractSkills(candidate as any);
    const sharedSkillCount = viewerSkills.filter((skill) => candidateSkills.includes(skill)).length;
    if (sharedSkillCount > 0) {
      reasons.push('SHARED_SKILL');
      score += Math.min(25, sharedSkillCount * 12);
    }

    const viewerLocation = viewerProfile?.location?.trim().toLowerCase();
    const candidateLocation = candidate.location?.trim().toLowerCase();
    if (viewerLocation && candidateLocation && viewerLocation === candidateLocation) {
      reasons.push('SAME_LOCATION');
      score += 10;
    }

    const viewerServiceArea = viewerProfile?.serviceArea?.trim().toLowerCase();
    const candidateServiceArea = candidate.serviceArea?.trim().toLowerCase();
    if (viewerServiceArea && candidateServiceArea && viewerServiceArea === candidateServiceArea) {
      reasons.push('SERVICE_AREA_OVERLAP');
      score += 10;
    }

    if (viewerProfile && ((viewerProfile.industry && candidate.industry) || (viewerProfile.occupation && candidate.occupation))) {
      reasons.push('PROFESSIONAL_RELEVANCE');
      score += 10;
    }

    if (candidate.profileType === 'business' || candidate.profileType === 'vendor') {
      const viewerCategory = (viewerProfile as any)?.category?.trim().toLowerCase();
      const candidateCategory = candidate.category?.trim().toLowerCase();
      if (viewerCategory && candidateCategory && viewerCategory === candidateCategory) {
        reasons.push('BUSINESS_RELEVANCE');
        score += 10;
      }

      const candidateIndustryName = candidate.industry?.trim().toLowerCase();
      if (viewerIndustry && candidateCategory && viewerIndustry === candidateCategory) {
        reasons.push('BUSINESS_RELEVANCE');
        score += 10;
      }

      if (viewerIndustry && candidateIndustryName && viewerIndustry === candidateIndustryName) {
        reasons.push('SAME_INDUSTRY');
        score += 30;
      }
    }

    if (candidate.profileType === 'professional' && viewerOccupation && candidateOccupation) {
      reasons.push('IDENTITY_TYPE_MATCH');
      score += 5;
    }

    return { score: Math.min(100, Math.max(0, score)), reasons: [...new Set(reasons)] as MatchReasonCode[] };
  }

  private extractSkills(profile: { skills?: string[]; occupation?: string; headline?: string; displayName?: string } | undefined): string[] {
    const values = profile?.skills ?? [];
    return values
      .map((skill) => String(skill).trim().toLowerCase())
      .filter(Boolean)
      .map((skill) => skill.replace(/[^a-z0-9\s]/g, ''));
  }

  private success<T>(data: T): ApiResponseEnvelope<T> {
    return {
      success: true,
      statusCode: 200,
      data,
      meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` }
    };
  }

  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope {
    return {
      success: false,
      statusCode,
      error: { code, message },
      meta: { timestamp: new Date().toISOString(), requestId: `req_${CryptoService.randomBytesHex(6)}` }
    };
  }
}
