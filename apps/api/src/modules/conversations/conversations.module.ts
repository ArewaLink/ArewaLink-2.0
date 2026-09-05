import { ConversationsService } from './conversations.service.ts';
import { ConversationsController } from './conversations.controller.ts';

/**
 * Conversations Module for ArewaLink 2.0 (Step 06)
 */
export class ConversationsModule {
  public static readonly moduleName = 'ConversationsModule';

  private static serviceInstance: ConversationsService;
  private static controllerInstance: ConversationsController;

  public static getService(): ConversationsService {
    if (!this.serviceInstance) {
      this.serviceInstance = new ConversationsService();
    }
    return this.serviceInstance;
  }

  public static getController(): ConversationsController {
    if (!this.controllerInstance) {
      this.controllerInstance = new ConversationsController(this.getService());
    }
    return this.controllerInstance;
  }
}
