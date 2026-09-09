import { AuthGuard } from '../auth/auth.guard.ts';
import { MarketplaceService } from './marketplace.service.ts';
import { AddCartItemDTO, CreateOrderDTO, MarketplaceListQuery } from '../../../../../packages/shared-types/src/marketplace.ts';

export class MarketplaceController {
  constructor(private service: MarketplaceService = new MarketplaceService()) {}

  async listMarketplace(header: any, filters: MarketplaceListQuery = {}): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.listMarketplace(auth.user.userId, filters);
  }

  async getCart(header: any): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getCart(auth.user.userId);
  }

  async addToCart(header: any, body: AddCartItemDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.addToCart(auth.user.userId, body);
  }

  async createOrder(header: any, body: CreateOrderDTO = {}): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createOrder(auth.user.userId, body);
  }
}
