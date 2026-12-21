-- Clé mission_id : chaque mission recalculée est remplacée en entier, ce qui
-- purge les copies.
{{ config(
  materialized = 'incremental',
  unique_key = 'mission_id',
  incremental_strategy = 'delete+insert',
  on_schema_change = 'sync_all_columns',
  post_hook = [
    'create index if not exists "int_mission_click_apply_metrics_mission_id_idx" on {{ this }} (mission_id)',
    'create index if not exists "int_mission_click_apply_metrics_from_publisher_id_idx" on {{ this }} (from_publisher_id)'
  ]
) }}

with last_run as (
  {% if is_incremental() %}
    select coalesce(max(updated_at), '1900-01-01'::timestamp) as last_updated_at
    from {{ this }}
  {% else %}
    select '1900-01-01'::timestamp as last_updated_at
  {% endif %}
),

affected_missions as (
  select distinct mar.mission_id
  from {{ ref('int_mission_active_range') }} as mar
  where
    mar.updated_at
    >= (select lr.last_updated_at from last_run as lr)

  union

  select distinct secm.mission_id
  from {{ ref('int_stat_event_click_metrics') }} as secm
  where
    secm.mission_id is not null
    and coalesce(secm.updated_at, secm.click_created_at)
    >= (select lr.last_updated_at from last_run as lr)
),

missions as (
  select
    mar.mission_id,
    mar.mission_domain,
    mar.updated_at as mission_updated_at,
    mar.created_at as mission_created_at,
    mar.tags as mission_tags,
    mar.audience as mission_audience,
    mar.activity as mission_activity,
    mar.description_length,
    mar.duration_days as mission_duration_days,
    mar.close_to_transport,
    mar.time_to_import_secs,
    mar.publisher_id,
    mar.publisher_category
  from {{ ref('int_mission_active_range') }} as mar
  {% if is_incremental() %}
    where mar.mission_id in (
      select am.mission_id from affected_missions as am
    )
  {% endif %}
),

events as (
  select
    secm.mission_id,
    secm.from_publisher_id,
    secm.source,
    secm.source_id,
    min(secm.click_created_at) as first_click_at,
    min(secm.first_apply_at) as first_apply_at,
    count(*) as click_count,
    sum(secm.apply_count) as apply_count,
    count(*) filter (where secm.has_apply) as click_with_apply_count,
    count(*) filter (
      where secm.has_multi_apply
    ) as click_with_multi_apply_count,
    max(secm.updated_at) as events_updated_at
  from {{ ref('int_stat_event_click_metrics') }} as secm
  where
    secm.mission_id is not null
    {% if is_incremental() %}
      and secm.mission_id in (
        select am.mission_id from affected_missions as am
      )
    {% endif %}
  group by 1, 2, 3, 4
),

base as (
  select
    m.mission_id,
    m.publisher_id,
    m.publisher_category,
    m.mission_domain,
    m.description_length,
    m.close_to_transport,
    m.time_to_import_secs,
    m.mission_created_at,
    m.mission_activity,
    m.mission_audience,
    m.mission_tags,
    m.mission_duration_days,
    e.from_publisher_id,
    e.source,
    e.source_id,
    e.first_click_at,
    e.first_apply_at,
    e.click_count,
    e.apply_count,
    e.click_with_apply_count,
    e.click_with_multi_apply_count,
    greatest(
      coalesce(m.mission_updated_at, '1900-01-01'::timestamp),
      coalesce(e.events_updated_at, '1900-01-01'::timestamp)
    ) as updated_at
  from missions as m
  inner join events as e
    on m.mission_id = e.mission_id
)

select
  mission_id,
  publisher_id,
  publisher_category,
  mission_domain,
  description_length,
  close_to_transport,
  time_to_import_secs,
  mission_created_at,
  mission_activity,
  mission_audience,
  mission_tags,
  mission_duration_days,
  from_publisher_id,
  source,
  source_id,
  first_click_at,
  first_apply_at,
  click_count,
  apply_count,
  click_with_apply_count,
  click_with_multi_apply_count,
  updated_at,
  case
    when mission_created_at is null or first_click_at is null then null
    else greatest(
      extract(epoch from (first_click_at - mission_created_at))::bigint,
      0
    )
  end as time_to_click_secs,
  case
    when mission_created_at is null or first_apply_at is null then null
    else greatest(
      extract(epoch from (first_apply_at - mission_created_at))::bigint,
      0
    )
  end as time_to_apply_secs,
  case
    when click_count = 0 then null
    else apply_count::numeric / click_count
  end as conversion_rate,
  case
    when click_with_apply_count = 0 then null
    else click_with_multi_apply_count::numeric / click_with_apply_count
  end as multi_apply_share
from base
