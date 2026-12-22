{{ config(
    materialized = 'incremental',
    unique_key   = 'stat_event_id',
    on_schema_change = 'sync_all_columns',
    post_hook = [
      'create unique index if not exists "email_send_request_stat_event_id_key" on {{ this }} (stat_event_id)',
      'create index if not exists "email_send_request_created_at" on {{ this }} (created_at)',
      'create index if not exists "email_send_request_user_scoring_id" on {{ this }} (user_scoring_id)',
    ]
) }}

-- Journal des demandes d'envoi des e-mails transactionnels de TTM (« Liste de
-- missions », « Une mission ») : statut, gabarit, point de collecte et quiz
-- d'origine, enregistrés côté serveur (visiteurs sans cookies compris).
with src as (
  select *
  from {{ ref('stg_stat_event__email_request') }}
  {% if is_incremental() %}
    where
      updated_at
      > (select coalesce(max(e.updated_at), '1900-01-01') from {{ this }} as e)
  {% endif %}
)

select
  stat_event_id,
  created_at,
  updated_at,
  from_publisher_id,
  nullif(attrs ->> 'email_event', '') as email_event,
  nullif(attrs ->> 'email_status', '') as email_status,
  nullif(attrs ->> 'utm_campaign', '') as utm_campaign,
  nullif(attrs ->> 'email_source', '') as email_source,
  nullif(attrs ->> 'user_scoring_id', '') as user_scoring_id
from src
