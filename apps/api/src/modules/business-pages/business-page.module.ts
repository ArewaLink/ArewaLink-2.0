import { BusinessPageController } from './business-page.controller.ts';
import { BusinessPageService } from './business-page.service.ts';

export class BusinessPageModule {
  private static controller?: BusinessPageController;
  private static service?: BusinessPageService;

  static getService() {
    if (!this.service) this.service = new BusinessPageService();
    return this.service;
  }

  static getController() {
    if (!this.controller) this.controller = new BusinessPageController(this.getService());
    return this.controller;
  }
}
