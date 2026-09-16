import {
  ApiErrorEnvelope,
  ApiResponseEnvelope,
} from '../../../../../packages/shared-types/src/index.ts';
import { BusinessCatalogItem, BusinessPage, BusinessServiceProfile } from '../../../../../packages/shared-types/src/business-page.ts';
import {
  AddCartItemDTO,
  CreateOrderDTO,
  MarketplaceCart,
  MarketplaceListQuery,
  MarketplaceListResponse,
  MarketplaceListing,
  MarketplaceOrder,
} from '../../../../../packages/shared-types/src/marketplace.ts';
import { AuthStore } from '../auth/auth.store.ts';
import { InMemoryBusinessPageRepository, BusinessPageRepository } from '../business-pages/business-page.repository.ts';
import { InMemoryMarketplaceRepository, MarketplaceRepository } from './marketplace.repository.ts';

export class MarketplaceService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private pageRepository: BusinessPageRepository = new InMemoryBusinessPageRepository(),
    private repository: MarketplaceRepository = new InMemoryMarketplaceRepository(),
  ) {}

  async listMarketplace(viewerId: string, query: MarketplaceListQuery = {}): Promise<ApiResponseEnvelope<MarketplaceListResponse> | ApiErrorEnvelope> {
    const account = this.store.findAccountById(viewerId);
    if (!account) return this.error(401, 'UNAUTHENTICATED', 'Viewer not found.');

    const listings: MarketplaceListing[] = [];
    const pages = await this.pageRepository.listPages();

    for (const page of pages) {
      if (!this.canViewPage(viewerId, page)) continue;

      const catalogItems = await this.pageRepository.listCatalogItems(page.id);
      for (const item of catalogItems) {
        if (item.status !== 'published') continue;
        if (!this.canViewListing(viewerId, page, item.visibility, page.ownerId)) continue;
        listings.push(this.toListing(page, item, 'catalog_item'));
      }

      const serviceProfiles = await this.pageRepository.listServiceProfiles(page.id);
      for (const service of serviceProfiles) {
        if (service.status !== 'published') continue;
        if (!this.canViewListing(viewerId, page, service.visibility, page.ownerId)) continue;
        listings.push(this.toListing(page, service, 'service_profile'));
      }
    }

    const filtered = listings
      .filter((listing) => {
        const q = (query.q || '').trim().toLowerCase();
        const matchesQuery = !q || [listing.title, listing.description, listing.category, listing.location, listing.serviceArea].filter(Boolean).some((value) => String(value).toLowerCase().includes(q));
        const matchesCategory = !query.category || listing.category === query.category;
        const matchesLocation = !query.location || listing.location === query.location;
        const matchesKind = !query.kind || query.kind === 'all' || listing.kind === query.kind;
        return matchesQuery && matchesCategory && matchesLocation && matchesKind;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const offset = query.offset ?? 0;
    const limit = Math.min(query.limit ?? filtered.length, 100);
    const paginated = filtered.slice(offset, offset + limit);

    for (const listing of paginated) {
      await this.repository.saveListing(listing);
    }

    return this.success({
      results: paginated,
      total: filtered.length,
      limit,
      offset,
    });
  }

  async getCart(userId: string): Promise<ApiResponseEnvelope<MarketplaceCart | { items: []; itemCount: 0; subtotal: 0; currency: 'NGN' }> | ApiErrorEnvelope> {
    const cart = await this.repository.listCart(userId);
    if (!cart) {
      return this.success({ items: [], itemCount: 0, subtotal: 0, currency: 'NGN' });
    }
    return this.success(cart);
  }

  async getBuyerOrders(userId: string): Promise<ApiResponseEnvelope<MarketplaceOrder[]> | ApiErrorEnvelope> {
    const orders = await this.repository.listOrdersForBuyer(userId);
    return this.success(orders);
  }

  async getSellerOrders(sellerAccountId: string): Promise<ApiResponseEnvelope<MarketplaceOrder[]> | ApiErrorEnvelope> {
    const orders = await this.repository.listOrdersForSeller(sellerAccountId);
    return this.success(orders);
  }

  async transitionOrderStatus(actorId: string, orderId: string, nextStatus: MarketplaceOrder['status']): Promise<ApiResponseEnvelope<MarketplaceOrder> | ApiErrorEnvelope> {
    const order = await this.repository.getOrder(orderId);
    if (!order) return this.error(404, 'ORDER_NOT_FOUND', 'Order not found.');

    const actorIsBuyer = order.userId === actorId;
    const actorIsSeller = order.sellerAccountId === actorId;
    if (!actorIsBuyer && !actorIsSeller) return this.error(403, 'ORDER_AUTHORIZATION_REQUIRED', 'You are not authorized to act on this order.');

    const legalTransitions: Record<MarketplaceOrder['status'], MarketplaceOrder['status'][]> = {
      pending: ['confirmed', 'cancelled'],
      confirmed: ['paid', 'cancelled'],
      paid: ['fulfilled', 'cancelled'],
      fulfilled: [],
      cancelled: [],
    };

    const allowed = legalTransitions[order.status] || [];
    if (!allowed.includes(nextStatus)) return this.error(400, 'ILLEGAL_ORDER_TRANSITION', `Cannot transition from ${order.status} to ${nextStatus}.`);

    if (actorIsBuyer && nextStatus !== 'cancelled') return this.error(403, 'BUYER_ORDER_AUTHORIZATION_REQUIRED', 'Buyers may only cancel their own orders.');
    if (actorIsSeller && !['confirmed', 'paid', 'fulfilled', 'cancelled'].includes(nextStatus)) return this.error(403, 'SELLER_ORDER_AUTHORIZATION_REQUIRED', 'Sellers may only perform authorized status changes.');

    const updated = await this.repository.updateOrderStatus(orderId, actorId, nextStatus);
    if (!updated) return this.error(403, 'ORDER_AUTHORIZATION_REQUIRED', 'You are not authorized to change this order.');
    return this.success(updated);
  }

  async addToCart(userId: string, dto: AddCartItemDTO): Promise<ApiResponseEnvelope<MarketplaceCart> | ApiErrorEnvelope> {
    if (!dto.listingId?.trim()) return this.error(400, 'INVALID_LISTING', 'Listing ID is required.');

    const parsedQuantity = Number(dto.quantity ?? 1);
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0 || !Number.isInteger(parsedQuantity)) {
      return this.error(400, 'INVALID_QUANTITY', 'Quantity must be a positive integer.');
    }

    const listing = await this.repository.getListing(dto.listingId);
    if (!listing) return this.error(404, 'LISTING_NOT_FOUND', 'Marketplace listing not found.');
    if (listing.status !== 'published') return this.error(400, 'LISTING_UNAVAILABLE', 'Listing is not available to purchase.');
    if (!await this.validateListingSource(listing)) return this.error(400, 'INVALID_LISTING_SOURCE', 'Listing source is not valid for marketplace publication.');
    if (!this.canViewListing(userId, await this.pageRepository.getPage(listing.businessPageId) as BusinessPage, listing.visibility, listing.ownerId)) return this.error(403, 'LISTING_PRIVATE', 'This listing is not visible to the buyer.');
    if (this.store.isBlockedBidirectional(userId, listing.ownerId)) return this.error(403, 'LISTING_BLOCKED', 'This listing is unavailable because the seller is blocked.');

    const cart = await this.repository.addCartItem(userId, listing, parsedQuantity);
    return this.success(cart);
  }

  async createOrder(userId: string, dto: CreateOrderDTO = {}): Promise<ApiResponseEnvelope<MarketplaceOrder[]> | ApiErrorEnvelope> {
    const cart = await this.repository.listCart(userId);
    if (!cart || cart.items.length === 0) return this.error(400, 'EMPTY_CART', 'Cart is empty.');

    const cartId = dto.cartId || cart.id;
    if (cartId !== cart.id) return this.error(400, 'INVALID_CART', 'The cart does not belong to this user.');

    const activeItems = cart.items.filter((item) => item.status === 'active');
    if (activeItems.length === 0) return this.error(400, 'EMPTY_CART', 'Cart is empty.');

    for (const item of activeItems) {
      const listing = await this.repository.getListing(item.listingId);
      if (!listing) return this.error(404, 'LISTING_NOT_FOUND', `Listing ${item.listingId} no longer exists.`);
      if (listing.status !== 'published') return this.error(400, 'LISTING_UNAVAILABLE', `Listing ${listing.title} is no longer available.`);
      if (!await this.validateListingSource(listing)) return this.error(400, 'INVALID_LISTING_SOURCE', `Listing ${listing.title} has an invalid source.`);
      const page = await this.pageRepository.getPage(listing.businessPageId);
      if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Seller page is no longer available.');
      if (!this.canViewListing(userId, page, listing.visibility, listing.ownerId)) return this.error(403, 'LISTING_PRIVATE', 'This listing is not eligible for purchase.');
      if (this.store.isBlockedBidirectional(userId, listing.ownerId)) return this.error(403, 'LISTING_BLOCKED', 'This listing is unavailable because the seller is blocked.');
      if (Number(item.unitPrice) !== Number(listing.priceAmount ?? 0) || item.currency !== (listing.priceCurrency || 'NGN')) {
        return this.error(400, 'PRICE_MISMATCH', 'Cart item price has become invalid.');
      }
    }

    const orders = await this.repository.createOrder(userId, cartId, activeItems);
    return this.success(orders);
  }

  private canViewPage(viewerId: string, page: BusinessPage): boolean {
    if (viewerId === page.ownerId) return true;
    if (this.store.isBlockedBidirectional(viewerId, page.ownerId)) return false;
    const relationship = this.store.getRelationshipStatusForUser(viewerId, page.ownerId);
    if (page.visibility === 'public') return true;
    if (page.visibility === 'contacts') return relationship === 'accepted';
    return false;
  }

  private canViewListing(viewerId: string, page: BusinessPage | undefined, visibility: 'public' | 'contacts' | 'private', ownerId: string): boolean {
    if (!page) return false;
    if (viewerId === ownerId) return true;
    if (this.store.isBlockedBidirectional(viewerId, ownerId)) return false;
    const relationship = this.store.getRelationshipStatusForUser(viewerId, ownerId);
    if (visibility === 'public') return true;
    if (visibility === 'contacts') return relationship === 'accepted';
    return false;
  }

  private async validateListingSource(listing: MarketplaceListing): Promise<boolean> {
    const page = await this.pageRepository.getPage(listing.businessPageId);
    if (!page || page.ownerId !== listing.ownerId) return false;
    if (listing.kind === 'catalog_item') {
      const source = await this.pageRepository.getCatalogItem(page.id, listing.sourceId);
      return !!source && source.pageId === page.id && source.ownerId === listing.ownerId && source.status === 'published';
    }
    const source = await this.pageRepository.getServiceProfile(page.id, listing.sourceId);
    return !!source && source.pageId === page.id && source.ownerId === listing.ownerId && source.status === 'published';
  }

  private toListing(page: BusinessPage, item: BusinessCatalogItem | BusinessServiceProfile, kind: 'catalog_item' | 'service_profile'): MarketplaceListing {
    return {
      id: `${kind}_${item.id}`,
      businessPageId: page.id,
      ownerId: page.ownerId,
      sellerAccountId: page.ownerId,
      sellerDisplayName: page.displayName,
      kind,
      sourceId: item.id,
      title: kind === 'catalog_item' ? (item as BusinessCatalogItem).title : (item as BusinessServiceProfile).name,
      description: kind === 'catalog_item' ? (item as BusinessCatalogItem).description : (item as BusinessServiceProfile).description,
      category: kind === 'catalog_item' ? (item as BusinessCatalogItem).category : (item as BusinessServiceProfile).category,
      location: page.location,
      serviceArea: kind === 'service_profile' ? (item as BusinessServiceProfile).serviceArea : undefined,
      priceCurrency: kind === 'catalog_item' ? (item as BusinessCatalogItem).priceCurrency : (item as BusinessServiceProfile).priceCurrency,
      priceAmount: kind === 'catalog_item' ? (item as BusinessCatalogItem).priceAmount : (item as BusinessServiceProfile).basePrice,
      unitLabel: kind === 'catalog_item' ? (item as BusinessCatalogItem).unitLabel : (item as BusinessServiceProfile).durationMinutes ? `${(item as BusinessServiceProfile).durationMinutes} min` : undefined,
      status: item.status,
      visibility: item.visibility,
      verificationState: page.verificationState,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private success<T>(data: T): ApiResponseEnvelope<T> {
    return { success: true, statusCode: 200, data, meta: { timestamp: new Date().toISOString(), requestId: `req_${Math.random().toString(16).slice(2, 10)}` } };
  }

  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope {
    return { success: false, statusCode, error: { code, message }, meta: { timestamp: new Date().toISOString(), requestId: `req_${Math.random().toString(16).slice(2, 10)}` } };
  }
}
