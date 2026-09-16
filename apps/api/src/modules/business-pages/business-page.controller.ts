import { AuthGuard } from '../auth/auth.guard.ts';
import { BusinessPageService } from './business-page.service.ts';
import {
  CreateBusinessPageDTO,
  CreateCatalogItemDTO,
  CreateServiceProfileDTO,
  UpdateBusinessPageDTO,
  UpdateCatalogItemDTO,
  UpdateServiceProfileDTO,
} from '../../../../../packages/shared-types/src/business-page.ts';

export class BusinessPageController {
  constructor(private service: BusinessPageService = new BusinessPageService()) {}

  async createPage(header: any, body: CreateBusinessPageDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createPage(auth.user.userId, body);
  }

  async getPage(header: any, ownerId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getPageForViewer(auth.user.userId, ownerId);
  }

  async listPages(header: any, filters: Record<string, any> = {}): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.listPages(auth.user.userId, filters);
  }

  async updatePage(header: any, pageId: string, body: UpdateBusinessPageDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.updatePage(auth.user.userId, pageId, body);
  }

  async createCatalogItem(header: any, pageId: string, body: CreateCatalogItemDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createCatalogItem(auth.user.userId, pageId, body);
  }

  async updateCatalogItem(header: any, pageId: string, itemId: string, body: UpdateCatalogItemDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.updateCatalogItem(auth.user.userId, pageId, itemId, body);
  }

  async publishCatalogItem(header: any, pageId: string, itemId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.publishCatalogItem(auth.user.userId, pageId, itemId);
  }

  async createServiceProfile(header: any, pageId: string, body: CreateServiceProfileDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createServiceProfile(auth.user.userId, pageId, body);
  }

  async updateServiceProfile(header: any, pageId: string, serviceId: string, body: UpdateServiceProfileDTO): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.updateServiceProfile(auth.user.userId, pageId, serviceId, body);
  }

  async publishServiceProfile(header: any, pageId: string, serviceId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.publishServiceProfile(auth.user.userId, pageId, serviceId);
  }
}
