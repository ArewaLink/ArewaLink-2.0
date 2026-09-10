-- ============================================================================== 
-- Migration 035: Wallets, Coins & Virtual Economy Foundation
-- ArewaLink 2.0 Step 41
-- ============================================================================== 

DO $$ BEGIN
    CREATE TYPE wallet_status AS ENUM ('active', 'suspended', 'closed');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE wallet_ledger_direction AS ENUM ('credit', 'debit');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE wallet_ledger_entry_type AS ENUM ('adjustment', 'transfer', 'reward', 'purchase', 'refund');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE coin_account_status AS ENUM ('active', 'suspended', 'closed');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE coin_ledger_direction AS ENUM ('credit', 'debit');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE coin_ledger_entry_type AS ENUM ('adjustment', 'reward', 'transfer', 'purchase', 'refund');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    currency TEXT NOT NULL DEFAULT 'NGN',
    balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
    status wallet_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (user_id, currency)
);

CREATE TABLE IF NOT EXISTS wallet_ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    reference_id TEXT NOT NULL,
    entry_type wallet_ledger_entry_type NOT NULL DEFAULT 'adjustment',
    direction wallet_ledger_direction NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    balance_after_minor BIGINT NOT NULL CHECK (balance_after_minor >= 0),
    currency TEXT NOT NULL DEFAULT 'NGN',
    description TEXT,
    metadata JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (wallet_id, reference_id)
);

CREATE TABLE IF NOT EXISTS coin_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
    status coin_account_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (user_id)
);

CREATE TABLE IF NOT EXISTS coin_ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coin_account_id UUID NOT NULL REFERENCES coin_accounts(id) ON DELETE CASCADE,
    reference_id TEXT NOT NULL,
    entry_type coin_ledger_entry_type NOT NULL DEFAULT 'adjustment',
    direction coin_ledger_direction NOT NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
    reason TEXT,
    metadata JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    UNIQUE (coin_account_id, reference_id)
);

CREATE INDEX IF NOT EXISTS idx_wallets_user_currency ON wallets(user_id, currency);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_wallet_created ON wallet_ledger_entries(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_accounts_user_id ON coin_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_coin_ledger_coin_account_created ON coin_ledger_entries(coin_account_id, created_at DESC);
