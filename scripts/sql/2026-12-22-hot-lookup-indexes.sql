-- Additive production indexes for hot Guestcam lookups.
-- Safe to re-run. Does not drop or rewrite existing indexes.
-- Apply on Neon project silent-dew-61967727.

CREATE INDEX IF NOT EXISTS photos_album_status_sort_idx
  ON photos (album_id, status, sort_order);

CREATE INDEX IF NOT EXISTS film_clips_album_idx
  ON film_clips (album_id);

CREATE INDEX IF NOT EXISTS albums_owner_idx
  ON albums (owner_clerk_id);

-- Already declared in schema/migrations; included so a missing production
-- copy can be created in the same pass.
CREATE INDEX IF NOT EXISTS upload_reminders_due_idx
  ON upload_reminders (sent, send_at);
