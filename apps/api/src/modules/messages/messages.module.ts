import { MessagesService } from './messages.service.ts';
import { MessagesController } from './messages.controller.ts';

/**
 * Messages Module for ArewaLink 2.0 (Step 06)
 */
export class MessagesModule {
  public static readonly moduleName = 'MessagesModule';

  private static serviceInstance: MessagesService;
  private static controllerInstance: MessagesController;

  public static getService(): MessagesService {
    if (!this.serviceInstance) {
      this.serviceInstance = new MessagesService();
    }
    return this.serviceInstance;
  }

  public static getController(): MessagesController {
    if (!this.controllerInstance) {
      this.controllerInstance = new MessagesController(this.getService());
    }
    return this.controllerInstance;
  }
}
