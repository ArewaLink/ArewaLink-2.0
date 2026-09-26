-- Migration 050: Scope analytics idempotency to the event owner.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE analytics_events
    ADD COLUMN IF NOT EXISTS idempotency_scope TEXT;

UPDATE analytics_events
SET idempotency_scope = CASE
    WHEN actor_user_id IS NOT NULL THEN 'user:' || encode(digest(lower(actor_user_id::text), 'sha256'), 'hex')
    WHEN anonymous_id IS NOT NULL THEN 'anonymous:' || encode(digest(anonymous_id, 'sha256'), 'hex')
    WHEN session_id IS NOT NULL THEN 'session:' || encode(digest(session_id, 'sha256'), 'hex')
    ELSE 'legacy:' || id::text
END
WHERE idempotency_key IS NOT NULL AND idempotency_scope IS NULL;

ALTER TABLE analytics_events
    DROP CONSTRAINT IF EXISTS analytics_events_idempotency_key_key;

ALTER TABLE analytics_events
    DROP CONSTRAINT IF EXISTS chk_analytics_events_idempotency_scope,
    ADD CONSTRAINT chk_analytics_events_idempotency_scope
    CHECK ((idempotency_key IS NULL AND idempotency_scope IS NULL)
        OR (idempotency_key IS NOT NULL AND idempotency_scope IS NOT NULL));

DROP INDEX IF EXISTS idx_analytics_events_user_idempotency_key;
DROP INDEX IF EXISTS idx_analytics_events_anonymous_idempotency_key;
DROP INDEX IF EXISTS idx_analytics_events_session_idempotency_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_analytics_events_idempotency_scope_key
    ON analytics_events(idempotency_scope, idempotency_key)
    WHERE idempotency_key IS NOT NULL;