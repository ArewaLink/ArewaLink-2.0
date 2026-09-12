-- ============================================================================
-- Migration 048: Fraud Detection & Transaction Risk Controls
-- ArewaLink 2.0 Step 52
-- ============================================================================

CREATE TABLE IF NOT EXISTS fraud_risk_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    transaction_id UUID NOT NULL REFERENCES financial_transactions(id) ON DELETE CASCADE,
    correlation_id TEXT NOT NULL,
    idempotency_key TEXT,
    score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
    level VARCHAR(16) NOT NULL CHECK (level IN ('low','medium','high','critical')),
    decision VARCHAR(16) NOT NULL CHECK (decision IN ('allow','review','hold','reject')),
    signals JSONB NOT NULL DEFAULT '[]'::jsonb,
    reason TEXT NOT NULL,
    review_status VARCHAR(16) NOT NULL DEFAULT 'not_required' CHECK (review_status IN ('not_required','open','in_review','resolved','rejected')),
    review_outcome VARCHAR(16),
    reviewer_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
    review_reason TEXT,
    reviewed_at TIMESTAMPTZ,
    evaluated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_fraud_risk_evaluations_transaction ON fraud_risk_evaluations(transaction_id, evaluated_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_risk_evaluations_decision ON fraud_risk_evaluations(decision, review_status, evaluated_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_risk_evaluations_user ON fraud_risk_evaluations(user_id, evaluated_at DESC);

CREATE TABLE IF NOT EXISTS fraud_risk_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    evaluation_id UUID NOT NULL REFERENCES fraud_risk_evaluations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    transaction_id UUID NOT NULL REFERENCES financial_transactions(id) ON DELETE CASCADE,
    event_type VARCHAR(32) NOT NULL CHECK (event_type IN ('evaluated','signal_triggered','review_required','review_resolved','decision_changed')),
    decision VARCHAR(16) NOT NULL CHECK (decision IN ('allow','review','hold','reject')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (evaluation_id, event_type)
);

CREATE INDEX IF NOT EXISTS idx_fraud_risk_events_user ON fraud_risk_events(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_fraud_risk_events_transaction ON fraud_risk_events(transaction_id, occurred_at DESC);
