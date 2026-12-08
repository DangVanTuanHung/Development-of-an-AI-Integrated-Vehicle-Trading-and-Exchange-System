ALTER TABLE marketplace.seller_reviews
    ALTER COLUMN transaction_id DROP NOT NULL,
    ADD COLUMN exchange_transaction_id BIGINT REFERENCES marketplace.exchange_transactions(id) ON DELETE CASCADE,
    ADD COLUMN tag VARCHAR(80),
    ADD CONSTRAINT seller_review_has_one_transaction
        CHECK ((transaction_id IS NOT NULL) <> (exchange_transaction_id IS NOT NULL));

CREATE UNIQUE INDEX uq_exchange_review_seller
    ON marketplace.seller_reviews(exchange_transaction_id, seller_id)
    WHERE exchange_transaction_id IS NOT NULL;
