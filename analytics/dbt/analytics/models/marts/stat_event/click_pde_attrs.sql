{{ config (
  materialized = 'incremental',
  unique_key = 'click_id',
  on_schema_change = 'sync_all_columns',
  post_hook = [
    'create unique index if not exists "click_pde_attrs_click_id_idx" on {{ this }} (click_id)',
  ]
) }}

-- Attributs propres à Trouve Ta Mission (TTM) portés par les
-- `custom_attributes` des `stat_event` de type `click` issus du quiz, de
-- l'e-mail des missions (avec ou sans quiz) ou d'une navigation avec un clic
-- de campagne. Une ligne par clic (`click_id` = `stat_event_id`). Même patron
-- que `apply_jva_attrs` / `apply_service_civique_attrs`.
with src as (
  select
    stat_event_id,
    created_at,
    updated_at,
    custom_attributes::jsonb as attrs
  from {{ ref('stg_stat_event__click') }}
  {% if is_incremental() %}
    where
      {% if var('click_pde_attrs_backfill_since', none) is not none %}
        -- Rattrapage ponctuel : retraite les clics créés depuis cette date
        -- (upsert sur click_id), par exemple après l'ajout d'une colonne.
        created_at >= '{{ var("click_pde_attrs_backfill_since") }}'
      {% else %}
        updated_at > (
          select coalesce(max(a.updated_at), '1900-01-01') from {{ this }} as a
        )
      {% endif %}
  {% endif %}
)

select
  s.stat_event_id as click_id,
  s.created_at,
  s.updated_at,
  nullif(s.attrs ->> 'user_scoring_id', '') as user_scoring_id,
  nullif(s.attrs ->> 'origin_click_id', '') as origin_click_id,
  nullif(s.attrs ->> 'email_source', '') as email_source,
  nullif(s.attrs ->> 'utm_source', '') as utm_source,
  nullif(s.attrs ->> 'utm_medium', '') as utm_medium,
  nullif(s.attrs ->> 'utm_content', '') as utm_content,
  nullif(s.attrs ->> 'utm_campaign', '') as utm_campaign,
  nullif(s.attrs ->> 'email_link', '') as email_link
from src as s
where
  nullif(s.attrs ->> 'user_scoring_id', '') is not null
  or nullif(s.attrs ->> 'origin_click_id', '') is not null
  or nullif(s.attrs ->> 'email_source', '') is not null
  or nullif(s.attrs ->> 'utm_campaign', '') is not null
