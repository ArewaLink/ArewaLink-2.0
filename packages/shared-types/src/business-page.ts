import { ProfileVisibility, ProfileVerificationState } from './profile-identity.ts';

export type BusinessPageVisibility = ProfileVisibility;
export type CatalogItemStatus = 'draft' | 'published' | 'archived';
export type BusinessServiceStatus = 'draft' | 'published' | 'archived';

export interface BusinessPage {
  id: string;
  ownerId: string;
  businessId?: string;
  slug: string;
  displayName: string;
  tagline?: string;
  description?: string;
  category?: string;
  location?: string;
  website?: string;
  publicContact?: string;
  visibility: BusinessPageVisibility;
  verificationState: ProfileVerificationState;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface BusinessCatalogItem {
  id: string;
  pageId: string;
  ownerId: string;
  title: string;
  description?: string;
  category?: string;
  priceCurrency?: string;
  priceAmount?: number;
  unitLabel?: string;
  tags: string[];
  status: CatalogItemStatus;
  visibility: BusinessPageVisibility;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface BusinessServiceProfile {
  id: string;
  pageId: string;
  ownerId: string;
  name: string;
  description?: string;
  category?: string;
  basePrice?: number;
  priceCurrency?: string;
  durationMinutes?: number;
  serviceArea?: string;
  status: BusinessServiceStatus;
  visibility: BusinessPageVisibility;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface BusinessPageListQuery {
  q?: string;
  category?: string;
  location?: string;
  limit?: number;
  offset?: number;
}

export interface CreateBusinessPageDTO {
  slug: string;
  displayName: string;
  tagline?: string;
  description?: string;
  category?: string;
  location?: string;
  website?: string;
  publicContact?: string;
  visibility?: BusinessPageVisibility;
  businessId?: string;
}

export interface UpdateBusinessPageDTO {
  slug?: string;
  displayName?: string;
  tagline?: string;
  description?: string;
  category?: string;
  location?: string;
  website?: string;
  publicContact?: string;
  visibility?: BusinessPageVisibility;
}

export interface CreateCatalogItemDTO {
  title: string;
  description?: string;
  category?: string;
  priceCurrency?: string;
  priceAmount?: number;
  unitLabel?: string;
  tags?: string[];
  status?: CatalogItemStatus;
  visibility?: BusinessPageVisibility;
}

export interface UpdateCatalogItemDTO {
  title?: string;
  description?: string;
  category?: string;
  priceCurrency?: string;
  priceAmount?: number;
  unitLabel?: string;
  tags?: string[];
  status?: CatalogItemStatus;
  visibility?: BusinessPageVisibility;
}

export interface CreateServiceProfileDTO {
  name: string;
  description?: string;
  category?: string;
  basePrice?: number;
  priceCurrency?: string;
  durationMinutes?: number;
  serviceArea?: string;
  status?: BusinessServiceStatus;
  visibility?: BusinessPageVisibility;
}

export interface UpdateServiceProfileDTO {
  name?: string;
  description?: string;
  category?: string;
  basePrice?: number;
  priceCurrency?: string;
  durationMinutes?: number;
  serviceArea?: string;
  status?: BusinessServiceStatus;
  visibility?: BusinessPageVisibility;
}

export interface BusinessPageSummary {
  id: string;
  ownerId: string;
  slug: string;
  displayName: string;
  tagline?: string;
  category?: string;
  location?: string;
  visibility: BusinessPageVisibility;
  verificationState: ProfileVerificationState;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessPageListResponse {
  results: BusinessPageSummary[];
  total: number;
  limit: number;
  offset: number;
}
