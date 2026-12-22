with base as (
  select
    event_uuid,
    event_date_utc,
    event_at,
    distinct_id,
    quiz_attempt_id,
    quiz_session_id,
    quiz_session_id_source,
    device_type,
    utm_source,
    utm_campaign,
    utm_medium,
    is_internal_user,
    (properties ->> 'rank')::int as rank,
    (properties ->> 'page_number')::int as page_number,
    (properties ->> 'opens_external')::boolean as opens_external,
    (properties ->> 'distance_km')::numeric as distance_km,
    properties ->> 'mission_id' as mission_id,
    properties ->> 'publisher_id' as publisher_id,
    properties ->> 'publisher_name' as publisher_name,
    properties ->> 'section' as section,
    properties ->> 'mission_domain' as mission_domain,
    properties ->> 'mission_type' as mission_type,
    properties ->> 'entry_page' as entry_page,
    (properties ->> 'block_index')::int as block_index,
    (properties ->> 'position_in_page')::int as position_in_page,
    properties ->> 'list_order' as list_order,
    properties ->> 'slot_type' as slot_type,
    properties -> 'active_filters' as active_filters
  from {{ ref('stg_tracking__event') }}
  where event_name = 'mission.clicked'
)

select * from base
