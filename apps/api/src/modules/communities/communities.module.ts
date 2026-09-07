import { CommunitiesController } from './communities.controller.ts';
import { CommunitiesService } from './communities.service.ts';
import { InMemoryCommunityRepository } from './communities.repository.ts';
import { PostgresCommunityRepository } from './postgres-community.repository.ts';

export class CommunitiesModule {
    public static readonly moduleName = 'CommunitiesModule';
    private static serviceInstance: CommunitiesService;
    private static controllerInstance: CommunitiesController;
    public static getService(): CommunitiesService { if (!this.serviceInstance) { const repository = process.env.COMMUNITY_REPOSITORY === 'postgres' ? new PostgresCommunityRepository() : new InMemoryCommunityRepository(); this.serviceInstance = new CommunitiesService(repository); } return this.serviceInstance; }
    public static getController(): CommunitiesController { if (!this.controllerInstance) this.controllerInstance = new CommunitiesController(this.getService()); return this.controllerInstance; }
}
