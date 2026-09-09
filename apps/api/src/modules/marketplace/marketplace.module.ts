import { MarketplaceController } from './marketplace.controller.ts';
import { MarketplaceService } from './marketplace.service.ts';

export class MarketplaceModule {
  private static controller?: MarketplaceController;
  private static service?: MarketplaceService;

  static getService() {
    if (!this.service) this.service = new MarketplaceService();
    return this.service;
  }

  static getController() {
    if (!this.controller) this.controller = new MarketplaceController(this.getService());
    return this.controller;
  }
}
