CREATE INDEX idx_notifications_user_id_cursor
    ON ebike_user.notifications(user_id, id DESC);

CREATE INDEX idx_notifications_unread_id_cursor
    ON ebike_user.notifications(user_id, id DESC)
    WHERE read_at IS NULL;
