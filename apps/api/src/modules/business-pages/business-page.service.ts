import { AuthStore } from '../auth/auth.store.ts';
import { InMemoryProfileIdentityRepository, ProfileIdentityRepository } from '../profiles/profile.repository.ts';
import {
  BusinessCatalogItem,
  BusinessPage,
  BusinessPageListQuery,
  BusinessPageListResponse,
  BusinessServiceProfile,
  CreateBusinessPageDTO,
  CreateCatalogItemDTO,
  CreateServiceProfileDTO,
  UpdateBusinessPageDTO,
  UpdateCatalogItemDTO,
  UpdateServiceProfileDTO,
} from '../../../../../packages/shared-types/src/business-page.ts';
import { ApiErrorEnvelope, ApiResponseEnvelope, ProfileVisibility, RelationshipStatus } from '../../../../../packages/shared-types/src/index.ts';
import { BusinessPageRepository, InMemoryBusinessPageRepository } from './business-page.repository.ts';

export class BusinessPageService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private repository: BusinessPageRepository = new InMemoryBusinessPageRepository(),
    private profileRepository: ProfileIdentityRepository = new InMemoryProfileIdentityRepository(),
  ) {}

  async createPage(ownerId: string, dto: CreateBusinessPageDTO): Promise<ApiResponseEnvelope<BusinessPage> | ApiErrorEnvelope> {
    if (!dto.slug?.trim()) return this.error(400, 'INVALID_PAGE_SLUG', 'Page slug is required.');
    const hasBusinessIdentity = !!(await this.profileRepository.getBusiness(ownerId)) || !!(await this.profileRepository.getVendor(ownerId));
    if (!hasBusinessIdentity) return this.error(400, 'BUSINESS_IDENTITY_REQUIRED', 'A canonical business or vendor profile is required before a business page can be created.');

    const page = await this.repository.createPage(ownerId, dto);
    return this.success(page);
  }

  async getPageForViewer(viewerId: string, ownerId: string): Promise<ApiResponseEnvelope<BusinessPage & { catalogItems: BusinessCatalogItem[]; serviceProfiles: BusinessServiceProfile[] }> | ApiErrorEnvelope> {
    const page = await this.repository.getPageByOwner(ownerId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (viewerId === ownerId) {
      return this.success({ ...page, catalogItems: await this.repository.listCatalogItems(page.id), serviceProfiles: await this.repository.listServiceProfiles(page.id) });
    }
    if (this.store.isBlockedBidirectional(viewerId, ownerId)) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    const relationship = this.store.getRelationshipStatusForUser(viewerId, ownerId);
    if (page.visibility === 'private' || (page.visibility === 'contacts' && relationship !== RelationshipStatus.ACCEPTED)) {
      return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    }

    const catalogItems = (await this.repository.listCatalogItems(page.id)).filter((item) => {
      if (item.visibility === 'public') return item.status === 'published';
      if (item.visibility === 'contacts') return relationship === RelationshipStatus.ACCEPTED && item.status === 'published';
      return viewerId === ownerId && item.status === 'published';
    });

    const serviceProfiles = (await this.repository.listServiceProfiles(page.id)).filter((service) => {
      if (service.visibility === 'public') return service.status === 'published';
      if (service.visibility === 'contacts') return relationship === RelationshipStatus.ACCEPTED && service.status === 'published';
      return viewerId === ownerId && service.status === 'published';
    });

    return this.success({ ...page, catalogItems, serviceProfiles });
  }

  async listPages(viewerId: string, query: BusinessPageListQuery = {}): Promise<ApiResponseEnvelope<BusinessPageListResponse> | ApiErrorEnvelope> {
    const pages = await this.repository.listPages(query);
    const visiblePages: BusinessPage[] = [];
    for (const page of pages) {
      if (viewerId === page.ownerId) {
        visiblePages.push(page);
        continue;
      }
      if (this.store.isBlockedBidirectional(viewerId, page.ownerId)) continue;
      const relationship = this.store.getRelationshipStatusForUser(viewerId, page.ownerId);
      if (page.visibility === 'public') visiblePages.push(page);
      if (page.visibility === 'contacts' && relationship === RelationshipStatus.ACCEPTED) visiblePages.push(page);
    }

    return this.success({ results: visiblePages.map((page) => ({ id: page.id, ownerId: page.ownerId, slug: page.slug, displayName: page.displayName, tagline: page.tagline, category: page.category, location: page.location, visibility: page.visibility, verificationState: page.verificationState, createdAt: page.createdAt, updatedAt: page.updatedAt })), total: visiblePages.length, limit: query.limit ?? visiblePages.length, offset: query.offset ?? 0 });
  }

  async updatePage(actorId: string, pageId: string, dto: UpdateBusinessPageDTO): Promise<ApiResponseEnvelope<BusinessPage> | ApiErrorEnvelope> {
    const current = await this.repository.getPage(pageId);
    if (!current) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (current.ownerId !== actorId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the owner can update this page.');
    const updated = await this.repository.updatePage(pageId, actorId, dto);
    if (!updated) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page could not be updated.');
    return this.success(updated);
  }

  async createCatalogItem(ownerId: string, pageId: string, dto: CreateCatalogItemDTO): Promise<ApiResponseEnvelope<BusinessCatalogItem> | ApiErrorEnvelope> {
    const page = await this.repository.getPage(pageId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (page.ownerId !== ownerId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the page owner can add catalog items.');
    try {
      return this.success(await this.repository.createCatalogItem(ownerId, pageId, dto));
    } catch (error: any) {
      return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', error?.message || 'Catalog item creation failed.');
    }
  }

  async publishCatalogItem(ownerId: string, pageId: string, itemId: string): Promise<ApiResponseEnvelope<BusinessCatalogItem> | ApiErrorEnvelope> {
    const page = await this.repository.getPage(pageId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (page.ownerId !== ownerId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the page owner can publish catalog items.');
    const item = await this.repository.publishCatalogItem(pageId, itemId, ownerId);
    if (!item) return this.error(404, 'CATALOG_ITEM_NOT_FOUND', 'Catalog item not found.');
    return this.success(item);
  }

  async updateCatalogItem(ownerId: string, pageId: string, itemId: string, dto: UpdateCatalogItemDTO): Promise<ApiResponseEnvelope<BusinessCatalogItem> | ApiErrorEnvelope> {
    const page = await this.repository.getPage(pageId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (page.ownerId !== ownerId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the page owner can update catalog items.');
    const item = await this.repository.updateCatalogItem(pageId, itemId, ownerId, dto);
    if (!item) return this.error(404, 'CATALOG_ITEM_NOT_FOUND', 'Catalog item not found.');
    return this.success(item);
  }

  async createServiceProfile(ownerId: string, pageId: string, dto: CreateServiceProfileDTO): Promise<ApiResponseEnvelope<BusinessServiceProfile> | ApiErrorEnvelope> {
    const page = await this.repository.getPage(pageId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (page.ownerId !== ownerId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the page owner can add service profiles.');
    try {
      return this.success(await this.repository.createServiceProfile(ownerId, pageId, dto));
    } catch (error: any) {
      return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', error?.message || 'Service profile creation failed.');
    }
  }

  async publishServiceProfile(ownerId: string, pageId: string, serviceId: string): Promise<ApiResponseEnvelope<BusinessServiceProfile> | ApiErrorEnvelope> {
    const page = await this.repository.getPage(pageId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (page.ownerId !== ownerId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the page owner can publish service profiles.');
    const item = await this.repository.publishServiceProfile(pageId, serviceId, ownerId);
    if (!item) return this.error(404, 'SERVICE_PROFILE_NOT_FOUND', 'Service profile not found.');
    return this.success(item);
  }

  async updateServiceProfile(ownerId: string, pageId: string, serviceId: string, dto: UpdateServiceProfileDTO): Promise<ApiResponseEnvelope<BusinessServiceProfile> | ApiErrorEnvelope> {
    const page = await this.repository.getPage(pageId);
    if (!page) return this.error(404, 'BUSINESS_PAGE_NOT_FOUND', 'Business page not found.');
    if (page.ownerId !== ownerId) return this.error(403, 'PAGE_OWNERSHIP_REQUIRED', 'Only the page owner can update service profiles.');
    const item = await this.repository.updateServiceProfile(pageId, serviceId, ownerId, dto);
    if (!item) return this.error(404, 'SERVICE_PROFILE_NOT_FOUND', 'Service profile not found.');
    return this.success(item);
  }

  private success<T>(data: T): ApiResponseEnvelope<T> {
    return { success: true, statusCode: 200, data, meta: { timestamp: new Date().toISOString(), requestId: `req_${Math.random().toString(16).slice(2, 10)}` } };
  }

  private error(statusCode: number, code: string, message: string): ApiErrorEnvelope {
    return { success: false, statusCode, error: { code, message }, meta: { timestamp: new Date().toISOString(), requestId: `req_${Math.random().toString(16).slice(2, 10)}` } };
  }
}
