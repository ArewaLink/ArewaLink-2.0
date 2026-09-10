import { Pool } from 'pg';
import { AuthStore } from '../auth/auth.store.ts';
import { getDatabasePool } from '../database/database.provider.ts';
import {
  CoinAccount,
  CoinLedgerEntry,
  CoinMutationResult,
  Wallet,
  WalletLedgerEntry,
  WalletMutationResult,
} from '../../../../../packages/shared-types/src/wallet.ts';

export interface WalletRepository {
  getWallet(walletId: string): Promise<Wallet | undefined>;
  getWalletByUser(userId: string, currency?: string): Promise<Wallet | undefined>;
  createOrGetWallet(userId: string, currency?: string): Promise<Wallet>;
  getWalletLedger(walletId: string): Promise<WalletLedgerEntry[]>;
  creditWallet(userId: string, currency: string, amountMinor: bigint, referenceId: string, description?: string, metadata?: Record<string, unknown>): Promise<WalletMutationResult>;
  debitWallet(userId: string, currency: string, amountMinor: bigint, referenceId: string, description?: string, metadata?: Record<string, unknown>): Promise<WalletMutationResult>;
  getCoinAccount(accountId: string): Promise<CoinAccount | undefined>;
  getCoinAccountByUser(userId: string): Promise<CoinAccount | undefined>;
  createOrGetCoinAccount(userId: string): Promise<CoinAccount>;
  getCoinLedger(coinAccountId: string): Promise<CoinLedgerEntry[]>;
  creditCoins(userId: string, amount: bigint, referenceId: string, reason?: string, metadata?: Record<string, unknown>): Promise<CoinMutationResult>;
  debitCoins(userId: string, amount: bigint, referenceId: string, reason?: string, metadata?: Record<string, unknown>): Promise<CoinMutationResult>;
}

function normalizeCurrency(currency?: string): string {
  const value = (currency || 'NGN').trim().toUpperCase();
  if (!value || !/^[A-Z]{3}$/.test(value)) throw new Error('INVALID_CURRENCY');
  return value;
}

function toBigInt(value: bigint | number | string, label: string): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) throw new Error(`${label}_INVALID`);
    return BigInt(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) throw new Error(`${label}_INVALID`);
    return BigInt(trimmed);
  }
  throw new Error(`${label}_INVALID`);
}

function fromDbBigInt(value: string | number | bigint | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) throw new Error('INVALID_AMOUNT');
    return BigInt(value);
  }
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) throw new Error('INVALID_AMOUNT');
  return BigInt(trimmed);
}

