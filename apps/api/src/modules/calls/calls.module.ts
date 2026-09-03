import { CallsService } from './calls.service.ts';
import { CallsController } from './calls.controller.ts';

/**
 * Calls Module for ArewaLink 2.0 (Step 12: Voice & Video Calling Foundation)
 */
export class CallsModule {
  public static readonly moduleName = 'CallsModule';

  private static serviceInstance: CallsService;
  private static controllerInstance: CallsController;

  public static getService(): CallsService {
    if (!this.serviceInstance) {
      this.serviceInstance = new CallsService();
    }
    return this.serviceInstance;
  }

  public static getController(): CallsController {
    if (!this.controllerInstance) {
      this.controllerInstance = new CallsController(this.getService());
    }
    return this.controllerInstance;
  }
}
