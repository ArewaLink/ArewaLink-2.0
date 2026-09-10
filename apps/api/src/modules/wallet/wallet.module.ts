import { AuthStore } from '../auth/auth.store.ts';
import { PostgresWalletRepository } from './wallet.repository.ts';
import { WalletController } from './wallet.controller.ts';
import { WalletService } from './wallet.service.ts';

export class WalletModule {
  private static controller?: WalletController;
  private static service?: WalletService;

  static getService() {
    if (!this.service) this.service = new WalletService(AuthStore.getInstance(), new PostgresWalletRepository());
    return this.service;
  }

  static getController() {
    if (!this.controller) this.controller = new WalletController(this.getService());
    return this.controller;
  }
}
