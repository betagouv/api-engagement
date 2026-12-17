-- Demandes d'envoi des e-mails transactionnels de Trouve Ta Mission (TTM),
-- journalisées par l'API depuis le 16/12/2026 (`print` / `email`). Lues
-- dans la source : `stg_stat_event` les exclut pour ne pas les compter
-- comme des impressions.
select
  id as stat_event_id,
  created_at::timestamp as created_at,
  updated_at::timestamp as updated_at,
  nullif(from_publisher_id, '') as from_publisher_id,
  custom_attributes::jsonb as attrs
from {{ source('analytics_raw', 'stat_event') }}
where
  type = 'print'
  and source = 'email'
