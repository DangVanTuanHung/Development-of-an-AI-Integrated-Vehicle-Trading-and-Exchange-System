ALTER TABLE ebike_support.support_tickets
    ADD COLUMN customer_reply TEXT,
    ADD COLUMN resolution_note TEXT,
    ADD COLUMN listing_public_id UUID;

CREATE TABLE ebike_support.support_ticket_events (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL REFERENCES ebike_support.support_tickets(id) ON DELETE CASCADE,
    actor VARCHAR(120) NOT NULL,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    note TEXT,
    customer_visible BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_support_ticket_events_ticket ON ebike_support.support_ticket_events(ticket_id, created_at DESC);
