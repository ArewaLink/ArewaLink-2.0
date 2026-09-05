import { ContactsService } from './contacts.service.ts';
import { ContactsController } from './contacts.controller.ts';

/**
 * Contacts, Relationships, Blocking & User Discovery Module Foundation
 */
export class ContactsModule {
  public static readonly moduleName = 'ContactsModule';

  private static serviceInstance: ContactsService;
  private static controllerInstance: ContactsController;

  public static getService(): ContactsService {
    if (!this.serviceInstance) {
      this.serviceInstance = new ContactsService();
    }
    return this.serviceInstance;
  }

  public static getController(): ContactsController {
    if (!this.controllerInstance) {
      this.controllerInstance = new ContactsController(this.getService());
    }
    return this.controllerInstance;
  }
}

