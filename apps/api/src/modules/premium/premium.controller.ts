import { AuthGuard } from '../auth/auth.guard.ts';
import { CreatePremiumSubscriptionRequest } from '../../../../../packages/shared-types/src/premium.ts';
import { PremiumService } from './premium.service.ts';

export class PremiumController {
  constructor(private service: PremiumService = new PremiumService()) {}

  async listPlans(): Promise<any> {
    return this.service.listPlans();
  }

  async getCurrentSubscription(header: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getCurrentSubscription(auth.user.userId);
  }

  async getEntitlements(header: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getEntitlements(auth.user.userId);
  }

  async createSubscription(header: string, request: Omit<CreatePremiumSubscriptionRequest, 'userId'>): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createSubscription({ ...request, userId: auth.user.userId });
  }

  async cancelSubscription(header: string, subscriptionId: string, idempotencyKey: string, reason?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.cancelSubscription(auth.user.userId, subscriptionId, idempotencyKey, reason);
  }
}
