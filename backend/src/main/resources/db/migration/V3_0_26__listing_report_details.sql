ALTER TABLE marketplace.listing_reports
    ADD COLUMN reason_code VARCHAR(40) NOT NULL DEFAULT 'OTHER'
        CHECK (reason_code IN ('WRONG_INFORMATION','FAKE_LISTING','DUPLICATE_LISTING','INAPPROPRIATE_CONTENT','SUSPECTED_FRAUD','OTHER')),
    ADD COLUMN evidence_url VARCHAR(1000);
CREATE INDEX idx_listing_reports_reporter_created ON marketplace.listing_reports(reporter_id, created_at DESC);
