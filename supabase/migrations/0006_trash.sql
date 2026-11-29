-- Detour: keep a copy of every deleted row, and record what deleted it.
-- Added after data disappeared twice with no clear cause. Lets us restore rows and tells us
-- whether a delete came from the app (deleted_by_uid set, session_user = authenticator), the SQL
-- editor (session_user = postgres) or a login being removed (cascade, session_user = supabase_auth_admin).
-- TRUNCATE (what most "clean the database" scripts use) is captured too: the rows are copied to the
-- trash just before the table is emptied, with table_name suffixed ' (truncate)'. Run once.

create table detour_trash (
  id              bigint generated always as identity primary key,
  table_name      text not null,
  row_data        jsonb not null,
  user_id         uuid,
  deleted_at      timestamptz not null default now(),
  session_role    text,         -- who connected: authenticator (app/API), postgres (SQL editor), supabase_auth_admin
  deleted_by_uid  uuid,         -- the signed-in user, when the delete came through the app
  jwt_role        text          -- 'authenticated' for the app
);
create index detour_trash_user on detour_trash (user_id, deleted_at desc);

alter table detour_trash enable row level security;
create policy detour_own_trash on detour_trash for select to authenticated using (user_id = auth.uid());
grant select on detour_trash to authenticated;

create function detour_to_trash() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into detour_trash (table_name, row_data, user_id, session_role, deleted_by_uid, jwt_role)
  values (tg_table_name, to_jsonb(old), old.user_id, session_user, auth.uid(),
          current_setting('request.jwt.claim.role', true));
  return old;
end $$;

create trigger detour_trash_settings      after delete on detour_settings      for each row execute function detour_to_trash();
create trigger detour_trash_places        after delete on detour_places        for each row execute function detour_to_trash();
create trigger detour_trash_visits        after delete on detour_visits        for each row execute function detour_to_trash();
create trigger detour_trash_trips         after delete on detour_trips         for each row execute function detour_to_trash();
create trigger detour_trash_experiences   after delete on detour_experiences   for each row execute function detour_to_trash();
create trigger detour_trash_country_marks after delete on detour_country_marks for each row execute function detour_to_trash();
create trigger detour_trash_region_marks  after delete on detour_region_marks  for each row execute function detour_to_trash();

-- TRUNCATE skips row triggers: copy the whole table before it is emptied.
create function detour_truncate_to_trash() returns trigger language plpgsql security definer set search_path = public as $$
begin
  execute format(
    'insert into detour_trash (table_name, row_data, user_id, session_role, deleted_by_uid, jwt_role)
     select %L, to_jsonb(t), t.user_id, session_user, auth.uid(), current_setting(''request.jwt.claim.role'', true) from %I t',
    tg_table_name || ' (truncate)', tg_table_name);
  return null;
end $$;

create trigger detour_trash_truncate_settings      before truncate on detour_settings      for each statement execute function detour_truncate_to_trash();
create trigger detour_trash_truncate_places        before truncate on detour_places        for each statement execute function detour_truncate_to_trash();
create trigger detour_trash_truncate_visits        before truncate on detour_visits        for each statement execute function detour_truncate_to_trash();
create trigger detour_trash_truncate_trips         before truncate on detour_trips         for each statement execute function detour_truncate_to_trash();
create trigger detour_trash_truncate_experiences   before truncate on detour_experiences   for each statement execute function detour_truncate_to_trash();
create trigger detour_trash_truncate_country_marks before truncate on detour_country_marks for each statement execute function detour_truncate_to_trash();
create trigger detour_trash_truncate_region_marks  before truncate on detour_region_marks  for each statement execute function detour_truncate_to_trash();

notify pgrst, 'reload schema';

-- Later, to see what was deleted and by what:
--   select deleted_at, table_name, session_role, deleted_by_uid, jwt_role, row_data->>'name'
--   from detour_trash order by deleted_at desc limit 50;
