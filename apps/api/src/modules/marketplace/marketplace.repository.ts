import {
  AddCartItemDTO,
  MarketplaceCart,
  MarketplaceCartItem,
  MarketplaceListing,
  MarketplaceListQuery,
  MarketplaceOrder,
} from '../../../../../packages/shared-types/src/marketplace.ts';

export interface MarketplaceRepository {
  getListing(listingId: string): Promise<MarketplaceListing | undefined>;
  saveListing(listing: MarketplaceListing): Promise<MarketplaceListing>;
  listListings(query?: MarketplaceListQuery): Promise<MarketplaceListing[]>;
  addCartItem(userId: string, listing: MarketplaceListing, quantity: number): Promise<MarketplaceCart>;
  listCart(userId: string): Promise<MarketplaceCart | undefined>;
  createOrder(userId: string, cartId: string, items?: MarketplaceCartItem[]): Promise<MarketplaceOrder[]>;
  getOrder(orderId: string): Promise<MarketplaceOrder | undefined>;
  listOrdersForBuyer(userId: string): Promise<MarketplaceOrder[]>;
  listOrdersForSeller(sellerAccountId: string): Promise<MarketplaceOrder[]>;
  updateOrderStatus(orderId: string, actorId: string, nextStatus: MarketplaceOrder['status']): Promise<MarketplaceOrder | undefined>;
}

export class InMemoryMarketplaceRepository implements MarketplaceRepository {
  private listings = new Map<string, MarketplaceListing>();
  private carts = new Map<string, MarketplaceCart>();
  private orders = new Map<string, MarketplaceOrder>();

  async getListing(listingId: string): Promise<MarketplaceListing | undefined> {
    const listing = this.listings.get(listingId);
    return listing ? structuredClone(listing) : undefined;
  }

  async saveListing(listing: MarketplaceListing): Promise<MarketplaceListing> {
    this.listings.set(listing.id, structuredClone(listing));
    return structuredClone(listing);
  }

