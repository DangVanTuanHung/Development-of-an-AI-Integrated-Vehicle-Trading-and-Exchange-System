CREATE TABLE marketplace.exchange_requests (
 id BIGSERIAL PRIMARY KEY,
 public_id UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 initiator_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 recipient_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 offered_listing_id BIGINT NOT NULL REFERENCES marketplace.vehicle_listings(id),
 requested_listing_id BIGINT NOT NULL REFERENCES marketplace.vehicle_listings(id),
 current_offer_id BIGINT,
 status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
   CHECK (status IN ('PENDING','COUNTERED','AGREED','REJECTED','WITHDRAWN','EXPIRED','CANCELLED','COMPLETED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (initiator_id <> recipient_id),
 CHECK (offered_listing_id <> requested_listing_id)
);
CREATE UNIQUE INDEX uq_exchange_open_pair ON marketplace.exchange_requests(initiator_id,offered_listing_id,requested_listing_id)
 WHERE status IN ('PENDING','COUNTERED');
CREATE INDEX idx_exchange_request_initiator ON marketplace.exchange_requests(initiator_id,updated_at DESC);
CREATE INDEX idx_exchange_request_recipient ON marketplace.exchange_requests(recipient_id,updated_at DESC);

CREATE TABLE marketplace.exchange_offers (
 id BIGSERIAL PRIMARY KEY,
 request_id BIGINT NOT NULL REFERENCES marketplace.exchange_requests(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK (version > 0),
 proposer_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 payer_id BIGINT REFERENCES ebike_auth.users(id),
 amount NUMERIC(18,0) NOT NULL DEFAULT 0 CHECK (amount >= 0),
 message VARCHAR(1000),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE (request_id,version),
 CHECK ((amount = 0 AND payer_id IS NULL) OR (amount > 0 AND payer_id IS NOT NULL))
);
ALTER TABLE marketplace.exchange_requests ADD CONSTRAINT fk_exchange_current_offer
 FOREIGN KEY (current_offer_id) REFERENCES marketplace.exchange_offers(id);

CREATE TABLE marketplace.exchange_transactions (
 id BIGSERIAL PRIMARY KEY,
 public_id UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 request_id BIGINT NOT NULL UNIQUE REFERENCES marketplace.exchange_requests(id),
 initiator_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 recipient_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 offered_listing_id BIGINT NOT NULL REFERENCES marketplace.vehicle_listings(id),
 requested_listing_id BIGINT NOT NULL REFERENCES marketplace.vehicle_listings(id),
 agreed_offer_id BIGINT NOT NULL REFERENCES marketplace.exchange_offers(id),
 status VARCHAR(30) NOT NULL DEFAULT 'AGREED'
   CHECK (status IN ('AGREED','VIEWING_PENDING','INSPECTION_PENDING','PAYMENT_PENDING','HANDOVER_PENDING','CANCELLATION_REQUESTED','DISPUTED','CANCELLED','COMPLETED')),
 cancellation_requested_by BIGINT REFERENCES ebike_auth.users(id),
 cancellation_reason VARCHAR(1000),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ,
 CHECK (initiator_id <> recipient_id),
 CHECK (offered_listing_id <> requested_listing_id)
);
CREATE INDEX idx_exchange_tx_initiator ON marketplace.exchange_transactions(initiator_id,updated_at DESC);
CREATE INDEX idx_exchange_tx_recipient ON marketplace.exchange_transactions(recipient_id,updated_at DESC);
CREATE INDEX idx_exchange_tx_offered ON marketplace.exchange_transactions(offered_listing_id,status);
CREATE INDEX idx_exchange_tx_requested ON marketplace.exchange_transactions(requested_listing_id,status);

CREATE TABLE marketplace.exchange_status_history (
 id BIGSERIAL PRIMARY KEY,
 transaction_id BIGINT NOT NULL REFERENCES marketplace.exchange_transactions(id) ON DELETE CASCADE,
 actor_id BIGINT REFERENCES ebike_auth.users(id),
 from_status VARCHAR(30),
 to_status VARCHAR(30) NOT NULL,
 note VARCHAR(1000),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_exchange_history_tx ON marketplace.exchange_status_history(transaction_id,created_at);

CREATE TABLE marketplace.exchange_confirmations (
 id BIGSERIAL PRIMARY KEY,
 transaction_id BIGINT NOT NULL REFERENCES marketplace.exchange_transactions(id) ON DELETE CASCADE,
 user_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 kind VARCHAR(20) NOT NULL CHECK (kind IN ('INSPECTION','PAYMENT','HANDOVER')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE (transaction_id,user_id,kind)
);

ALTER TABLE marketplace.vehicle_listings DROP CONSTRAINT IF EXISTS vehicle_listings_status_check;
ALTER TABLE marketplace.vehicle_listings ADD CONSTRAINT vehicle_listings_status_check
 CHECK (status IN ('DRAFT','PENDING_REVIEW','PUBLISHED','RESERVED','SOLD','EXCHANGED','REJECTED','SUSPENDED','EXPIRED','ARCHIVED'));
