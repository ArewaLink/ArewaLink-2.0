-- ============================================================================
-- Migration 029: Content moderation and trust operations foundation
-- ============================================================================

CREATE TABLE IF NOT EXISTS moderation_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type VARCHAR(32) NOT NULL CHECK (target_type IN ('account', 'message', 'conversation')),
    target_id UUID NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'actioned', 'dismissed', 'appealed', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_moderation_cases_target ON moderation_cases(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_moderation_cases_status ON moderation_cases(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS moderation_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    target_type VARCHAR(32) NOT NULL CHECK (target_type IN ('account', 'message', 'conversation')),
    target_id UUID NOT NULL,
    category VARCHAR(40) NOT NULL CHECK (category IN ('spam', 'harassment', 'impersonation', 'harmful_content', 'inappropriate_content', 'scam', 'privacy_violation', 'illegal_activity', 'other')),
    reason TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'actioned', 'dismissed', 'appealed', 'resolved')),
    case_id UUID NOT NULL REFERENCES moderation_cases(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMPTZ,
    UNIQUE(reporter_id, target_type, target_id, case_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_moderation_reports_active_duplicate
    ON moderation_reports(reporter_id, target_type, target_id)
    WHERE status NOT IN ('resolved', 'dismissed');

CREATE TABLE IF NOT EXISTS moderation_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL REFERENCES moderation_cases(id) ON DELETE CASCADE,
    actor_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    action VARCHAR(32) NOT NULL CHECK (action IN ('none', 'hide_content', 'restore_content', 'restrict_visibility', 'temporary_restriction')),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS moderation_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL REFERENCES moderation_cases(id) ON DELETE CASCADE,
    target_type VARCHAR(32) NOT NULL CHECK (target_type IN ('account', 'message', 'conversation')),
    target_id UUID NOT NULL,
    attachment_id UUID,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS moderation_content_actions (
    target_type VARCHAR(32) NOT NULL CHECK (target_type IN ('account', 'message', 'conversation')),
    target_id UUID NOT NULL,
    action VARCHAR(32) NOT NULL CHECK (action IN ('none', 'hide_content', 'restore_content', 'restrict_visibility', 'temporary_restriction')),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(target_type, target_id)
);

CREATE TABLE IF NOT EXISTS moderation_appeals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id UUID NOT NULL REFERENCES moderation_cases(id) ON DELETE CASCADE,
    appellant_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'accepted', 'rejected', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMPTZ,
    resolution_reason TEXT,
    CONSTRAINT moderation_appeals_resolution_check CHECK ((status IN ('accepted', 'rejected', 'resolved') AND resolved_at IS NOT NULL) OR status IN ('submitted', 'under_review'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_moderation_appeals_active
    ON moderation_appeals(case_id, appellant_id)
    WHERE status IN ('submitted', 'under_review');
CREATE INDEX IF NOT EXISTS idx_moderation_appeals_status ON moderation_appeals(status, created_at DESC);