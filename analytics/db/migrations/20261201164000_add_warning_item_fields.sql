-- migrate:up
ALTER TABLE analytics_raw.warning
  ADD COLUMN item_id TEXT,
  ADD COLUMN item_label TEXT,
  ADD COLUMN resolution_source TEXT;

-- migrate:down
ALTER TABLE analytics_raw.warning
  DROP COLUMN item_id,
  DROP COLUMN item_label,
  DROP COLUMN resolution_source;
