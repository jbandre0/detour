-- Detour: never delete a person's data because their login was deleted.
-- The Supabase project is shared with Daftar. Every detour_* table referenced auth.users with
-- ON DELETE CASCADE, so removing (or recreating) a login silently wiped all of that person's Detour
-- data. Drop those foreign keys: user_id stays a plain uuid, row-level security (user_id = auth.uid())
-- still keeps every row private. If a login is ever recreated with a new id, the old rows survive
-- and can be reattached:  update detour_places set user_id = '<new>' where user_id = '<old>'; (etc.)
-- Safe to run more than once.

alter table detour_settings      drop constraint if exists detour_settings_user_id_fkey;
alter table detour_places        drop constraint if exists detour_places_user_id_fkey;
alter table detour_visits        drop constraint if exists detour_visits_user_id_fkey;
alter table detour_trips         drop constraint if exists detour_trips_user_id_fkey;
alter table detour_experiences   drop constraint if exists detour_experiences_user_id_fkey;
alter table detour_country_marks drop constraint if exists detour_country_marks_user_id_fkey;
alter table detour_region_marks  drop constraint if exists detour_region_marks_user_id_fkey;

-- Check: should return no rows (no Detour table still points at auth.users).
select conrelid::regclass as detour_table, conname
from pg_constraint
where contype = 'f' and confrelid = 'auth.users'::regclass and conrelid::regclass::text like 'detour\_%';
