import { AuthStore } from '../auth/auth.store.ts';
import {
  CoinAccount,
  CoinLedgerEntry,
  CoinMutationResult,
  CoinMutationRequest,
  Wallet,
  WalletLedgerEntry,
  WalletMutationRequest,
  WalletMutationResult,
} from '../../../../../packages/shared-types/src/wallet.ts';
import { PostgresWalletRepository, WalletRepository } from './wallet.repository.ts';

export class WalletService {
  constructor(
    private store: AuthStore = AuthStore.getInstance(),
    private repository: WalletRepository = new PostgresWalletRepository(),
  ) {}

  async getWallet(userId: string, currency: string = 'NGN'): Promise<Wallet> {
    const account = this.store.findAccountById(userId);
    if (!account) throw new Error('WALLET_ACCESS_DENIED');
    const wallet = await this.repository.getWalletByUser(userId, currency);
    if (!wallet) return this.repository.createOrGetWallet(userId, currency);
    return wallet;
  }

  async createOrGetWallet(userId: string, currency: string = 'NGN'): Promise<Wallet> {
    const account = this.store.findAccountById(userId);
    if (!account) throw new Error('WALLET_ACCESS_DENIED');
    return this.repository.createOrGetWallet(userId, currency);
  }

  async creditWallet(request: WalletMutationRequest): Promise<WalletMutationResult> {
    this.assertAccountAccess(request.userId);
    const currency = normalizeCurrency(request.currency ?? 'NGN');
    const amountMinor = toPositiveBigInt(request.amountMinor, 'amountMinor');
    const referenceId = request.referenceId?.trim();
    if (!referenceId) throw new Error('INVALID_REFERENCE');

    return this.repository.creditWallet(request.userId, currency, amountMinor, referenceId, request.reason, request.metadata);
  }

  async debitWallet(request: WalletMutationRequest): Promise<WalletMutationResult> {
    this.assertAccountAccess(request.userId);
    const currency = normalizeCurrency(request.currency ?? 'NGN');
    const amountMinor = toPositiveBigInt(request.amountMinor, 'amountMinor');
    const referenceId = request.referenceId?.trim();
    if (!referenceId) throw new Error('INVALID_REFERENCE');

    return this.repository.debitWallet(request.userId, currency, amountMinor, referenceId, request.reason, request.metadata);
  }

  async getWalletLedger(userId: string, currency: string = 'NGN'): Promise<WalletLedgerEntry[]> {
    this.assertAccountAccess(userId);
    const wallet = await this.repository.getWalletByUser(userId, currency);
    if (!wallet) return [];
    return this.repository.getWalletLedger(wallet.id);
  }

  async getCoinAccount(userId: string): Promise<CoinAccount> {
    this.assertAccountAccess(userId);
    const account = await this.repository.getCoinAccountByUser(userId);
    if (!account) return this.repository.createOrGetCoinAccount(userId);
    return account;
  }

  async createOrGetCoinAccount(userId: string): Promise<CoinAccount> {
    this.assertAccountAccess(userId);
    return this.repository.createOrGetCoinAccount(userId);
  }

  async creditCoins(request: CoinMutationRequest): Promise<CoinMutationResult> {
    this.assertAccountAccess(request.userId);
    const amount = toPositiveBigInt(request.amount, 'amount');
    const referenceId = request.referenceId?.trim();
    if (!referenceId) throw new Error('INVALID_REFERENCE');

    return this.repository.creditCoins(request.userId, amount, referenceId, request.reason, request.metadata);
  }

  async debitCoins(request: CoinMutationRequest): Promise<CoinMutationResult> {
    this.assertAccountAccess(request.userId);
    const amount = toPositiveBigInt(request.amount, 'amount');
    const referenceId = request.referenceId?.trim();
    if (!referenceId) throw new Error('INVALID_REFERENCE');

    return this.repository.debitCoins(request.userId, amount, referenceId, request.reason, request.metadata);
  }

  async getCoinLedger(userId: string): Promise<CoinLedgerEntry[]> {
    this.assertAccountAccess(userId);
    const account = await this.repository.getCoinAccountByUser(userId);
    if (!account) return [];
    return this.repository.getCoinLedger(account.id);
  }

  private assertAccountAccess(userId: string): void {
    const account = this.store.findAccountById(userId);
    if (!account) throw new Error('WALLET_ACCESS_DENIED');
  }
}

function normalizeCurrency(currency?: string): string {
  const value = (currency || 'NGN').trim().toUpperCase();
  if (!value || !/^[A-Z]{3}$/.test(value)) throw new Error('INVALID_CURRENCY');
  return value;
}

function toPositiveBigInt(value: bigint | number | string, field: string): bigint {
  if (typeof value === 'bigint') {
    if (value <= 0n) throw new Error(`${field}_INVALID`);
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value <= 0) throw new Error(`${field}_INVALID`);
    return BigInt(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) throw new Error(`${field}_INVALID`);
    const parsed = BigInt(trimmed);
    if (parsed <= 0n) throw new Error(`${field}_INVALID`);
    return parsed;
  }
  throw new Error(`${field}_INVALID`);
}
