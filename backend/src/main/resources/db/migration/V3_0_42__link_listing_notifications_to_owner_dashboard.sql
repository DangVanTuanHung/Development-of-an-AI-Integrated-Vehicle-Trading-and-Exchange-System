CREATE FUNCTION marketplace.notify_listing_change()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    follower RECORD;
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('DRAFT','PENDING_REVIEW') THEN
        PERFORM marketplace.notify(
            NEW.seller_id,
            'Trạng thái tin đăng',
            NEW.title || ': ' || NEW.status,
            '/my-listings?listing=' || NEW.public_id,
            true
        );
    END IF;
    IF NEW.price IS DISTINCT FROM OLD.price
       OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('SOLD','EXCHANGED')) THEN
        FOR follower IN SELECT user_id FROM marketplace.listing_favorites WHERE listing_id=NEW.id LOOP
            PERFORM marketplace.notify(
                follower.user_id, 'Tin yêu thích thay đổi',
                NEW.title || ': ' || NEW.price || ' VND · ' || NEW.status,
                '/listing/' || NEW.public_id,
                false
            );
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER notify_listing ON marketplace.vehicle_listings;
CREATE TRIGGER notify_listing AFTER UPDATE OF status, price ON marketplace.vehicle_listings
FOR EACH ROW EXECUTE FUNCTION marketplace.notify_listing_change();
