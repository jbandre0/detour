-- Wayfarer Phase 5, one migration for three features (bucket list, costs, disc golf).
-- ADDITIVE and safe to run any time; every column is nullable and nothing existing is changed or dropped.
-- Run it BEFORE the app version that writes these columns goes live (until then, saving a place is refused and stays
-- queued). Shared Supabase project (Daftar): only detour_* objects are touched. Existing grants, RLS policies and the
-- trash triggers cover new columns automatically.
--
--   places       bucket_priority, target_year, learn_language   -> Bucket list planner
--                course_holes, course_par                       -> Disc golf mode (a course is a place)
--   experiences  strokes                                        -> Disc golf mode (a round's score)
--   trips        budget, expenses                               -> Costs (JSON on the trip: no new synced table)

alter table detour_places
  add column if not exists bucket_priority smallint
    constraint detour_places_bucket_priority_check check (bucket_priority is null or bucket_priority between 1 and 3),
  add column if not exists target_year smallint
    constraint detour_places_target_year_check check (target_year is null or target_year between 1900 and 2200),
  add column if not exists learn_language text
    constraint detour_places_learn_language_check check (learn_language is null or char_length(learn_language) <= 80),
  add column if not exists course_holes smallint
    constraint detour_places_course_holes_check check (course_holes is null or course_holes between 1 and 99),
  add column if not exists course_par smallint
    constraint detour_places_course_par_check check (course_par is null or course_par between 1 and 400);

alter table detour_experiences
  add column if not exists strokes smallint
    constraint detour_experiences_strokes_check check (strokes is null or strokes between 1 and 999);

alter table detour_trips
  add column if not exists budget jsonb
    constraint detour_trips_budget_check check (budget is null or jsonb_typeof(budget) = 'object'),
  add column if not exists expenses jsonb
    constraint detour_trips_expenses_check check (expenses is null or jsonb_typeof(expenses) = 'array');

-- The app reads places through this view, which names its columns, so it must list the new ones.
-- CREATE OR REPLACE VIEW may only ADD columns at the END: the existing columns are exactly as in 0002_visits.sql.
create or replace view detour_place_summary with (security_invoker = true) as
select p.id, p.user_id, p.legacy_id, p.name, p.country_code, p.region_key, p.region_name,
       p.lat, p.lon, p.wishlist, p.ratings, p.notes, p.tags, p.elo, p.matches,
       p.created_at, p.updated_at,
       v.best_tier, v.first_visit, v.last_visit, v.total_nights, v.total_months, coalesce(v.visit_count, 0) as visit_count,
       p.bucket_priority, p.target_year, p.learn_language, p.course_holes, p.course_par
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

-- Check (should list 5 rows for places, 1 for experiences, 2 for trips, and the view should show the new columns):
--   select table_name, column_name from information_schema.columns
--   where table_schema = 'public'
--     and column_name in ('bucket_priority','target_year','learn_language','course_holes','course_par','strokes','budget','expenses')
--   order by table_name, column_name;
