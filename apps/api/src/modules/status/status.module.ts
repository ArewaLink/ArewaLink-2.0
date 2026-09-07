import { StatusService } from './status.service.ts';
import { StatusController } from './status.controller.ts';
import { PostgresStatusRepository } from './postgres-status.repository.ts';

/**
 * Status Module for ArewaLink 2.0 (Step 13: Status / Stories & Ephemeral Content Foundation)
 */
export class StatusModule {
  public static readonly moduleName = 'StatusModule';

  private static serviceInstance: StatusService;
  private static controllerInstance: StatusController;
  private static postgresRepositoryInstance: PostgresStatusRepository;

  public static getService(): StatusService {
    if (!this.serviceInstance) {
      this.serviceInstance = new StatusService();
    }
    return this.serviceInstance;
  }

  public static getController(): StatusController {
    if (!this.controllerInstance) {
      this.controllerInstance = new StatusController(this.getService());
    }
    return this.controllerInstance;
  }

  public static getPostgresRepository(): PostgresStatusRepository {
    if (!this.postgresRepositoryInstance) {
      this.postgresRepositoryInstance = new PostgresStatusRepository();
    }
    return this.postgresRepositoryInstance;
  }
}
