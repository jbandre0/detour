-- Detour Phase 3a, step 1 of 2: visits. ADDITIVE ONLY, safe to run while the Phase 2 app is live.
-- Paste into the Supabase SQL editor and run once. Then deploy the Phase 3a app, check it, and
-- only then run 0003_drop_place_visit_columns.sql.
--
-- Shared Supabase project (Daftar): every object is prefixed detour_, nothing existing is touched.

-- The app stops writing detour_places.tier now, so this old check (wishlist and tier not both set)
-- could reject moving a visited place back to the wishlist. Dropping a check is safe for the old app.
alter table detour_places drop constraint if exists detour_places_check;

-- One row per time you were somewhere. A place's status is its best visit tier.
create table detour_visits (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id    text,                        -- for idempotent import of old backups
  place_id     uuid not null references detour_places on delete cascade,
  trip_id      uuid references detour_trips on delete set null,
  tier         detour_tier not null,
  start_date   date,
  end_date     date,
  nights       integer,                     -- used when tier <> 'live'
  months_lived numeric,                     -- used when tier = 'live'; decimals allowed (4.5)
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, legacy_id)
);

create index detour_visits_place on detour_visits (place_id);
create index detour_visits_user_start on detour_visits (user_id, start_date);
create index detour_visits_trip on detour_visits (trip_id);

create trigger detour_touch_visits before insert or update on detour_visits
  for each row execute function detour_touch();

alter table detour_visits enable row level security;
create policy detour_own_visits on detour_visits for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- A visit may only point at the same user's place / trip.
create function detour_check_visit_refs() returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from detour_places p where p.id = new.place_id and p.user_id = new.user_id) then
    raise exception 'place % does not belong to this user', new.place_id;
  end if;
  if new.trip_id is not null and not exists (select 1 from detour_trips t where t.id = new.trip_id and t.user_id = new.user_id) then
    raise exception 'trip % does not belong to this user', new.trip_id;
  end if;
  return new;
end $$;
create trigger detour_check_visit_refs before insert or update on detour_visits
  for each row execute function detour_check_visit_refs();

-- Move today's per-place visit data into one visit per place. legacy_id = 'place:<place id>'
-- so re-running this block (or importing the same backup later) never duplicates it.
insert into detour_visits (user_id, legacy_id, place_id, tier, start_date, end_date, nights, months_lived, updated_at)
select p.user_id, 'place:' || p.id, p.id, p.tier, p.first_visit, p.last_visit,
       case when p.tier = 'live' then null else p.nights end,
       case when p.tier = 'live' and (p.years is not null or p.months is not null)
            then coalesce(p.years, 0) * 12 + coalesce(p.months, 0) end,
       p.updated_at
from detour_places p
where p.tier is not null
on conflict (user_id, legacy_id) do nothing;

-- Per-place summary. The app reads places through this view; it applies the same rules in
-- src/state/summary.ts after local edits so the screen updates instantly.
-- Tier order is the enum order: layover < day < stay < live.
create view detour_place_summary with (security_invoker = true) as
select p.id, p.user_id, p.legacy_id, p.name, p.country_code, p.region_key, p.region_name,
       p.lat, p.lon, p.wishlist, p.ratings, p.notes, p.tags, p.elo, p.matches,
       p.created_at, p.updated_at,
       v.best_tier, v.first_visit, v.last_visit, v.total_nights, v.total_months, coalesce(v.visit_count, 0) as visit_count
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
