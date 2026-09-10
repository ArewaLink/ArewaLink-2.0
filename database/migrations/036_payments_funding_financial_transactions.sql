-- ============================================================================
-- Migration 036: Payments, Funding & Financial Transaction Foundation
-- ArewaLink 2.0 Step 42
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE financial_transaction_type AS ENUM ('funding', 'payment', 'refund', 'adjustment', 'authorization', 'reversal');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE financial_transaction_direction AS ENUM ('credit', 'debit');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE financial_transaction_status AS ENUM ('pending', 'processing', 'successful', 'failed', 'cancelled', 'reversed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE payment_webhook_status AS ENUM ('received', 'processing', 'processed', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS financial_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    wallet_id UUID REFERENCES wallets(id) ON DELETE SET NULL,
    transaction_reference TEXT NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL UNIQUE,
    provider_name TEXT,
    provider_reference TEXT,
    transaction_type financial_transaction_type NOT NULL,
    direction financial_transaction_direction NOT NULL,
    status financial_transaction_status NOT NULL DEFAULT 'pending',
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency TEXT NOT NULL DEFAULT 'NGN' CHECK (currency ~ '^[A-Z]{3}$'),
    description TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    failure_code TEXT,
    failure_reason TEXT,
    initiated_by UUID REFERENCES accounts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_name TEXT NOT NULL,
    provider_event_reference TEXT NOT NULL,
    provider_transaction_reference TEXT,
    financial_transaction_id UUID REFERENCES financial_transactions(id) ON DELETE SET NULL,
    status payment_webhook_status NOT NULL DEFAULT 'received',
    payload JSONB NOT NULL DEFAULT '{}'::JSONB,
    processing_attempts INTEGER NOT NULL DEFAULT 0 CHECK (processing_attempts >= 0),
    last_error TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (provider_name, provider_event_reference)
);

CREATE INDEX IF NOT EXISTS idx_financial_transactions_user_created ON financial_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_wallet_created ON financial_transactions(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_provider_reference ON financial_transactions(provider_name, provider_reference);
CREATE INDEX IF NOT EXISTS idx_payment_webhook_events_transaction ON payment_webhook_events(financial_transaction_id);

CREATE OR REPLACE FUNCTION prevent_invalid_financial_transaction_transition()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'pending' AND NEW.status NOT IN ('pending', 'processing', 'successful', 'failed', 'cancelled') THEN
        RAISE EXCEPTION 'INVALID_FINANCIAL_TRANSACTION_TRANSITION';
    ELSIF OLD.status = 'processing' AND NEW.status NOT IN ('processing', 'successful', 'failed', 'cancelled') THEN
        RAISE EXCEPTION 'INVALID_FINANCIAL_TRANSACTION_TRANSITION';
    ELSIF OLD.status = 'successful' AND NEW.status NOT IN ('successful', 'reversed') THEN
        RAISE EXCEPTION 'INVALID_FINANCIAL_TRANSACTION_TRANSITION';
    ELSIF OLD.status IN ('failed', 'cancelled', 'reversed') AND NEW.status <> OLD.status THEN
        RAISE EXCEPTION 'INVALID_FINANCIAL_TRANSACTION_TRANSITION';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS financial_transaction_status_transition ON financial_transactions;
CREATE TRIGGER financial_transaction_status_transition
BEFORE UPDATE OF status ON financial_transactions
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_financial_transaction_transition();
