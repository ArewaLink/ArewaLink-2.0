-- ============================================================================
-- Migration 018: Status audience controls and immutable audience snapshots
-- ============================================================================

ALTER TABLE statuses
    ADD COLUMN IF NOT EXISTS audience_snapshot_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS status_audience_entries (
    status_id UUID NOT NULL REFERENCES statuses(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    entry_type VARCHAR(8) NOT NULL CHECK (entry_type IN ('include', 'exclude')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (status_id, account_id, entry_type)
);

CREATE INDEX IF NOT EXISTS idx_status_audience_entries_account
    ON status_audience_entries(account_id, entry_type, status_id);
CREATE INDEX IF NOT EXISTS idx_status_audience_entries_status
    ON status_audience_entries(status_id, entry_type);
CREATE INDEX IF NOT EXISTS idx_statuses_audience_snapshot
    ON statuses(audience_snapshot_at);

UPDATE statuses
SET audience_snapshot_at = COALESCE(audience_snapshot_at, created_at)
WHERE audience_snapshot_at IS NULL;

INSERT INTO status_audience_entries(status_id, account_id, entry_type)
SELECT s.id, audience.account_id, audience.entry_type
FROM statuses s
CROSS JOIN LATERAL (
    SELECT unnest(s.allowed_user_ids) AS account_id, 'include'::VARCHAR(8) AS entry_type
    UNION ALL
    SELECT unnest(s.excluded_user_ids) AS account_id, 'exclude'::VARCHAR(8) AS entry_type
) AS audience
ON CONFLICT (status_id, account_id, entry_type) DO NOTHING;
