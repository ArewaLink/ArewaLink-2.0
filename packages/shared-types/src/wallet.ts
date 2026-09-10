export type WalletStatus = 'active' | 'suspended' | 'closed';
export type WalletLedgerDirection = 'credit' | 'debit';
export type WalletLedgerEntryType = 'adjustment' | 'transfer' | 'reward' | 'purchase' | 'refund';
export type CoinAccountStatus = 'active' | 'suspended' | 'closed';
export type CoinLedgerDirection = 'credit' | 'debit';
export type CoinLedgerEntryType = 'adjustment' | 'reward' | 'transfer' | 'purchase' | 'refund';

export interface Wallet {
  id: string;
  userId: string;
  currency: string;
  balanceMinor: bigint;
  status: WalletStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WalletLedgerEntry {
  id: string;
  walletId: string;
  referenceId: string;
  entryType: WalletLedgerEntryType;
  direction: WalletLedgerDirection;
  amountMinor: bigint;
  balanceAfterMinor: bigint;
  currency: string;
  description?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface CoinAccount {
  id: string;
  userId: string;
  balance: bigint;
  status: CoinAccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CoinLedgerEntry {
  id: string;
  coinAccountId: string;
  referenceId: string;
  entryType: CoinLedgerEntryType;
  direction: CoinLedgerDirection;
  amount: bigint;
  balanceAfter: bigint;
  reason?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface WalletMutationRequest {
  userId: string;
  currency?: string;
  amountMinor: bigint | number | string;
  referenceId: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface WalletMutationResult {
  wallet: Wallet;
  ledgerEntry: WalletLedgerEntry;
}

export interface CoinMutationRequest {
  userId: string;
  amount: bigint | number | string;
  referenceId: string;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface CoinMutationResult {
  account: CoinAccount;
  ledgerEntry: CoinLedgerEntry;
}
