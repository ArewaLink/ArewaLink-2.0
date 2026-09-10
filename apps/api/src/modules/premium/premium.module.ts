import { AuthStore } from '../auth/auth.store.ts';
import { PostgresPremiumRepository } from './premium.repository.ts';
import { PremiumController } from './premium.controller.ts';
import { PremiumService } from './premium.service.ts';

export class PremiumModule {
  private static service?: PremiumService;
  private static controller?: PremiumController;

  static getService(): PremiumService {
    if (!this.service) this.service = new PremiumService(AuthStore.getInstance(), new PostgresPremiumRepository());
    return this.service;
  }

  static getController(): PremiumController {
    if (!this.controller) this.controller = new PremiumController(this.getService());
    return this.controller;
  }
}
