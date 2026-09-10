import { AuthGuard } from '../auth/auth.guard.ts';
import {
  AdvertisingCampaignStatus,
  AdvertisingCreativeStatus,
  AdvertisingPlacement,
  CreateAdvertisingCampaignRequest,
  CreateAdvertisingCreativeRequest,
} from '../../../../../packages/shared-types/src/advertising.ts';
import { AdvertisingService } from './advertising.service.ts';

export class AdvertisingController {
  constructor(private service: AdvertisingService = new AdvertisingService()) {}

  async createCampaign(header: string, request: Omit<CreateAdvertisingCampaignRequest, 'ownerUserId'>): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createCampaign({ ...request, ownerUserId: auth.user.userId });
  }

  async createCreative(header: string, request: Omit<CreateAdvertisingCreativeRequest, 'ownerUserId'>): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createCreative({ ...request, ownerUserId: auth.user.userId });
  }

  async getCampaign(header: string, campaignId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getCampaign(auth.user.userId, campaignId);
  }

  async transitionCampaign(header: string, campaignId: string, status: AdvertisingCampaignStatus, idempotencyKey: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.transitionCampaign(auth.user.userId, campaignId, status, idempotencyKey);
  }

  async transitionCreative(header: string, creativeId: string, status: AdvertisingCreativeStatus): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.transitionCreative(auth.user.userId, creativeId, status);
  }

  async evaluateEligibility(header: string, campaignId: string, placement: AdvertisingPlacement, now?: Date): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.evaluateEligibility(auth.user.userId, campaignId, placement, now);
  }
}
