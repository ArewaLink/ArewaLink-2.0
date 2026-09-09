import { ProfileVerificationState, ProfileVisibility } from './profile-identity.ts';

export type MarketplaceListingStatus = 'draft' | 'published' | 'archived';
export type MarketplaceListingKind = 'catalog_item' | 'service_profile';
export type MarketplaceCartItemStatus = 'active' | 'removed';
export type MarketplaceOrderStatus = 'pending' | 'confirmed' | 'paid' | 'fulfilled' | 'cancelled';

export interface MarketplaceListing {
  id: string;
  businessPageId: string;
  ownerId: string;
  sellerAccountId: string;
  sellerDisplayName: string;
  kind: MarketplaceListingKind;
  sourceId: string;
  title: string;
  description?: string;
  category?: string;
  location?: string;
  serviceArea?: string;
  priceCurrency?: string;
  priceAmount?: number;
  unitLabel?: string;
  status: MarketplaceListingStatus;
  visibility: ProfileVisibility;
  verificationState: ProfileVerificationState;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceListQuery {
  q?: string;
  category?: string;
  location?: string;
  kind?: MarketplaceListingKind | 'all';
  limit?: number;
  offset?: number;
}

export interface MarketplaceListResponse {
  results: MarketplaceListing[];
  total: number;
  limit: number;
  offset: number;
}

export interface AddCartItemDTO {
  listingId: string;
  quantity?: number;
}

export interface CreateOrderDTO {
  cartId?: string;
  items?: Array<{ listingId: string; quantity: number }>;
}

export interface MarketplaceCartItem {
  id: string;
  userId: string;
  listingId: string;
  sellerAccountId: string;
  businessPageId: string;
  kind: MarketplaceListingKind;
  title: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  status: MarketplaceCartItemStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceCart {
  id: string;
  userId: string;
  items: MarketplaceCartItem[];
  itemCount: number;
  subtotal: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceOrderItem {
  id: string;
  orderId: string;
  listingId: string;
  kind: MarketplaceListingKind;
  title: string;
  quantity: number;
  unitPrice: number;
  currency: string;
  createdAt: string;
}

export interface MarketplaceOrder {
  id: string;
  userId: string;
  sellerAccountId: string;
  businessPageId: string;
  cartId: string;
  status: MarketplaceOrderStatus;
  itemCount: number;
  totalAmount: number;
  currency: string;
  items: MarketplaceOrderItem[];
  createdAt: string;
  updatedAt: string;
}
