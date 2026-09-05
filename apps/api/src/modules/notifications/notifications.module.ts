import { NotificationsController } from './notifications.controller.ts';
import { NotificationsService } from './notifications.service.ts';
import { PushDeliveryService } from './push-delivery.service.ts';

export class NotificationsModule {
  public static readonly controller = new NotificationsController();
  public static readonly service = NotificationsService.getInstance();
  public static readonly pushDelivery = PushDeliveryService.getInstance();
}

export { NotificationsController, NotificationsService, PushDeliveryService };
