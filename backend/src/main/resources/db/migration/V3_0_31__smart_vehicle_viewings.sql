CREATE TABLE marketplace.viewing_requests (
 id BIGSERIAL PRIMARY KEY, public_id UUID NOT NULL UNIQUE,
 listing_id BIGINT NOT NULL REFERENCES marketplace.vehicle_listings(id),
 buyer_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 seller_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 15 AND 180 AND duration_minutes % 15 = 0),
 status VARCHAR(30) NOT NULL DEFAULT 'PENDING_AVAILABILITY'
   CHECK (status IN ('PENDING_AVAILABILITY','PROPOSED','RENEGOTIATING','MANUAL_NEGOTIATION','CONFIRMED','CANCELLED','EXPIRED','COMPLETED')),
 round INTEGER NOT NULL DEFAULT 0 CHECK (round BETWEEN 0 AND 3),
 revision BIGINT NOT NULL DEFAULT 0,
 last_note VARCHAR(1500), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '60 days',
 CHECK (buyer_id <> seller_id)
);
CREATE UNIQUE INDEX uq_active_viewing_request ON marketplace.viewing_requests(listing_id,buyer_id)
 WHERE status NOT IN ('CANCELLED','EXPIRED','COMPLETED');
CREATE INDEX idx_viewing_buyer ON marketplace.viewing_requests(buyer_id,updated_at DESC);
CREATE INDEX idx_viewing_seller ON marketplace.viewing_requests(seller_id,updated_at DESC);
CREATE TABLE marketplace.user_availability (
 id BIGSERIAL PRIMARY KEY, request_id BIGINT NOT NULL REFERENCES marketplace.viewing_requests(id) ON DELETE CASCADE,
 user_id BIGINT NOT NULL REFERENCES ebike_auth.users(id), starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
 preferred BOOLEAN NOT NULL DEFAULT false, CHECK (ends_at>starts_at)
);
CREATE INDEX idx_viewing_availability ON marketplace.user_availability(request_id,user_id,starts_at);
CREATE TABLE marketplace.meeting_locations (
 id BIGSERIAL PRIMARY KEY, request_id BIGINT NOT NULL REFERENCES marketplace.viewing_requests(id) ON DELETE CASCADE,
 owner_id BIGINT NOT NULL REFERENCES ebike_auth.users(id), label VARCHAR(100) NOT NULL, address VARCHAR(300) NOT NULL,
 canonical VARCHAR(450) NOT NULL, buyer_accepted BOOLEAN NOT NULL DEFAULT false, seller_accepted BOOLEAN NOT NULL DEFAULT false,
 UNIQUE(request_id,canonical)
);
CREATE TABLE marketplace.appointment_proposals (
 id BIGSERIAL PRIMARY KEY, public_id UUID NOT NULL UNIQUE,
 request_id BIGINT NOT NULL REFERENCES marketplace.viewing_requests(id) ON DELETE CASCADE,
 location_id BIGINT NOT NULL REFERENCES marketplace.meeting_locations(id),
 starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL, round INTEGER NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','REJECTED','SUPERSEDED','CONFIRMED')),
 manual BOOLEAN NOT NULL DEFAULT false, ai_used BOOLEAN NOT NULL DEFAULT false, explanation TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK (ends_at>starts_at)
);
CREATE INDEX idx_viewing_proposals ON marketplace.appointment_proposals(request_id,created_at DESC);
CREATE TABLE marketplace.proposal_responses (
 id BIGSERIAL PRIMARY KEY, proposal_id BIGINT NOT NULL REFERENCES marketplace.appointment_proposals(id) ON DELETE CASCADE,
 user_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 decision VARCHAR(10) NOT NULL CHECK(decision IN ('ACCEPT','REJECT')),
 reason VARCHAR(30), note VARCHAR(1000), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(proposal_id,user_id)
);
CREATE TABLE marketplace.viewing_appointments (
 id BIGSERIAL PRIMARY KEY, public_id UUID NOT NULL UNIQUE,
 request_id BIGINT NOT NULL REFERENCES marketplace.viewing_requests(id),
 proposal_id BIGINT NOT NULL UNIQUE REFERENCES marketplace.appointment_proposals(id),
 buyer_id BIGINT NOT NULL REFERENCES ebike_auth.users(id), seller_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
 starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED' CHECK(status IN ('CONFIRMED','CANCELLED','COMPLETED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK(ends_at>starts_at)
);
CREATE UNIQUE INDEX uq_viewing_confirmed_request ON marketplace.viewing_appointments(request_id) WHERE status='CONFIRMED';
CREATE INDEX idx_viewing_busy ON marketplace.viewing_appointments(starts_at,ends_at) WHERE status='CONFIRMED';
CREATE TABLE marketplace.viewing_reminders (
 appointment_id BIGINT NOT NULL REFERENCES marketplace.viewing_appointments(id),
 kind VARCHAR(10) NOT NULL CHECK(kind IN ('24H','1H')), sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(appointment_id,kind)
);
