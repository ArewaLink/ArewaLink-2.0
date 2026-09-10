import { AuthStore } from '../auth/auth.store.ts';
import { AdvertisingController } from './advertising.controller.ts';
import { PostgresAdvertisingRepository } from './advertising.repository.ts';
import { AdvertisingService } from './advertising.service.ts';

export class AdvertisingModule {
  private static service?: AdvertisingService;
  private static controller?: AdvertisingController;

  static getService(): AdvertisingService {
    if (!this.service) this.service = new AdvertisingService(AuthStore.getInstance(), new PostgresAdvertisingRepository());
    return this.service;
  }

  static getController(): AdvertisingController {
    if (!this.controller) this.controller = new AdvertisingController(this.getService());
    return this.controller;
  }
}
