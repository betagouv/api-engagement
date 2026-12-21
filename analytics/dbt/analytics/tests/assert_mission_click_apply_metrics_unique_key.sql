-- Grain mission × diffuseur × source : pas de doublon. Les colonnes NULL
-- sont neutralisées par coalesce, sinon le group by ne les verrait pas.
select
  mission_id,
  coalesce(from_publisher_id, '') as from_publisher_id,
  coalesce(source, '') as source,
  coalesce(source_id, '') as source_id
from {{ ref('int_mission_click_apply_metrics') }}
group by
  mission_id,
  coalesce(from_publisher_id, ''),
  coalesce(source, ''),
  coalesce(source_id, '')
having count(*) > 1
