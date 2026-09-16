import { AuthStore } from '../auth/auth.store.ts';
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

export interface BusinessPageRepository {
  createPage(ownerId: string, dto: CreateBusinessPageDTO): Promise<BusinessPage>;
  getPage(pageId: string): Promise<BusinessPage | undefined>;
  getPageByOwner(ownerId: string): Promise<BusinessPage | undefined>;
  listPages(query?: BusinessPageListQuery): Promise<BusinessPage[]>;
  updatePage(pageId: string, ownerId: string, dto: UpdateBusinessPageDTO): Promise<BusinessPage | undefined>;
  createCatalogItem(ownerId: string, pageId: string, dto: CreateCatalogItemDTO): Promise<BusinessCatalogItem>;
  getCatalogItem(pageId: string, itemId: string): Promise<BusinessCatalogItem | undefined>;
  listCatalogItems(pageId: string): Promise<BusinessCatalogItem[]>;
  updateCatalogItem(pageId: string, itemId: string, ownerId: string, dto: UpdateCatalogItemDTO): Promise<BusinessCatalogItem | undefined>;
  publishCatalogItem(pageId: string, itemId: string, ownerId: string): Promise<BusinessCatalogItem | undefined>;
  createServiceProfile(ownerId: string, pageId: string, dto: CreateServiceProfileDTO): Promise<BusinessServiceProfile>;
  getServiceProfile(pageId: string, serviceId: string): Promise<BusinessServiceProfile | undefined>;
  listServiceProfiles(pageId: string): Promise<BusinessServiceProfile[]>;
  updateServiceProfile(pageId: string, serviceId: string, ownerId: string, dto: UpdateServiceProfileDTO): Promise<BusinessServiceProfile | undefined>;
  publishServiceProfile(pageId: string, serviceId: string, ownerId: string): Promise<BusinessServiceProfile | undefined>;
}

export class InMemoryBusinessPageRepository implements BusinessPageRepository {
  private pages = new Map<string, BusinessPage>();
  private ownerIndex = new Map<string, string>();
  private catalog = new Map<string, BusinessCatalogItem>();
  private catalogIndex = new Map<string, Set<string>>();
  private services = new Map<string, BusinessServiceProfile>();
  private serviceIndex = new Map<string, Set<string>>();

  constructor(private store: AuthStore = AuthStore.getInstance()) {}

  async createPage(ownerId: string, dto: CreateBusinessPageDTO): Promise<BusinessPage> {
    const existing = this.getPageByOwner(ownerId);
    const resolved = await existing;
    if (resolved) {
      return resolved;
    }
    const now = new Date().toISOString();
    const page: BusinessPage = {
      id: `page_${ownerId}_${Date.now()}`,
      ownerId,
      businessId: dto.businessId,
      slug: dto.slug.trim(),
      displayName: dto.displayName.trim(),
      tagline: dto.tagline,
      description: dto.description,
      category: dto.category,
      location: dto.location,
      website: dto.website,
      publicContact: dto.publicContact,
      visibility: dto.visibility || 'public',
      verificationState: 'unverified',
      createdAt: now,
      updatedAt: now,
    };
    this.pages.set(page.id, structuredClone(page));
    this.ownerIndex.set(ownerId, page.id);
    return structuredClone(page);
  }

  async getPage(pageId: string): Promise<BusinessPage | undefined> {
    const found = this.pages.get(pageId);
    return found ? structuredClone(found) : undefined;
  }

  async getPageByOwner(ownerId: string): Promise<BusinessPage | undefined> {
    const pageId = this.ownerIndex.get(ownerId);
    if (!pageId) return undefined;
    return this.getPage(pageId);
  }

