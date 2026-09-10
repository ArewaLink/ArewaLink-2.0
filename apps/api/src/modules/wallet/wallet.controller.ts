import { AuthGuard } from '../auth/auth.guard.ts';
import { WalletService } from './wallet.service.ts';

export class WalletController {
  constructor(private service: WalletService = new WalletService()) {}

  async getWallet(header: any, targetUserId?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    const userId = targetUserId || auth.user.userId;
    if (userId !== auth.user.userId) return AuthGuard.forbiddenError('You can only access your own wallet.');
    return this.service.getWallet(userId);
  }

  async getWalletLedger(header: any, targetUserId?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    const userId = targetUserId || auth.user.userId;
    if (userId !== auth.user.userId) return AuthGuard.forbiddenError('You can only access your own wallet ledger.');
    return this.service.getWalletLedger(userId);
  }

  async getCoinAccount(header: any, targetUserId?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    const userId = targetUserId || auth.user.userId;
    if (userId !== auth.user.userId) return AuthGuard.forbiddenError('You can only access your own coin account.');
    return this.service.getCoinAccount(userId);
  }

  async getCoinLedger(header: any, targetUserId?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    const userId = targetUserId || auth.user.userId;
    if (userId !== auth.user.userId) return AuthGuard.forbiddenError('You can only access your own coin ledger.');
    return this.service.getCoinLedger(userId);
  }
}
