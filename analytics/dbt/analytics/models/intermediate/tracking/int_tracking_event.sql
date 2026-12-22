{{ config(
  materialized = 'table',
  indexes = [{'columns': ['event_name']}]
) }}

-- Événements de tracking avec leur tentative de quiz. En table : la fenêtre
-- lit toute la table brute, et environ 49 lectures par nuit la recalculaient.
-- `indexes` et non un `post_hook` : sur une table, `create index if not
-- exists` à nom fixe ne crée l'index qu'un run sur deux.
with ranked as (
  select
    *,
    -- Rang du `quiz.started` en cours dans la session PostHog (0 avant le
    -- premier), base des tentatives reconstituées sans cookies.
    count(*) filter (where event_name = 'quiz.started') over (
      partition by posthog_session_id
      order by event_at, event_uuid
      rows between unbounded preceding and current row
    ) as session_quiz_start_rank
  from {{ ref('stg_tracking__event') }}
),

flagged as (
  select
    *,
    is_cookieless_mode
    and nullif(posthog_session_id, '') is not null
    and session_quiz_start_rank > 0 as is_cookieless_in_quiz
  from ranked
)

select
  event_uuid,
  event_date_utc,
  event_name,
  event_at,
  ingested_at,
  distinct_id,
  person_id,
  posthog_session_id,
  current_url,
  pathname,
  properties,
  screen_width,
  screen_height,
  -- Sans consentement cookies, le front retire aussi `quiz_attempt_id`. On
  -- reconstitue la tentative à partir de la session PostHog (présente en
  -- cookieless) : chaque `quiz.started` ouvre une nouvelle tentative, les
  -- événements suivants de la session s'y rattachent. Avant le premier
  -- `quiz.started` de la session : pas de tentative.
  case
    when quiz_attempt_id_property is not null then quiz_attempt_id_property
    when is_cookieless_in_quiz
      then
        'cookieless:' || posthog_session_id || ':' || session_quiz_start_rank
  end as quiz_attempt_id,
  case
    when quiz_attempt_id_property is not null then 'property'
    when is_cookieless_in_quiz then 'session'
  end as quiz_attempt_id_source,
  quiz_session_id,
  quiz_session_id_source,
  quiz_version,
  prompt_version,
  algo_version,
  device_type,
  geo_city,
  geo_region,
  geo_country_code,
  geo_country_name,
  geo_region_code,
  geo_department_code,
  referrer,
  referring_domain,
  utm_source,
  utm_campaign,
  utm_medium,
  utm_term,
  utm_content,
  gclid,
  fbclid,
  is_internal_user,
  is_cookieless_mode
from flagged
