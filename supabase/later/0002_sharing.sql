-- OPTIONAL, Phase 5: let brothers see each other's maps (read-only). Not applied in Phase 2.
-- Owner grants a viewer read access; viewer can then read the owner's rows. Nobody can write
-- someone else's data.

create table shares (
  owner_id   uuid not null references auth.users on delete cascade default auth.uid(),
  viewer_id  uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id),
  check (owner_id <> viewer_id)
);
alter table shares enable row level security;
create policy manage_own on shares for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy see_granted on shares for select using (viewer_id = auth.uid());

create function can_view(owner uuid) returns boolean language sql stable security definer set search_path = public as $$
  select owner = auth.uid() or exists (select 1 from shares s where s.owner_id = owner and s.viewer_id = auth.uid())
$$;

-- Read policies alongside the owner-only ones from 0001 (policies are OR'ed).
create policy shared_read on profiles      for select using (can_view(id));
create policy shared_read on places        for select using (can_view(user_id));
create policy shared_read on visits        for select using (can_view(user_id));
create policy shared_read on trips         for select using (can_view(user_id));
create policy shared_read on experiences   for select using (can_view(user_id));
create policy shared_read on country_marks for select using (can_view(user_id));
create policy shared_read on region_marks  for select using (can_view(user_id));
