ALTER TABLE marketplace.viewing_requests ADD COLUMN buyer_note VARCHAR(1000), ADD COLUMN negotiation JSONB;
ALTER TABLE marketplace.appointment_proposals ADD COLUMN expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '24 hours';
UPDATE marketplace.appointment_proposals SET expires_at=least(created_at+interval '24 hours',starts_at);
CREATE INDEX idx_viewing_proposal_expiry ON marketplace.appointment_proposals(expires_at) WHERE status='PENDING';
