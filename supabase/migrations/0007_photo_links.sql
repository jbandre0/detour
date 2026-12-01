-- Wayfarer: a link to a photo album (Google Photos, Apple Photos, ...) on visits and trips.
-- Only the link is stored, never the photos. ADDITIVE and safe to run any time; run it BEFORE the app version
-- that writes photo_url goes live (until then, saving a visit or trip is refused and stays queued).
-- Shared Supabase project (Daftar): only detour_* tables are touched. Existing grants, RLS policies and the
-- trash triggers cover the new column automatically.

alter table detour_visits
  add column if not exists photo_url text
  constraint detour_visits_photo_url_check check (photo_url is null or (photo_url ~* '^https?://' and char_length(photo_url) <= 2000));

alter table detour_trips
  add column if not exists photo_url text
  constraint detour_trips_photo_url_check check (photo_url is null or (photo_url ~* '^https?://' and char_length(photo_url) <= 2000));

-- Check (should list photo_url twice):
--   select table_name, column_name from information_schema.columns
--   where table_schema = 'public' and column_name = 'photo_url' order by table_name;
