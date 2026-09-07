import { SearchController } from './search.controller.ts';
import { SearchService } from './search.service.ts';

export class SearchModule {
    public static readonly moduleName = 'SearchModule';
    private static serviceInstance: SearchService;
    private static controllerInstance: SearchController;

    public static getService(): SearchService {
        if (!this.serviceInstance) this.serviceInstance = new SearchService();
        return this.serviceInstance;
    }

    public static getController(): SearchController {
        if (!this.controllerInstance) this.controllerInstance = new SearchController(this.getService());
        return this.controllerInstance;
    }
}
