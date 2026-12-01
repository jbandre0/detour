-- Wayfarer: National Parks edition. ADDITIVE and safe to run any time; one nullable column, nothing existing is
-- changed or dropped. Run it BEFORE the app version that writes `park_code` goes live (until then, saving a place is
-- refused and stays queued). Shared Supabase project (Daftar): only detour_* objects are touched. Existing grants,
-- RLS policies and the trash triggers cover the new column automatically.
--
--   places  park_code  -> the NPS code of the national park this place is (e.g. 'yose'); null for every other place

alter table detour_places
  add column if not exists park_code text
    constraint detour_places_park_code_check check (park_code is null or park_code ~ '^[a-z]{4}$');

-- The app reads places through this view, which names its columns, so it must list the new one.
-- CREATE OR REPLACE VIEW may only ADD columns at the END: the existing columns are exactly as in 0008_phase5.sql.
create or replace view detour_place_summary with (security_invoker = true) as
select p.id, p.user_id, p.legacy_id, p.name, p.country_code, p.region_key, p.region_name,
       p.lat, p.lon, p.wishlist, p.ratings, p.notes, p.tags, p.elo, p.matches,
       p.created_at, p.updated_at,
       v.best_tier, v.first_visit, v.last_visit, v.total_nights, v.total_months, coalesce(v.visit_count, 0) as visit_count,
       p.bucket_priority, p.target_year, p.learn_language, p.course_holes, p.course_par,
       p.park_code
from detour_places p
left join lateral (
  select max(x.tier) as best_tier,
         min(x.start_date) as first_visit,
         max(coalesce(x.end_date, x.start_date)) as last_visit,
         sum(x.nights) as total_nights,
         sum(x.months_lived) as total_months,
         count(*) as visit_count
  from detour_visits x where x.place_id = p.id
) v on true;

-- Check (should return 1 row, and the view should list park_code last):
--   select column_name from information_schema.columns
--   where table_schema = 'public' and table_name = 'detour_place_summary' and column_name = 'park_code';
