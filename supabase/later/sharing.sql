-- OPTIONAL, Phase 5 (number it after the last migration when applied): let brothers see each other's maps (read-only). Not applied in Phase 2.
-- Owner grants a viewer read access; viewer can then read the owner's rows. Nobody can write
-- someone else's data. Shared Supabase project: every object keeps the `detour_` prefix.

create table detour_shares (
  owner_id   uuid not null references auth.users on delete cascade default auth.uid(),
  viewer_id  uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);
alter table detour_shares enable row level security;
create policy detour_manage_own on detour_shares for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy detour_see_granted on detour_shares for select to authenticated using (viewer_id = auth.uid());

create function detour_can_view(owner uuid) returns boolean language sql stable security definer set search_path = public as $$
  select owner = auth.uid() or exists (select 1 from detour_shares s where s.owner_id = owner and s.viewer_id = auth.uid())
$$;

-- Read policies alongside the owner-only ones from 0001 (policies are OR'ed).
create policy detour_shared_read_settings      on detour_settings      for select to authenticated using (detour_can_view(user_id));
create policy detour_shared_read_places        on detour_places        for select to authenticated using (detour_can_view(user_id));
create policy detour_shared_read_visits       on detour_visits        for select to authenticated using (detour_can_view(user_id));
create policy detour_shared_read_trips         on detour_trips         for select to authenticated using (detour_can_view(user_id));
create policy detour_shared_read_experiences   on detour_experiences   for select to authenticated using (detour_can_view(user_id));
create policy detour_shared_read_country_marks on detour_country_marks for select to authenticated using (detour_can_view(user_id));
create policy detour_shared_read_region_marks  on detour_region_marks  for select to authenticated using (detour_can_view(user_id));