function parseWalletRow(row: any): Wallet {
  return {
    id: row.id,
    userId: row.user_id,
    currency: row.currency,
    balanceMinor: fromDbBigInt(row.balance_minor),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseWalletLedgerRow(row: any): WalletLedgerEntry {
  return {
    id: row.id,
    walletId: row.wallet_id,
    referenceId: row.reference_id,
    entryType: row.entry_type,
    direction: row.direction,
    amountMinor: fromDbBigInt(row.amount_minor),
    balanceAfterMinor: fromDbBigInt(row.balance_after_minor),
    currency: row.currency,
    description: row.description ?? undefined,
    metadata: row.metadata ?? undefined,
    createdAt: row.created_at,
  };
}

function parseCoinAccountRow(row: any): CoinAccount {
  return {
    id: row.id,
    userId: row.user_id,
    balance: fromDbBigInt(row.balance),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseCoinLedgerRow(row: any): CoinLedgerEntry {
  return {
    id: row.id,
    coinAccountId: row.coin_account_id,
    referenceId: row.reference_id,
    entryType: row.entry_type,
    direction: row.direction,
    amount: fromDbBigInt(row.amount),
    balanceAfter: fromDbBigInt(row.balance_after),
    reason: row.reason ?? undefined,
    metadata: row.metadata ?? undefined,
    createdAt: row.created_at,
  };
}

export class InMemoryWalletRepository implements WalletRepository {
  private wallets = new Map<string, Wallet>();
  private walletsByUser = new Map<string, Wallet>();
  private walletLedger = new Map<string, WalletLedgerEntry[]>();
  private coinAccounts = new Map<string, CoinAccount>();
  private coinAccountsByUser = new Map<string, CoinAccount>();
  private coinLedger = new Map<string, CoinLedgerEntry[]>();
  private walletReferenceIndex = new Map<string, string>();
  private coinReferenceIndex = new Map<string, string>();

  constructor(private store: AuthStore = AuthStore.getInstance()) {}

  async getWallet(walletId: string): Promise<Wallet | undefined> {
    const wallet = this.wallets.get(walletId);
    return wallet ? structuredClone(wallet) : undefined;
  }

  async getWalletByUser(userId: string, currency?: string): Promise<Wallet | undefined> {
    const key = `${userId}:${normalizeCurrency(currency)}`;
    const wallet = this.walletsByUser.get(key);
    return wallet ? structuredClone(wallet) : undefined;
  }

  async createOrGetWallet(userId: string, currency: string = 'NGN'): Promise<Wallet> {
    const normalizedCurrency = normalizeCurrency(currency);
    const existing = await this.getWalletByUser(userId, normalizedCurrency);
    if (existing) return existing;

    const now = new Date().toISOString();
    const wallet: Wallet = {
      id: `wallet_${userId}_${normalizedCurrency}_${Date.now()}`,
      userId,
      currency: normalizedCurrency,
      balanceMinor: 0n,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    this.wallets.set(wallet.id, structuredClone(wallet));
    this.walletsByUser.set(`${userId}:${normalizedCurrency}`, structuredClone(wallet));
    this.walletLedger.set(wallet.id, []);
    return structuredClone(wallet);
  }

  async getWalletLedger(walletId: string): Promise<WalletLedgerEntry[]> {
    return [...(this.walletLedger.get(walletId) || [])].map((entry) => structuredClone(entry));
  }

  async creditWallet(userId: string, currency: string, amountMinor: bigint, referenceId: string, description?: string, metadata?: Record<string, unknown>): Promise<WalletMutationResult> {
    const normalizedCurrency = normalizeCurrency(currency);
    let wallet = await this.getWalletByUser(userId, normalizedCurrency);
    if (!wallet) wallet = await this.createOrGetWallet(userId, normalizedCurrency);
    if (wallet.status !== 'active') throw new Error('WALLET_SUSPENDED');
    const safeAmount = amountMinor > 0n ? amountMinor : (() => { throw new Error('INVALID_AMOUNT'); })();
    const key = `${wallet.id}:${referenceId}`;
    if (this.walletReferenceIndex.has(key)) {
      const existing = this.walletLedger.get(wallet.id)?.find((entry) => entry.referenceId === referenceId);
      if (!existing) throw new Error('DUPLICATE_REFERENCE');
      const latestWallet = this.wallets.get(wallet.id)!;
      return { wallet: structuredClone(latestWallet), ledgerEntry: structuredClone(existing) };
    }

    const newBalance = wallet.balanceMinor + safeAmount;
    const entry: WalletLedgerEntry = {
      id: `wallet_ledger_${wallet.id}_${Date.now()}`,
      walletId: wallet.id,
      referenceId,
      entryType: 'adjustment',
      direction: 'credit',
      amountMinor: safeAmount,
      balanceAfterMinor: newBalance,
      currency: wallet.currency,
      description,
      metadata,
      createdAt: new Date().toISOString(),
    };

    wallet.balanceMinor = newBalance;
    wallet.updatedAt = new Date().toISOString();
    this.wallets.set(wallet.id, structuredClone(wallet));
    this.walletsByUser.set(`${userId}:${normalizedCurrency}`, structuredClone(wallet));
    const ledger = this.walletLedger.get(wallet.id) || [];
    ledger.push(entry);
    this.walletLedger.set(wallet.id, ledger);
    this.walletReferenceIndex.set(key, entry.id);
    return { wallet: structuredClone(wallet), ledgerEntry: structuredClone(entry) };
  }

  async debitWallet(userId: string, currency: string, amountMinor: bigint, referenceId: string, description?: string, metadata?: Record<string, unknown>): Promise<WalletMutationResult> {
    const normalizedCurrency = normalizeCurrency(currency);
    let wallet = await this.getWalletByUser(userId, normalizedCurrency);
    if (!wallet) wallet = await this.createOrGetWallet(userId, normalizedCurrency);
    if (wallet.status !== 'active') throw new Error('WALLET_SUSPENDED');
    const safeAmount = amountMinor > 0n ? amountMinor : (() => { throw new Error('INVALID_AMOUNT'); })();
    const key = `${wallet.id}:${referenceId}`;
    if (this.walletReferenceIndex.has(key)) {
      const existing = this.walletLedger.get(wallet.id)?.find((entry) => entry.referenceId === referenceId);
      if (!existing) throw new Error('DUPLICATE_REFERENCE');
      const latestWallet = this.wallets.get(wallet.id)!;
      return { wallet: structuredClone(latestWallet), ledgerEntry: structuredClone(existing) };
    }

    if (wallet.balanceMinor < safeAmount) throw new Error('INSUFFICIENT_BALANCE');
    const newBalance = wallet.balanceMinor - safeAmount;
    const entry: WalletLedgerEntry = {
      id: `wallet_ledger_${wallet.id}_${Date.now()}`,
      walletId: wallet.id,
      referenceId,
      entryType: 'adjustment',
      direction: 'debit',
      amountMinor: safeAmount,
      balanceAfterMinor: newBalance,
      currency: wallet.currency,
      description,
      metadata,
      createdAt: new Date().toISOString(),
    };

    wallet.balanceMinor = newBalance;
    wallet.updatedAt = new Date().toISOString();
    this.wallets.set(wallet.id, structuredClone(wallet));
    this.walletsByUser.set(`${userId}:${normalizedCurrency}`, structuredClone(wallet));
    const ledger = this.walletLedger.get(wallet.id) || [];
    ledger.push(entry);
    this.walletLedger.set(wallet.id, ledger);
    this.walletReferenceIndex.set(key, entry.id);
    return { wallet: structuredClone(wallet), ledgerEntry: structuredClone(entry) };
  }

  async getCoinAccount(accountId: string): Promise<CoinAccount | undefined> {
    const account = this.coinAccounts.get(accountId);
    return account ? structuredClone(account) : undefined;
  }

  async getCoinAccountByUser(userId: string): Promise<CoinAccount | undefined> {
    const account = this.coinAccountsByUser.get(userId);
    return account ? structuredClone(account) : undefined;
  }

  async createOrGetCoinAccount(userId: string): Promise<CoinAccount> {
    const existing = await this.getCoinAccountByUser(userId);
    if (existing) return existing;

    const now = new Date().toISOString();
    const account: CoinAccount = {
      id: `coin_account_${userId}_${Date.now()}`,
      userId,
      balance: 0n,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    this.coinAccounts.set(account.id, structuredClone(account));
    this.coinAccountsByUser.set(userId, structuredClone(account));
    this.coinLedger.set(account.id, []);
    return structuredClone(account);
  }

  async getCoinLedger(coinAccountId: string): Promise<CoinLedgerEntry[]> {
    return [...(this.coinLedger.get(coinAccountId) || [])].map((entry) => structuredClone(entry));
  }

  async creditCoins(userId: string, amount: bigint, referenceId: string, reason?: string, metadata?: Record<string, unknown>): Promise<CoinMutationResult> {
    let account = await this.getCoinAccountByUser(userId);
    if (!account) account = await this.createOrGetCoinAccount(userId);
    if (account.status !== 'active') throw new Error('COIN_ACCOUNT_SUSPENDED');
    const safeAmount = toBigInt(amount, 'COIN_AMOUNT');
    if (safeAmount <= 0n) throw new Error('INVALID_AMOUNT');

    const key = `${account.id}:${referenceId}`;
    if (this.coinReferenceIndex.has(key)) {
      const existing = this.coinLedger.get(account.id)?.find((entry) => entry.referenceId === referenceId);
      if (!existing) throw new Error('DUPLICATE_REFERENCE');
      const latest = this.coinAccounts.get(account.id)!;
      return { account: structuredClone(latest), ledgerEntry: structuredClone(existing) };
    }

    const newBalance = account.balance + safeAmount;
    const entry: CoinLedgerEntry = {
      id: `coin_ledger_${account.id}_${Date.now()}`,
      coinAccountId: account.id,
      referenceId,
      entryType: 'reward',
      direction: 'credit',
      amount: safeAmount,
      balanceAfter: newBalance,
      reason,
      metadata,
      createdAt: new Date().toISOString(),
    };

    account.balance = newBalance;
    account.updatedAt = new Date().toISOString();
    this.coinAccounts.set(account.id, structuredClone(account));
    this.coinAccountsByUser.set(userId, structuredClone(account));
    const ledger = this.coinLedger.get(account.id) || [];
    ledger.push(entry);
    this.coinLedger.set(account.id, ledger);
    this.coinReferenceIndex.set(key, entry.id);
    return { account: structuredClone(account), ledgerEntry: structuredClone(entry) };
  }

  async debitCoins(userId: string, amount: bigint, referenceId: string, reason?: string, metadata?: Record<string, unknown>): Promise<CoinMutationResult> {
    let account = await this.getCoinAccountByUser(userId);
    if (!account) account = await this.createOrGetCoinAccount(userId);
    if (account.status !== 'active') throw new Error('COIN_ACCOUNT_SUSPENDED');
    const safeAmount = toBigInt(amount, 'COIN_AMOUNT');
    if (safeAmount <= 0n) throw new Error('INVALID_AMOUNT');

    const key = `${account.id}:${referenceId}`;
    if (this.coinReferenceIndex.has(key)) {
      const existing = this.coinLedger.get(account.id)?.find((entry) => entry.referenceId === referenceId);
      if (!existing) throw new Error('DUPLICATE_REFERENCE');
      const latest = this.coinAccounts.get(account.id)!;
      return { account: structuredClone(latest), ledgerEntry: structuredClone(existing) };
    }

    if (account.balance < safeAmount) throw new Error('INSUFFICIENT_COINS');
    const newBalance = account.balance - safeAmount;
    const entry: CoinLedgerEntry = {
      id: `coin_ledger_${account.id}_${Date.now()}`,
      coinAccountId: account.id,
      referenceId,
      entryType: 'transfer',
      direction: 'debit',
      amount: safeAmount,
      balanceAfter: newBalance,
      reason,
      metadata,
      createdAt: new Date().toISOString(),
    };

    account.balance = newBalance;
    account.updatedAt = new Date().toISOString();
    this.coinAccounts.set(account.id, structuredClone(account));
    this.coinAccountsByUser.set(userId, structuredClone(account));
    const ledger = this.coinLedger.get(account.id) || [];
    ledger.push(entry);
    this.coinLedger.set(account.id, ledger);
    this.coinReferenceIndex.set(key, entry.id);
    return { account: structuredClone(account), ledgerEntry: structuredClone(entry) };
  }
}

export class PostgresWalletRepository implements WalletRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async getWallet(walletId: string): Promise<Wallet | undefined> {
    const result = await this.pool.query('SELECT * FROM wallets WHERE id = $1', [walletId]);
    return result.rows[0] ? parseWalletRow(result.rows[0]) : undefined;
  }

  async getWalletByUser(userId: string, currency?: string): Promise<Wallet | undefined> {
    const safeCurrency = normalizeCurrency(currency ?? 'NGN');
    const result = await this.pool.query('SELECT * FROM wallets WHERE user_id = $1 AND currency = $2', [userId, safeCurrency]);
    return result.rows[0] ? parseWalletRow(result.rows[0]) : undefined;
  }

  async createOrGetWallet(userId: string, currency: string = 'NGN'): Promise<Wallet> {
    const safeCurrency = normalizeCurrency(currency);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO wallets (user_id, currency, balance_minor, status, created_at, updated_at)
         VALUES ($1, $2, 0, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT (user_id, currency) DO NOTHING
         RETURNING *`,
        [userId, safeCurrency],
      );
      const row = result.rows[0] ?? (await client.query('SELECT * FROM wallets WHERE user_id = $1 AND currency = $2', [userId, safeCurrency])).rows[0];
      await client.query('COMMIT');
      return parseWalletRow(row);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getWalletLedger(walletId: string): Promise<WalletLedgerEntry[]> {
    const result = await this.pool.query('SELECT * FROM wallet_ledger_entries WHERE wallet_id = $1 ORDER BY created_at ASC, id ASC', [walletId]);
    return result.rows.map(parseWalletLedgerRow);
  }

  async creditWallet(userId: string, currency: string, amountMinor: bigint, referenceId: string, description?: string, metadata?: Record<string, unknown>): Promise<WalletMutationResult> {
    return this.executeWalletMutation('credit', userId, currency, amountMinor, referenceId, description, metadata);
  }

  async debitWallet(userId: string, currency: string, amountMinor: bigint, referenceId: string, description?: string, metadata?: Record<string, unknown>): Promise<WalletMutationResult> {
    return this.executeWalletMutation('debit', userId, currency, amountMinor, referenceId, description, metadata);
  }

  async getCoinAccount(accountId: string): Promise<CoinAccount | undefined> {
    const result = await this.pool.query('SELECT * FROM coin_accounts WHERE id = $1', [accountId]);
    return result.rows[0] ? parseCoinAccountRow(result.rows[0]) : undefined;
  }

  async getCoinAccountByUser(userId: string): Promise<CoinAccount | undefined> {
    const result = await this.pool.query('SELECT * FROM coin_accounts WHERE user_id = $1', [userId]);
    return result.rows[0] ? parseCoinAccountRow(result.rows[0]) : undefined;
  }

  async createOrGetCoinAccount(userId: string): Promise<CoinAccount> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO coin_accounts (user_id, balance, status, created_at, updated_at)
         VALUES ($1, 0, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT (user_id) DO NOTHING
         RETURNING *`,
        [userId],
      );
      const row = result.rows[0] ?? (await client.query('SELECT * FROM coin_accounts WHERE user_id = $1', [userId])).rows[0];
      await client.query('COMMIT');
      return parseCoinAccountRow(row);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getCoinLedger(coinAccountId: string): Promise<CoinLedgerEntry[]> {
    const result = await this.pool.query('SELECT * FROM coin_ledger_entries WHERE coin_account_id = $1 ORDER BY created_at ASC, id ASC', [coinAccountId]);
    return result.rows.map(parseCoinLedgerRow);
  }

  async creditCoins(userId: string, amount: bigint, referenceId: string, reason?: string, metadata?: Record<string, unknown>): Promise<CoinMutationResult> {
    return this.executeCoinMutation('credit', userId, amount, referenceId, reason, metadata);
  }

  async debitCoins(userId: string, amount: bigint, referenceId: string, reason?: string, metadata?: Record<string, unknown>): Promise<CoinMutationResult> {
    return this.executeCoinMutation('debit', userId, amount, referenceId, reason, metadata);
  }

  private async executeWalletMutation(
    direction: 'credit' | 'debit',
    userId: string,
    currency: string,
    amountMinor: bigint,
    referenceId: string,
    description?: string,
    metadata?: Record<string, unknown>,
  ): Promise<WalletMutationResult> {
    const normalizedCurrency = normalizeCurrency(currency);
    const safeAmount = toBigInt(amountMinor, 'amountMinor');
    if (safeAmount <= 0n) throw new Error('INVALID_AMOUNT');
    if (!referenceId || !referenceId.trim()) throw new Error('INVALID_REFERENCE');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const walletResult = await client.query(
        'SELECT * FROM wallets WHERE user_id = $1 AND currency = $2 FOR UPDATE',
        [userId, normalizedCurrency],
      );
      let walletRow = walletResult.rows[0];
      if (!walletRow) {
        const created = await client.query(
          `INSERT INTO wallets (user_id, currency, balance_minor, status, created_at, updated_at)
           VALUES ($1, $2, 0, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           RETURNING *`,
          [userId, normalizedCurrency],
        );
        walletRow = created.rows[0];
      }

      if (walletRow.status !== 'active') {
        throw new Error('WALLET_SUSPENDED');
      }

      const existingLedger = await client.query(
        'SELECT * FROM wallet_ledger_entries WHERE wallet_id = $1 AND reference_id = $2 FOR UPDATE',
        [walletRow.id, referenceId],
      );
      if (existingLedger.rows[0]) {
        await client.query('COMMIT');
        return { wallet: parseWalletRow(walletRow), ledgerEntry: parseWalletLedgerRow(existingLedger.rows[0]) };
      }

      const currentBalance = fromDbBigInt(walletRow.balance_minor);
      if (direction === 'debit') {
        if (currentBalance < safeAmount) throw new Error('INSUFFICIENT_BALANCE');
      }
      const nextBalance = direction === 'credit' ? currentBalance + safeAmount : currentBalance - safeAmount;
      if (nextBalance < 0n) throw new Error('INSUFFICIENT_BALANCE');

      const updatedWallet = await client.query(
        'UPDATE wallets SET balance_minor = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
        [nextBalance.toString(), walletRow.id],
      );
      const ledgerResult = await client.query(
        `INSERT INTO wallet_ledger_entries (
            wallet_id,
            reference_id,
            entry_type,
            direction,
            amount_minor,
            balance_after_minor,
            currency,
            description,
            metadata,
            created_at
         ) VALUES ($1, $2, 'adjustment', $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
         RETURNING *`,
        [walletRow.id, referenceId, direction, safeAmount.toString(), nextBalance.toString(), normalizedCurrency, description ?? null, JSON.stringify(metadata ?? {})],
      );
      await client.query('COMMIT');
      return { wallet: parseWalletRow(updatedWallet.rows[0]), ledgerEntry: parseWalletLedgerRow(ledgerResult.rows[0]) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async executeCoinMutation(
    direction: 'credit' | 'debit',
    userId: string,
    amount: bigint,
    referenceId: string,
    reason?: string,
    metadata?: Record<string, unknown>,
  ): Promise<CoinMutationResult> {
    const safeAmount = toBigInt(amount, 'amount');
    if (safeAmount <= 0n) throw new Error('INVALID_AMOUNT');
    if (!referenceId || !referenceId.trim()) throw new Error('INVALID_REFERENCE');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const accountResult = await client.query(
        'SELECT * FROM coin_accounts WHERE user_id = $1 FOR UPDATE',
        [userId],
      );
      let accountRow = accountResult.rows[0];
      if (!accountRow) {
        const created = await client.query(
          `INSERT INTO coin_accounts (user_id, balance, status, created_at, updated_at)
           VALUES ($1, 0, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           RETURNING *`,
          [userId],
        );
        accountRow = created.rows[0];
      }

      if (accountRow.status !== 'active') {
        throw new Error('COIN_ACCOUNT_SUSPENDED');
      }

      const existingLedger = await client.query(
        'SELECT * FROM coin_ledger_entries WHERE coin_account_id = $1 AND reference_id = $2 FOR UPDATE',
        [accountRow.id, referenceId],
      );
      if (existingLedger.rows[0]) {
        await client.query('COMMIT');
        return { account: parseCoinAccountRow(accountRow), ledgerEntry: parseCoinLedgerRow(existingLedger.rows[0]) };
      }

      const currentBalance = fromDbBigInt(accountRow.balance);
      if (direction === 'debit') {
        if (currentBalance < safeAmount) throw new Error('INSUFFICIENT_COINS');
      }
      const nextBalance = direction === 'credit' ? currentBalance + safeAmount : currentBalance - safeAmount;
      if (nextBalance < 0n) throw new Error('INSUFFICIENT_COINS');

      const updatedAccount = await client.query(
        'UPDATE coin_accounts SET balance = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
        [nextBalance.toString(), accountRow.id],
      );
      const ledgerResult = await client.query(
        `INSERT INTO coin_ledger_entries (
            coin_account_id,
            reference_id,
            entry_type,
            direction,
            amount,
            balance_after,
            reason,
            metadata,
            created_at
         ) VALUES ($1, $2, 'adjustment', $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
         RETURNING *`,
        [accountRow.id, referenceId, direction, safeAmount.toString(), nextBalance.toString(), reason ?? null, JSON.stringify(metadata ?? {})],
      );
      await client.query('COMMIT');
      return { account: parseCoinAccountRow(updatedAccount.rows[0]), ledgerEntry: parseCoinLedgerRow(ledgerResult.rows[0]) };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
