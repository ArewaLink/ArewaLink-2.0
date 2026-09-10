import { AuthStore } from '../auth/auth.store.ts';
import { PostgresPaymentRepository } from './payment.repository.ts';
import { PaymentController } from './payment.controller.ts';
import { PaymentService } from './payment.service.ts';

export class PaymentModule {
  private static controller?: PaymentController;
  private static service?: PaymentService;

  static getService(): PaymentService {
    if (!this.service) this.service = new PaymentService(AuthStore.getInstance(), new PostgresPaymentRepository());
    return this.service;
  }

  static getController(): PaymentController {
    if (!this.controller) this.controller = new PaymentController(this.getService());
    return this.controller;
  }
}
