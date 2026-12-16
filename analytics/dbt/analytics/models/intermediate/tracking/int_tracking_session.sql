{{ config(
  materialized = 'incremental',
  unique_key = 'tracking_session_id',
  incremental_strategy = 'delete+insert',
  on_schema_change = 'sync_all_columns',
  indexes = [{'columns': ['tracking_session_id'], 'unique': true}],
  post_hook = 'delete from {{ this }} where is_deleted'
) }}

-- Session de tracking PostHog sur Trouve Ta Mission, une ligne par
-- `tracking_session_id`. Contrairement à `int_tracking_quiz_session` (qui part
-- de `quiz.started`), ce modèle part de l'ATTERRISSAGE : les visiteurs qui
-- n'ont jamais lancé le quiz sont comptés. Clé de session :
-- `posthog_session_id`, avec repli `distinct_id || ':' || date` pour les rares
-- events sans session PostHog (~1 %, tous porteurs d'un `distinct_id`).
-- Les UTM et l'`apiengagement_id` sont lus sur le PREMIER événement : les
-- super properties PostHog peuvent être perdues si le consentement cookies est
-- donné après avoir quitté la page d'arrivée.
-- Le `referring_domain` est lui aussi lu sur le premier événement (canal
-- d'acquisition). Une session n'est cookieless que si TOUS ses événements le
-- sont : un consentement donné en cours de session rend les suivants
-- rattachables.
-- Audience : `device_type` est lu sur le premier événement ; la
-- géolocalisation IP (`geo_*`) sur le premier événement qui en porte une
-- (PostHog ne géolocalise pas les événements sans consentement cookies :
-- `geo_*` nulles pour une session cookieless). Pages vues : un changement de
-- `pathname` entre deux événements successifs compte pour une page.
-- Personnes internes exclues au niveau du `distinct_id`.
with events as (
  select
    event_uuid,
    event_name,
    event_at,
    distinct_id,
    posthog_session_id,
    current_url,
    pathname,
    referring_domain,
    utm_source,
    utm_campaign,
    utm_medium,
    utm_term,
    utm_content,
    gclid,
    fbclid,
    quiz_attempt_id,
    quiz_session_id,
    is_cookieless_mode,
    device_type,
    geo_country_code,
    geo_country_name,
    geo_region_code,
    geo_region,
    geo_department_code,
    geo_city,
    coalesce(
      nullif(posthog_session_id, ''),
      distinct_id || ':' || event_at::date
    ) as tracking_session_id
  from {{ ref('stg_tracking__event') }}
  where {{ exclude_internal_distinct_ids('distinct_id') }}
),

-- L'attribution d'un quiz se décide sur tout l'historique, même
-- lorsque seules certaines visites doivent être recalculées.
quiz_owners as (
  select distinct on (quiz_session_id)
    quiz_session_id,
    tracking_session_id
  from events
  where quiz_session_id is not null and tracking_session_id is not null
  order by quiz_session_id, event_at, event_uuid
),

session_events as (
  select
    e.*,
    coalesce(q.tracking_session_id = e.tracking_session_id, false)
      as is_owned_quiz_session
  from events as e
  left join quiz_owners as q on e.quiz_session_id = q.quiz_session_id
  where e.tracking_session_id is not null
),

-- Comparer les entrées plutôt qu'un seuil de date détecte aussi les
-- corrections, les exclusions internes et les changements de propriétaire.
event_fingerprints as (
  select
    e.tracking_session_id,
    md5(to_jsonb(e.*)::text) as event_fingerprint
  from session_events as e
),

department_fingerprint as (
  select
    md5(string_agg(to_jsonb(d.*)::text, ',' order by d.department_code))
      as fingerprint
  from {{ ref('department_codes') }} as d
),

session_fingerprints as (
  select
    tracking_session_id,
    md5(string_agg(event_fingerprint, '' order by event_fingerprint))
      as events_fingerprint
  from event_fingerprints
  group by tracking_session_id
),

current_sessions as (
  select
    s.tracking_session_id,
    md5(jsonb_build_array(s.events_fingerprint, d.fingerprint)::text)
      as session_fingerprint
  from session_fingerprints as s
  cross join department_fingerprint as d
),

changed_sessions as (
  select
    {% if is_incremental() %}
      coalesce(c.tracking_session_id, p.tracking_session_id)
        as tracking_session_id,
      c.tracking_session_id is null as is_deleted,
    {% else %}
      c.tracking_session_id,
      false as is_deleted,
    {% endif %}
    c.session_fingerprint
  from current_sessions as c
  {% if is_incremental() %}
    full outer join {{ this }} as p
      on c.tracking_session_id = p.tracking_session_id
    where
      c.tracking_session_id is null
      or p.tracking_session_id is null
      or c.session_fingerprint is distinct from p.session_fingerprint
  {% endif %}
),

ordered as (
  select
    e.*,
    row_number() over (
      partition by e.tracking_session_id order by e.event_at, e.event_uuid
    ) as event_rank,
    -- UTM de repli : premier événement de la session ayant un `utm_source`.
    row_number() over (
      partition by e.tracking_session_id
      order by (e.utm_source is null), e.event_at, e.event_uuid
    ) as utm_rank,
    -- Page précédente dans la session, pour compter les pages vues.
    lag(e.pathname) over (
      partition by e.tracking_session_id order by e.event_at, e.event_uuid
    ) as previous_pathname,
    -- Géolocalisation de repli : premier événement de la session portant un
    -- pays (les événements sans consentement n'en portent jamais).
    row_number() over (
      partition by e.tracking_session_id
      order by (e.geo_country_code is null), e.event_at, e.event_uuid
    ) as geo_rank
  from session_events as e
  where e.tracking_session_id in (
    select s.tracking_session_id from changed_sessions as s
    where not s.is_deleted
  )
),

landing as (
  select
    tracking_session_id,
    event_name as landing_event_name,
    pathname as landing_pathname,
    current_url as landing_url,
    utm_source as landing_utm_source,
    utm_campaign as landing_utm_campaign,
    utm_medium as landing_utm_medium,
    referring_domain as landing_referring_domain,
    device_type
  from ordered
  where event_rank = 1
),

utm as (
  select
    tracking_session_id,
    utm_source,
    utm_campaign,
    utm_medium,
    utm_term,
    utm_content
  from ordered
  where utm_rank = 1
),

geo as (
  select
    tracking_session_id,
    geo_country_code,
    geo_country_name,
    geo_region_code,
    {{ geo_region_name(
      'geo_country_code', 'geo_region_code', 'geo_region'
    ) }} as geo_region_name,
    -- Hors de France, la subdivision de niveau 2 n'est pas un département.
    case
      when geo_country_code = 'FR' then geo_department_code
    end as geo_department_code,
    geo_city
  from ordered
  where geo_rank = 1
),

agg as (
  select
    tracking_session_id,
    max(posthog_session_id) as posthog_session_id,
    max(distinct_id) as distinct_id,
    min(event_at) as landing_at,
    max(event_at) as last_event_at,
    count(*) as event_count,
    -- Pages vues façon Matomo : le premier événement, puis chaque changement
    -- de `pathname`. Une page quittée sans aucun événement n'est pas comptée.
    count(*) filter (where pathname is distinct from previous_pathname)
      as page_view_count,
    count(distinct pathname) as unique_page_view_count,
    -- Clic de campagne du PREMIER événement qui en porte un, comme les UTM :
    -- une session peut enchaîner deux liens trackés à moins de 30 min
    -- d'intervalle, `max()` en prenait un au hasard.
    (
      array_agg(
        substring(current_url from 'apiengagement_id=([0-9a-fA-F-]{36})')
        order by event_at, event_uuid
      ) filter (
        where current_url ~ 'apiengagement_id=[0-9a-fA-F-]{36}'
      )
    )[1] as landing_click_id,
    max(gclid) as gclid,
    max(fbclid) as fbclid,
    bool_and(is_cookieless_mode) as is_cookieless,
    bool_or(event_name = 'quiz.started') as has_quiz_started,
    bool_or(event_name = 'quiz.completed') as has_quiz_completed,
    bool_or(event_name = 'results.viewed') as has_results_viewed,
    bool_or(event_name = 'mission_detail.viewed') as has_mission_detail_viewed,
    count(*) filter (where event_name = 'mission.clicked')
      as front_mission_click_count,
    count(distinct quiz_attempt_id) filter (where event_name = 'quiz.started')
      as quiz_attempt_count,
    array_agg(distinct quiz_session_id) filter (where is_owned_quiz_session)
      as quiz_session_ids,
    (
      array_agg(quiz_session_id order by event_at, event_uuid)
      filter (where is_owned_quiz_session)
    )[1] as first_quiz_session_id
  from ordered
  group by tracking_session_id
)

select
  s.tracking_session_id,
  a.posthog_session_id,
  a.distinct_id,
  a.landing_at,
  a.landing_at::date as session_date,
  a.last_event_at,
  a.event_count,
  l.landing_event_name,
  l.landing_pathname,
  l.landing_url,
  l.landing_utm_source,
  l.landing_utm_campaign,
  l.landing_utm_medium,
  l.landing_referring_domain,
  u.utm_source,
  u.utm_campaign,
  u.utm_medium,
  u.utm_term,
  u.utm_content,
  a.landing_click_id,
  a.gclid,
  a.fbclid,
  a.is_cookieless,
  a.has_quiz_started,
  a.has_quiz_completed,
  a.has_results_viewed,
  a.has_mission_detail_viewed,
  a.front_mission_click_count,
  a.front_mission_click_count > 0 as has_front_mission_click,
  a.quiz_attempt_count,
  a.quiz_session_ids,
  a.first_quiz_session_id,
  l.device_type,
  g.geo_country_code,
  g.geo_country_name,
  g.geo_region_code,
  g.geo_region_name,
  g.geo_department_code,
  dc.department_name as geo_department_name,
  g.geo_city,
  a.page_view_count,
  a.unique_page_view_count,
  s.session_fingerprint,
  s.is_deleted
-- Une session disparue garde sa clé pour delete+insert, puis le post-hook
-- retire sa ligne de remplacement dans la même transaction.
from changed_sessions as s
left join agg as a on s.tracking_session_id = a.tracking_session_id
left join landing as l on s.tracking_session_id = l.tracking_session_id
left join utm as u on s.tracking_session_id = u.tracking_session_id
left join geo as g on s.tracking_session_id = g.tracking_session_id
left join {{ ref('department_codes') }} as dc
  on g.geo_department_code = dc.department_code
