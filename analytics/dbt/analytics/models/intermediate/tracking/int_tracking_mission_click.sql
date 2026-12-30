{{ config(
  materialized = 'incremental',
  unique_key = 'click_key',
  incremental_strategy = 'delete+insert',
  on_schema_change = 'sync_all_columns',
  indexes = [{'columns': ['click_key'], 'unique': true}],
  post_hook = 'delete from {{ this }} where is_deleted'
) }}

with clicks as (
  select
    -- Clé PostHog pour mission.clicked, y compris si distinct_id est nul.
    jsonb_build_array(event_uuid, distinct_id, event_date_utc)::text
      as click_key,
    event_uuid,
    event_at as clicked_at,
    event_at::date as session_date,
    distinct_id,
    quiz_session_id,
    quiz_session_id_source,
    quiz_attempt_id,
    utm_source,
    utm_campaign,
    utm_medium,
    mission_id,
    publisher_id,
    publisher_name,
    section,
    rank,
    page_number,
    mission_domain,
    mission_type,
    opens_external,
    distance_km,
    entry_page,
    block_index,
    position_in_page,
    list_order,
    slot_type,
    active_filters
  from {{ ref('int_tracking_event_mission_clicked') }}
  where {{ exclude_internal_distinct_ids('distinct_id') }}
),

active_results as (
  select
    c.*,
    active_result.id as matching_result_id,
    active_result.matching_engine_version
  from clicks as c
  left join
    lateral (
      select
        mer.id,
        mer.matching_engine_version,
        mer.created_at
      from {{ ref('stg_matching_engine_result') }} as mer
      where
        mer.user_scoring_id = c.quiz_session_id
        and mer.results is not null
        and mer.created_at <= c.clicked_at
      order by mer.created_at desc
      limit 1
    ) as active_result
    on true
),

matching_results as (
  select
    mer.id,
    mer.results,
    md5(mer.results::text) as results_fingerprint
  from {{ ref('stg_matching_engine_result') }} as mer
  inner join (
    select distinct matching_result_id
    from active_results
    where matching_result_id is not null
  ) as ids on mer.id = ids.matching_result_id
),

scoring_ids as (
  select
    ms.mission_id,
    array_agg(ms.id order by ms.id) as ids
  from {{ ref('stg_mission_scoring') }} as ms
  inner join (
    select distinct mission_id
    from active_results
    where matching_result_id is not null and mission_id is not null
  ) as missions on ms.mission_id = missions.mission_id
  group by ms.mission_id
),

current_clicks as (
  select
    c.*,
    ms.ids as mission_scoring_ids,
    -- Un changement du clic, du résultat ou des scorings invalide le rang,
    -- y compris quand une donnée arrive après la date du clic.
    md5(jsonb_build_array(c.*, mr.results_fingerprint, ms.ids)::text)
      as click_fingerprint
  from active_results as c
  left join matching_results as mr on c.matching_result_id = mr.id
  left join scoring_ids as ms on c.mission_id = ms.mission_id
),

changed_clicks as materialized (
  select
    {% if is_incremental() %}
      coalesce(c.click_key, previous.click_key) as target_key,
      -- delete+insert remplace aussi les clics disparus ; le post-hook
      -- retire ces lignes dans la même transaction.
      c.click_key is null as is_deleted,
    {% else %}
      c.click_key as target_key,
      false as is_deleted,
    {% endif %}
    c.*
  from current_clicks as c
  {% if is_incremental() %}
    full outer join {{ this }} as previous on c.click_key = previous.click_key
    where
      c.click_key is null
      or previous.click_key is null
      or c.click_fingerprint is distinct from previous.click_fingerprint
  {% endif %}
)

select
  c.event_uuid,
  c.clicked_at,
  c.session_date,
  c.distinct_id,
  c.quiz_session_id,
  c.quiz_session_id_source,
  c.quiz_attempt_id,
  c.utm_source,
  c.utm_campaign,
  c.utm_medium,
  c.mission_id,
  c.publisher_id,
  c.publisher_name,
  c.section,
  c.rank,
  c.page_number,
  c.mission_domain,
  c.mission_type,
  c.opens_external,
  c.distance_km,
  c.entry_page,
  c.block_index,
  c.position_in_page,
  c.list_order,
  c.slot_type,
  c.active_filters,
  ranked.backend_rank,
  case
    when ranked.backend_rank is not null then c.matching_engine_version
  end as matching_engine_version,
  ranked.mission_score,
  ranked.backend_rank is not null as matched_to_backend,
  c.target_key as click_key,
  c.click_fingerprint,
  c.is_deleted
from changed_clicks as c
left join matching_results as mr on c.matching_result_id = mr.id
left join
  lateral (
    select
      t.ord as backend_rank,
      (
        select avg(jt.value::numeric)
        from jsonb_each_text(t.elem -> 'taxonomyScores') as jt
      ) as mission_score
    from
      jsonb_array_elements(mr.results)
      with ordinality as t (elem, ord)
    where t.elem ->> 'missionScoringId' = any(c.mission_scoring_ids)
    order by t.ord asc
    limit 1
  ) as ranked
  on true
