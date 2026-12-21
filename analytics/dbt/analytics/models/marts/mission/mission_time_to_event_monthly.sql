-- Vue de compatibilité (étape 1, 21/12/2026) : mêmes colonnes que l'ancien
-- mart, une ligne par mission × diffuseur × source. mission_count vaut 1.
{{ config(materialized = 'view') }}

select
  date_trunc('month', i.first_click_at)::date as month_start,
  extract(year from date_trunc('month', i.first_click_at))::int as year,
  extract(month from date_trunc('month', i.first_click_at))::int as month,
  i.publisher_id,
  i.from_publisher_id,
  i.source,
  i.source_id,
  i.publisher_category,
  i.mission_domain,
  i.mission_activity,
  i.mission_audience,
  i.mission_tags,
  i.close_to_transport,
  case
    when i.description_length < 300 then '0-300'
    when i.description_length < 700 then '300-700'
    else '700+'
  end as description_length_bucket,
  i.description_length as avg_description_length,
  i.mission_duration_days,
  1::bigint as mission_count,
  i.click_count::numeric as click_count,
  i.apply_count,
  i.time_to_click_secs::numeric as avg_time_to_click_secs,
  i.time_to_apply_secs::numeric as avg_time_to_apply_secs,
  i.time_to_import_secs::numeric as avg_time_to_import_secs,
  i.updated_at,
  i.conversion_rate,
  i.click_with_apply_count::numeric as click_with_apply_count,
  i.click_with_multi_apply_count::numeric as click_with_multi_apply_count,
  i.multi_apply_share
from {{ ref('int_mission_click_apply_metrics') }} as i
where i.first_click_at is not null
