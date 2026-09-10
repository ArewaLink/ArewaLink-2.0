import { AuthGuard } from '../auth/auth.guard.ts';
import { CreateFinancialTransactionRequest, FinancialTransactionStatus, PaymentProvider } from '../../../../../packages/shared-types/src/payment.ts';
import { PaymentService } from './payment.service.ts';

export class PaymentController {
  constructor(private service: PaymentService = new PaymentService()) {}

  async createTransaction(header: string, request: Omit<CreateFinancialTransactionRequest, 'userId'>): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.createTransaction({ ...request, userId: auth.user.userId, initiatedBy: auth.user.userId });
  }

  async getTransaction(header: string, transactionId: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.getTransaction(auth.user.userId, transactionId);
  }

  async listTransactions(header: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.listTransactions(auth.user.userId);
  }

  async transitionTransaction(header: string, transactionId: string, status: FinancialTransactionStatus, failureCode?: string, failureReason?: string): Promise<any> {
    const auth = AuthGuard.authenticate(header);
    if (!auth.authenticated || !auth.user) return auth.error;
    return this.service.transitionTransaction(auth.user.userId, transactionId, status, failureCode, failureReason);
  }

  async processWebhook(provider: PaymentProvider, signature: string | undefined, payload: Record<string, unknown>): Promise<any> {
    return this.service.processWebhook(provider, signature, payload);
  }
}
