CREATE FUNCTION marketplace.notify_listing_report_resolution()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'OPEN' THEN
        PERFORM marketplace.notify(
            NEW.reporter_id,
            'Kết quả báo cáo tin',
            coalesce(NEW.resolution_note, NEW.status),
            '/my-reports?report=' || NEW.id,
            true
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER notify_report ON marketplace.listing_reports;
CREATE TRIGGER notify_report AFTER UPDATE OF status ON marketplace.listing_reports
FOR EACH ROW EXECUTE FUNCTION marketplace.notify_listing_report_resolution();
