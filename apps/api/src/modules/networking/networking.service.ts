import { ApiErrorEnvelope, ApiResponseEnvelope, ProfessionalConnection, NetworkingConnectionState, DiscoveryFilters, NetworkingProfileSummary, PaginatedNetworkingResult, ProfileVisibility, ProfessionalProfile, VendorProfile, BusinessProfile, UserRole } from '../../../../../packages/shared-types/src/index.ts';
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
