import { AuthGuard } from '../auth/auth.guard.ts';
import { NetworkingService } from './networking.service.ts';
import { DiscoveryFilters, SendNetworkingRequestDto } from '../../../../../packages/shared-types/src/index.ts';

export class NetworkingController {
  constructor(
    private service: NetworkingService = new NetworkingService()
  ) {}

  /**
   * Discover professional identities matching filters
   */
  async discover(header: any, filters: DiscoveryFilters = {}): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.discoverProfiles(auth.user!.userId, filters);
  }

  /**
   * Send a networking request
   */
  async sendRequest(header: any, input: SendNetworkingRequestDto): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.sendRequest(auth.user!.userId, input.recipientId, input.identityType);
  }

  /**
   * Accept an incoming request
   */
  async acceptRequest(header: any, connectionId: string): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.acceptRequest(auth.user!.userId, connectionId);
  }

  /**
   * Reject an incoming request
   */
  async rejectRequest(header: any, connectionId: string): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.rejectRequest(auth.user!.userId, connectionId);
  }

  /**
   * Cancel an outgoing request
   */
  async cancelRequest(header: any, connectionId: string): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.cancelRequest(auth.user!.userId, connectionId);
  }

  /**
   * Remove an established connection
   */
  async removeConnection(header: any, connectionId: string): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.removeConnection(auth.user!.userId, connectionId);
  }

  /**
   * Get incoming networking requests
   */
  async getIncomingRequests(header: any, limit?: number, offset?: number): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getIncomingRequests(auth.user!.userId, limit, offset);
  }

  /**
   * Get outgoing networking requests
   */
  async getOutgoingRequests(header: any, limit?: number, offset?: number): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getOutgoingRequests(auth.user!.userId, limit, offset);
  }

  /**
   * Get established connections
   */
  async getConnections(header: any, limit?: number, offset?: number): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getConnections(auth.user!.userId, limit, offset);
  }

  /**
   * Get deterministic professional/business networking recommendations for the authenticated user
   */
  async getRecommendations(header: any, filters: Record<string, any> = {}): Promise<any> {
    const auth = await AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getRecommendations(auth.user!.userId, filters);
  }
}
