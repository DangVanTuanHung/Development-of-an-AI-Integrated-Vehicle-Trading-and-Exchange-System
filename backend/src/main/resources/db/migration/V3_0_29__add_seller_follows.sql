CREATE TABLE marketplace.seller_follows (
    follower_id BIGINT NOT NULL REFERENCES ebike_auth.users(id) ON DELETE CASCADE,
    seller_id BIGINT NOT NULL REFERENCES ebike_auth.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, seller_id),
    CHECK (follower_id <> seller_id)
);

CREATE INDEX idx_seller_follows_seller ON marketplace.seller_follows(seller_id);
