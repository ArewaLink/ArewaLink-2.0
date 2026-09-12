-- ============================================================================
-- Migration 047: Payments, Billing & Revenue Reconciliation
-- ArewaLink 2.0 Step 51
-- ============================================================================

CREATE TABLE IF NOT EXISTS billing_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    financial_transaction_id UUID NOT NULL UNIQUE REFERENCES financial_transactions(id) ON DELETE RESTRICT,
    product VARCHAR(48) NOT NULL CHECK (product IN ('premium_subscription','coins_purchase','marketplace_purchase','advertising_spend','creator_capability','transactional_account')),
    status VARCHAR(24) NOT NULL CHECK (status IN ('pending','active','paid','failed','cancelled','expired','refunded')),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency VARCHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_billing_records_user_created ON billing_records(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_records_status ON billing_records(status, created_at DESC);

CREATE TABLE IF NOT EXISTS revenue_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    financial_transaction_id UUID NOT NULL UNIQUE REFERENCES financial_transactions(id) ON DELETE RESTRICT,
    gross_amount_minor BIGINT NOT NULL CHECK (gross_amount_minor > 0),
    fee_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (fee_amount_minor >= 0),
    platform_revenue_minor BIGINT NOT NULL DEFAULT 0 CHECK (platform_revenue_minor >= 0),
    payable_amount_minor BIGINT NOT NULL DEFAULT 0 CHECK (payable_amount_minor >= 0),
    currency VARCHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    beneficiary_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (fee_amount_minor + platform_revenue_minor + payable_amount_minor <= gross_amount_minor)
);

CREATE TABLE IF NOT EXISTS payment_refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    financial_transaction_id UUID NOT NULL REFERENCES financial_transactions(id) ON DELETE RESTRICT,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency VARCHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    status VARCHAR(24) NOT NULL CHECK (status IN ('pending','processing','succeeded','failed','unavailable')),
    provider_reference TEXT,
    idempotency_key TEXT NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    UNIQUE (financial_transaction_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_payment_refunds_transaction ON payment_refunds(financial_transaction_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_reconciliations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    financial_transaction_id UUID NOT NULL UNIQUE REFERENCES financial_transactions(id) ON DELETE RESTRICT,
    internal_reference TEXT NOT NULL,
    provider_reference TEXT,
    status VARCHAR(24) NOT NULL CHECK (status IN ('unreconciled','matched','mismatched','resolved')),
    expected_amount_minor BIGINT NOT NULL CHECK (expected_amount_minor > 0),
    observed_amount_minor BIGINT,
    currency VARCHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    mismatch_reason TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_reconciliations_status ON payment_reconciliations(status, created_at DESC);

CREATE TABLE IF NOT EXISTS financial_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    financial_transaction_id UUID NOT NULL REFERENCES financial_transactions(id) ON DELETE RESTRICT,
    event_type VARCHAR(48) NOT NULL,
    idempotency_key TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (financial_transaction_id, event_type, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_financial_audit_events_transaction ON financial_audit_events(financial_transaction_id, occurred_at ASC);
