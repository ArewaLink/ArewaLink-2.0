-- ============================================================================
-- Migration 038: Allow Cancelled Premium Subscriptions to Expire
-- ArewaLink 2.0 Canonical Step 42 corrective migration
-- ============================================================================

CREATE OR REPLACE FUNCTION prevent_invalid_premium_subscription_transition()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'trialing' AND NEW.status NOT IN ('trialing', 'active', 'cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status = 'active' AND NEW.status NOT IN ('active', 'past_due', 'cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status = 'past_due' AND NEW.status NOT IN ('past_due', 'active', 'cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status = 'cancelled' AND NEW.status NOT IN ('cancelled', 'expired') THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    ELSIF OLD.status = 'expired' AND NEW.status <> 'expired' THEN
        RAISE EXCEPTION 'INVALID_PREMIUM_SUBSCRIPTION_TRANSITION';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS premium_subscription_status_transition ON premium_subscriptions;
CREATE TRIGGER premium_subscription_status_transition
BEFORE UPDATE OF status ON premium_subscriptions
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_premium_subscription_transition();
