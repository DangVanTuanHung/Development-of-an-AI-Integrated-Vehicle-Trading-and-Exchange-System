CREATE FUNCTION marketplace.notify_offer_change()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target TEXT := '/deals?offer=' || NEW.public_id;
    recipient BIGINT;
BEGIN
    IF TG_OP = 'INSERT' THEN
        recipient := CASE WHEN NEW.proposed_by = NEW.buyer_id THEN NEW.seller_id ELSE NEW.buyer_id END;
        PERFORM marketplace.notify(
            recipient,
            'Đề nghị mua / trao đổi mới',
            'Có đề nghị mới hoặc mức thương lượng mới cần phản hồi.',
            target,
            true
        );
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
        PERFORM marketplace.notify(NEW.buyer_id, 'Cập nhật đề nghị', 'Đề nghị của bạn: ' || NEW.status, target, false);
        PERFORM marketplace.notify(NEW.seller_id, 'Cập nhật đề nghị', 'Đề nghị nhận được: ' || NEW.status, target, false);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER notify_offer ON marketplace.offers;
CREATE TRIGGER notify_offer AFTER INSERT OR UPDATE OF status ON marketplace.offers
FOR EACH ROW EXECUTE FUNCTION marketplace.notify_offer_change();
