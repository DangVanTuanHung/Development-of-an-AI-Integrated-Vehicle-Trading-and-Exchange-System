CREATE TABLE marketplace.seller_reviews (
    id BIGSERIAL PRIMARY KEY,
    public_id UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    seller_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
    reviewer_id BIGINT NOT NULL REFERENCES ebike_auth.users(id),
    transaction_id BIGINT UNIQUE REFERENCES marketplace.transactions(id),
    exchange_transaction_id BIGINT REFERENCES marketplace.exchange_transactions(id),
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    tag VARCHAR(80),
    comment VARCHAR(2000) NOT NULL CHECK (length(trim(comment)) >= 10),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (seller_id <> reviewer_id),
    CHECK ((transaction_id IS NOT NULL) <> (exchange_transaction_id IS NOT NULL))
);
CREATE INDEX idx_seller_reviews_seller_created ON marketplace.seller_reviews(seller_id, created_at DESC);
CREATE UNIQUE INDEX uq_seller_reviews_exchange_side ON marketplace.seller_reviews(exchange_transaction_id, seller_id)
WHERE exchange_transaction_id IS NOT NULL;
