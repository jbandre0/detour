-- Detour: initial schema (Phase 2). Paste into the Supabase SQL editor and run once.
--
-- The Supabase project is shared with another app (Daftar), so:
--   * every object Detour creates starts with `detour_` and lives in `public`;
--   * nothing here touches existing objects: no trigger on auth.users, no publication changes;
--   * the settings row is created lazily by the app on first load.
-- Every row belongs to one user and row-level security keeps it private (owner only).
--
-- Phase 2 keeps tier and visit dates on the place row, like the app stores them today.
-- Phase 3 moves them to a `detour_visits` table:
--   insert into detour_visits (user_id, place_id, tier, start_date, end_date, nights, months_lived)
--   select user_id, id, tier, first_visit, last_visit, nights, coalesce(years,0)*12 + coalesce(months,0)
--   from detour_places where tier is not null;
-- then drops those columns.

create type detour_tier as enum ('layover', 'day', 'stay', 'live');

-- Rating traits and currency. One row per user, created by the app on first load.
create table detour_settings (
  user_id     uuid primary key references auth.users on delete cascade default auth.uid(),
  rating_axes jsonb not null default '[
    {"id":"food","name":"Food"},{"id":"walk","name":"Walkability"},{"id":"scenery","name":"Scenery"},
    {"id":"vibes","name":"Vibes"},{"id":"value","name":"Value for money"},{"id":"safety","name":"Felt safe"},
    {"id":"people","name":"People"},{"id":"lang","name":"Language ease"},{"id":"return","name":"Would return"}]',
  currency    text not null default 'USD',
  updated_at  timestamptz not null default now()
);

create table detour_places (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id    text,                        -- id from the old backup file, for idempotent import
  name         text not null,
  country_code text not null,               -- ADM0_A3, e.g. SWE
  region_key   text,                        -- e.g. SE-AB; null = whole country
  region_name  text,
  lat          double precision,
  lon          double precision,
  -- Status. A wishlist place has wishlist = true and tier = null ("want" in the app).
  wishlist     boolean not null default false,
  tier         detour_tier,
  -- Visit data (moves to detour_visits in Phase 3).
  first_visit  date,
  last_visit   date,
  nights       integer,                     -- used when tier <> 'live'
  years        numeric,                     -- used when tier = 'live'
  months       numeric,                     -- decimals allowed (4.5)
  ratings      jsonb not null default '{}', -- {axisId: 1..10}
  notes        text,
  tags         text[] not null default '{}',
  elo          integer not null default 1500,
  matches      integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, legacy_id),
  check (not (wishlist and tier is not null))
);

create table detour_trips (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id  text,
  name       text not null,
  start_date date,
  end_date   date,
  -- Ordered place ids. Phase 3 moves this to a detour_trip_places table (position = array index).
  place_ids  uuid[] not null default '{}',
  transport  text,
  cost       numeric,
  currency   text,
  languages  text[] not null default '{}',
  words      text,
  journal    text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, legacy_id)
);

create table detour_experiences (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id   text,
  place_id    uuid references detour_places on delete set null,
  trip_id     uuid references detour_trips on delete set null,
  title       text not null,
  category    text not null default 'Other',
  occurred_on date,
  occurred_at time,
  rating      smallint check (rating between 0 and 10),  -- 0 = unrated
  details     text,                         -- score, distance, price... ("score" in the app)
  notes       text,
  tags        text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, legacy_id)
);

-- Manual map shading, independent of places. One row per marked country / region.
create table detour_country_marks (
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  country_code text not null,
  status       text not null check (status in ('want','layover','day','stay','live')),
  updated_at   timestamptz not null default now(),
  primary key (user_id, country_code)
);

create table detour_region_marks (
  user_id    uuid not null references auth.users on delete cascade default auth.uid(),
  region_key text not null,
  status     text not null check (status in ('want','layover','day','stay','live')),
  updated_at timestamptz not null default now(),
  primary key (user_id, region_key)
);

create index detour_places_user_country on detour_places (user_id, country_code);
create index detour_trips_user on detour_trips (user_id);
create index detour_experiences_user_date on detour_experiences (user_id, occurred_on);
create index detour_experiences_place on detour_experiences (place_id);

-- Last write wins on updated_at.
-- The client stamps updated_at with the time of the edit. Future stamps are capped at now() + 1
-- minute (clock skew), a missing stamp becomes now(), and an update older than the stored row is
-- skipped, so a write queued offline cannot overwrite a newer edit from another device.
create function detour_touch() returns trigger language plpgsql set search_path = public as $$
begin
  if new.updated_at is null or new.updated_at > now() + interval '1 minute' then
    new.updated_at = now();
  end if;
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- older than what is stored: keep the stored row
  end if;
  return new;
end $$;

create trigger detour_touch_settings      before insert or update on detour_settings      for each row execute function detour_touch();
create trigger detour_touch_places        before insert or update on detour_places        for each row execute function detour_touch();
create trigger detour_touch_trips         before insert or update on detour_trips         for each row execute function detour_touch();
create trigger detour_touch_experiences   before insert or update on detour_experiences   for each row execute function detour_touch();
create trigger detour_touch_country_marks before insert or update on detour_country_marks for each row execute function detour_touch();
create trigger detour_touch_region_marks  before insert or update on detour_region_marks  for each row execute function detour_touch();

-- Row-level security: owner only.
alter table detour_settings      enable row level security;
alter table detour_places        enable row level security;
alter table detour_trips         enable row level security;
alter table detour_experiences   enable row level security;
alter table detour_country_marks enable row level security;
alter table detour_region_marks  enable row level security;

create policy detour_own_settings      on detour_settings      for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy detour_own_places        on detour_places        for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy detour_own_trips         on detour_trips         for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy detour_own_experiences   on detour_experiences   for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy detour_own_country_marks on detour_country_marks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy detour_own_region_marks  on detour_region_marks  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- An experience may only point at the same user's place / trip.
-- (RLS alone would let a crafted request reference another user's uuid.)
create function detour_check_exp_refs() returns trigger language plpgsql set search_path = public as $$
begin
  if new.place_id is not null and not exists (select 1 from detour_places p where p.id = new.place_id and p.user_id = new.user_id) then
    raise exception 'place % does not belong to this user', new.place_id;
  end if;
  if new.trip_id is not null and not exists (select 1 from detour_trips t where t.id = new.trip_id and t.user_id = new.user_id) then
    raise exception 'trip % does not belong to this user', new.trip_id;
  end if;
  return new;
end $$;
create trigger detour_check_exp_refs before insert or update on detour_experiences
  for each row execute function detour_check_exp_refs();
