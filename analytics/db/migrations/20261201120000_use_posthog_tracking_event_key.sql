-- migrate:up
ALTER TABLE analytics_raw.tracking_event
  ADD COLUMN event_date_utc DATE,
  ADD COLUMN source_created_at TIMESTAMP(6);

UPDATE analytics_raw.tracking_event
SET event_date_utc = timestamp::date;

ALTER TABLE analytics_raw.tracking_event
  ALTER COLUMN event_date_utc SET NOT NULL,
  DROP CONSTRAINT tracking_event_pkey,
  ADD CONSTRAINT tracking_event_posthog_key
    UNIQUE NULLS NOT DISTINCT (uuid, event, distinct_id, event_date_utc);

-- migrate:down
-- Échoue sans perte de données si plusieurs lignes partagent désormais un UUID.
ALTER TABLE analytics_raw.tracking_event
  ADD CONSTRAINT tracking_event_pkey PRIMARY KEY (uuid),
  DROP CONSTRAINT tracking_event_posthog_key,
  DROP COLUMN event_date_utc,
  DROP COLUMN source_created_at;
