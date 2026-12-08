ALTER TABLE marketplace.viewing_requests DROP CONSTRAINT viewing_requests_status_check;
ALTER TABLE marketplace.viewing_requests ADD CONSTRAINT viewing_requests_status_check CHECK(status IN ('PENDING_AVAILABILITY','PROPOSED','RENEGOTIATING','MANUAL_NEGOTIATION','CONFIRMED','CANCELLED','EXPIRED','COMPLETED','NO_SHOW'));
ALTER TABLE marketplace.viewing_requests ADD COLUMN outcome_by BIGINT REFERENCES ebike_auth.users(id), ADD COLUMN outcome_note VARCHAR(1000);
ALTER TABLE marketplace.viewing_appointments DROP CONSTRAINT viewing_appointments_status_check;
ALTER TABLE marketplace.viewing_appointments ADD CONSTRAINT viewing_appointments_status_check CHECK(status IN ('CONFIRMED','CANCELLED','COMPLETED','NO_SHOW'));
DROP INDEX marketplace.uq_active_viewing_request;
CREATE UNIQUE INDEX uq_active_viewing_request ON marketplace.viewing_requests(listing_id,buyer_id) WHERE status NOT IN ('CANCELLED','EXPIRED','COMPLETED','NO_SHOW');
