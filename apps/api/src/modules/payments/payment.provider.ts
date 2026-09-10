import { PaymentProvider } from '../../../../../packages/shared-types/src/payment.ts';

export type { PaymentProvider };

export class UnconfiguredPaymentProvider implements PaymentProvider {
  constructor(public readonly name: string) {}

  async initializePayment(): Promise<{ providerReference?: string }> {
    throw new Error('PAYMENT_PROVIDER_NOT_CONFIGURED');
  }

  async verifyPayment(): Promise<{ status: 'processing' | 'successful' | 'failed' | 'cancelled' | 'reversed'; providerReference: string }> {
    throw new Error('PAYMENT_PROVIDER_NOT_CONFIGURED');
  }

  async verifyWebhook(): Promise<never> {
    throw new Error('PAYMENT_PROVIDER_NOT_CONFIGURED');
  }
}
