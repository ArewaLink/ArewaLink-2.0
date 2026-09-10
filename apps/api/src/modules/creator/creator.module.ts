import { AuthStore } from '../auth/auth.store.ts';
import { CreatorController } from './creator.controller.ts';
import { PostgresCreatorRepository } from './creator.repository.ts';
import { CreatorService } from './creator.service.ts';

export class CreatorModule {
  private static service?: CreatorService;
  private static controller?: CreatorController;
  static getService(): CreatorService { if (!this.service) this.service = new CreatorService(AuthStore.getInstance(), new PostgresCreatorRepository()); return this.service; }
  static getController(): CreatorController { if (!this.controller) this.controller = new CreatorController(this.getService()); return this.controller; }
}