  async listPages(query?: BusinessPageListQuery): Promise<BusinessPage[]> {
    const items = [...this.pages.values()]
      .filter((page) => {
        if (!query) return true;
        const q = (query.q || '').trim().toLowerCase();
        const matchesQuery = !q || [page.displayName, page.tagline, page.description, page.category, page.location].filter(Boolean).some((value) => String(value).toLowerCase().includes(q));
        const matchesCategory = !query.category || page.category === query.category;
        const matchesLocation = !query.location || page.location === query.location;
        return matchesQuery && matchesCategory && matchesLocation;
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    const offset = query?.offset ?? 0;
    const limit = query?.limit ?? items.length;
    return items.slice(offset, offset + limit);
  }

  async updatePage(pageId: string, ownerId: string, dto: UpdateBusinessPageDTO): Promise<BusinessPage | undefined> {
    const current = this.pages.get(pageId);
    if (!current || current.ownerId !== ownerId) return undefined;
    const updated: BusinessPage = {
      ...current,
      ...dto,
      slug: dto.slug ? dto.slug.trim() : current.slug,
      displayName: dto.displayName ? dto.displayName.trim() : current.displayName,
      visibility: dto.visibility || current.visibility,
      updatedAt: new Date().toISOString(),
    };
    this.pages.set(pageId, updated);
    return structuredClone(updated);
  }

  async createCatalogItem(ownerId: string, pageId: string, dto: CreateCatalogItemDTO): Promise<BusinessCatalogItem> {
    const page = this.pages.get(pageId);
    if (!page || page.ownerId !== ownerId) throw new Error('PAGE_NOT_FOUND_OR_UNAUTHORIZED');
    const now = new Date().toISOString();
    const item: BusinessCatalogItem = {
      id: `catalog_${pageId}_${Date.now()}`,
      pageId,
      ownerId,
      title: dto.title.trim(),
      description: dto.description,
      category: dto.category,
      priceCurrency: dto.priceCurrency,
      priceAmount: dto.priceAmount,
      unitLabel: dto.unitLabel,
      tags: dto.tags || [],
      status: dto.status || 'draft',
      visibility: dto.visibility || 'public',
      createdAt: now,
      updatedAt: now,
    };
    this.catalog.set(item.id, structuredClone(item));
    if (!this.catalogIndex.has(pageId)) this.catalogIndex.set(pageId, new Set());
    this.catalogIndex.get(pageId)!.add(item.id);
    return structuredClone(item);
  }

  async getCatalogItem(pageId: string, itemId: string): Promise<BusinessCatalogItem | undefined> {
    const item = this.catalog.get(itemId);
    if (!item || item.pageId !== pageId) return undefined;
    return structuredClone(item);
  }

  async listCatalogItems(pageId: string): Promise<BusinessCatalogItem[]> {
    const ids = this.catalogIndex.get(pageId) || new Set();
    return [...ids]
      .map((id) => this.catalog.get(id))
      .filter((item): item is BusinessCatalogItem => !!item)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateCatalogItem(pageId: string, itemId: string, ownerId: string, dto: UpdateCatalogItemDTO): Promise<BusinessCatalogItem | undefined> {
    const item = this.catalog.get(itemId);
    if (!item || item.pageId !== pageId || item.ownerId !== ownerId) return undefined;
    const updated: BusinessCatalogItem = {
      ...item,
      ...dto,
      title: dto.title ? dto.title.trim() : item.title,
      tags: dto.tags || item.tags,
      status: dto.status || item.status,
      visibility: dto.visibility || item.visibility,
      updatedAt: new Date().toISOString(),
    };
    this.catalog.set(itemId, updated);
    return structuredClone(updated);
  }

  async publishCatalogItem(pageId: string, itemId: string, ownerId: string): Promise<BusinessCatalogItem | undefined> {
    const item = this.catalog.get(itemId);
    if (!item || item.pageId !== pageId || item.ownerId !== ownerId) return undefined;
    const updated = { ...item, status: 'published' as const, publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    this.catalog.set(itemId, updated);
    return structuredClone(updated);
  }

  async createServiceProfile(ownerId: string, pageId: string, dto: CreateServiceProfileDTO): Promise<BusinessServiceProfile> {
    const page = this.pages.get(pageId);
    if (!page || page.ownerId !== ownerId) throw new Error('PAGE_NOT_FOUND_OR_UNAUTHORIZED');
    const now = new Date().toISOString();
    const service: BusinessServiceProfile = {
      id: `service_${pageId}_${Date.now()}`,
      pageId,
      ownerId,
      name: dto.name.trim(),
      description: dto.description,
      category: dto.category,
      basePrice: dto.basePrice,
      priceCurrency: dto.priceCurrency,
      durationMinutes: dto.durationMinutes,
      serviceArea: dto.serviceArea,
      status: dto.status || 'draft',
      visibility: dto.visibility || 'public',
      createdAt: now,
      updatedAt: now,
    };
    this.services.set(service.id, structuredClone(service));
    if (!this.serviceIndex.has(pageId)) this.serviceIndex.set(pageId, new Set());
    this.serviceIndex.get(pageId)!.add(service.id);
    return structuredClone(service);
  }

  async getServiceProfile(pageId: string, serviceId: string): Promise<BusinessServiceProfile | undefined> {
    const item = this.services.get(serviceId);
    if (!item || item.pageId !== pageId) return undefined;
    return structuredClone(item);
  }

  async listServiceProfiles(pageId: string): Promise<BusinessServiceProfile[]> {
    const ids = this.serviceIndex.get(pageId) || new Set();
    return [...ids]
      .map((id) => this.services.get(id))
      .filter((item): item is BusinessServiceProfile => !!item)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async updateServiceProfile(pageId: string, serviceId: string, ownerId: string, dto: UpdateServiceProfileDTO): Promise<BusinessServiceProfile | undefined> {
    const item = this.services.get(serviceId);
    if (!item || item.pageId !== pageId || item.ownerId !== ownerId) return undefined;
    const updated: BusinessServiceProfile = {
      ...item,
      ...dto,
      name: dto.name ? dto.name.trim() : item.name,
      status: dto.status || item.status,
      visibility: dto.visibility || item.visibility,
      updatedAt: new Date().toISOString(),
    };
    this.services.set(serviceId, updated);
    return structuredClone(updated);
  }

  async publishServiceProfile(pageId: string, serviceId: string, ownerId: string): Promise<BusinessServiceProfile | undefined> {
    const item = this.services.get(serviceId);
    if (!item || item.pageId !== pageId || item.ownerId !== ownerId) return undefined;
    const updated = { ...item, status: 'published' as const, publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    this.services.set(serviceId, updated);
    return structuredClone(updated);
  }
}