  async listListings(query?: MarketplaceListQuery): Promise<MarketplaceListing[]> {
    const items = [...this.listings.values()]
      .filter((listing) => {
        if (!query) return true;
        const q = (query.q || '').trim().toLowerCase();
        const matchesQuery = !q || [listing.title, listing.description, listing.category, listing.location, listing.serviceArea].filter(Boolean).some((value) => String(value).toLowerCase().includes(q));
        const matchesCategory = !query.category || listing.category === query.category;
        const matchesLocation = !query.location || listing.location === query.location;
        const matchesKind = !query.kind || query.kind === 'all' || listing.kind === query.kind;
        return matchesQuery && matchesCategory && matchesLocation && matchesKind;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const limit = query?.limit ?? items.length;
    const offset = query?.offset ?? 0;
    return items.slice(offset, offset + limit);
  }

  async addCartItem(userId: string, listing: MarketplaceListing, quantity: number): Promise<MarketplaceCart> {
    const now = new Date().toISOString();
    let cart = this.carts.get(userId);

    if (!cart) {
      cart = {
        id: `cart_${userId}_${Date.now()}`,
        userId,
        items: [],
        itemCount: 0,
        subtotal: 0,
        currency: listing.priceCurrency || 'NGN',
        createdAt: now,
        updatedAt: now,
      };
    }

    const current = cart.items.find((item) => item.listingId === listing.id && item.status === 'active');
    if (current) {
      current.quantity += quantity;
      current.updatedAt = now;
    } else {
      cart.items.push({
        id: `cart_item_${userId}_${listing.id}_${Date.now()}`,
        userId,
        listingId: listing.id,
        sellerAccountId: listing.sellerAccountId,
        businessPageId: listing.businessPageId,
        kind: listing.kind,
        title: listing.title,
        quantity,
        unitPrice: listing.priceAmount ?? 0,
        currency: listing.priceCurrency || cart.currency,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });
    }

    cart.currency = listing.priceCurrency || cart.currency;
    cart.itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
    cart.subtotal = cart.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    cart.updatedAt = now;
    this.carts.set(userId, structuredClone(cart));
    return structuredClone(cart);
  }

  async listCart(userId: string): Promise<MarketplaceCart | undefined> {
    const cart = this.carts.get(userId);
    return cart ? structuredClone(cart) : undefined;
  }

  async createOrder(userId: string, cartId: string, items?: MarketplaceCartItem[]): Promise<MarketplaceOrder[]> {
    const cart = this.carts.get(userId);
    if (!cart || cart.id !== cartId) throw new Error('CART_NOT_FOUND');

    const selected = (items || cart.items.filter((item) => item.status === 'active'));
    const grouped = new Map<string, MarketplaceCartItem[]>();

    for (const item of selected) {
      const groupKey = `${item.sellerAccountId}:${item.businessPageId}`;
      const bucket = grouped.get(groupKey) || [];
      bucket.push(item);
      grouped.set(groupKey, bucket);
    }

    const created: MarketplaceOrder[] = [];
    const now = new Date().toISOString();

    for (const [groupKey, groupItems] of grouped.entries()) {
      const [sellerAccountId, businessPageId] = groupKey.split(':');
      const orderId = `order_${userId}_${sellerAccountId}_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
      const orderItems = groupItems.map((item) => ({
        id: `order_item_${item.listingId}_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`,
        orderId,
        listingId: item.listingId,
        kind: item.kind,
        title: item.title,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        currency: item.currency,
        createdAt: now,
      }));

      const order: MarketplaceOrder = {
        id: orderId,
        userId,
        sellerAccountId,
        businessPageId,
        cartId,
        status: 'pending',
        itemCount: orderItems.reduce((sum, item) => sum + item.quantity, 0),
        totalAmount: orderItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
        currency: orderItems[0]?.currency || cart.currency,
        items: orderItems,
        createdAt: now,
        updatedAt: now,
      };

      this.orders.set(order.id, structuredClone(order));
      created.push(structuredClone(order));
    }

    cart.items = [];
    cart.itemCount = 0;
    cart.subtotal = 0;
    cart.updatedAt = now;
    this.carts.set(userId, structuredClone(cart));
    return created;
  }

  async getOrder(orderId: string): Promise<MarketplaceOrder | undefined> {
    const order = this.orders.get(orderId);
    return order ? structuredClone(order) : undefined;
  }

  async listOrdersForBuyer(userId: string): Promise<MarketplaceOrder[]> {
    return [...this.orders.values()]
      .filter((order) => order.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async listOrdersForSeller(sellerAccountId: string): Promise<MarketplaceOrder[]> {
    return [...this.orders.values()]
      .filter((order) => order.sellerAccountId === sellerAccountId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async updateOrderStatus(orderId: string, actorId: string, nextStatus: MarketplaceOrder['status']): Promise<MarketplaceOrder | undefined> {
    const order = this.orders.get(orderId);
    if (!order) return undefined;
    const isBuyer = order.userId === actorId;
    const isSeller = order.sellerAccountId === actorId;
    if (!isBuyer && !isSeller) return undefined;

    const legalTransitions: Record<MarketplaceOrder['status'], MarketplaceOrder['status'][]> = {
      pending: ['confirmed', 'cancelled'],
      confirmed: ['paid', 'cancelled'],
      paid: ['fulfilled', 'cancelled'],
      fulfilled: [],
      cancelled: [],
    };

    const allowed = legalTransitions[order.status] || [];
    if (!allowed.includes(nextStatus)) return undefined;

    if (isBuyer && nextStatus !== 'cancelled') return undefined;
    if (isSeller && order.status === 'pending' && nextStatus === 'confirmed') {
      order.status = nextStatus;
    } else if (isSeller && [
      'cancelled', 'paid', 'fulfilled'
    ].includes(nextStatus)) {
      order.status = nextStatus;
    } else if (isBuyer && nextStatus === 'cancelled') {
      order.status = nextStatus;
    } else {
      return undefined;
    }

    order.updatedAt = new Date().toISOString();
    this.orders.set(orderId, structuredClone(order));
    return structuredClone(order);
  }
}
