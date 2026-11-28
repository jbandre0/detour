-- Detour: initial schema. Every row belongs to one user; RLS makes each person's data private.
-- Apply in Phase 2 (Supabase SQL editor or `supabase db push`).

create type tier as enum ('layover', 'day', 'stay', 'live');

create table profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  created_at   timestamptz not null default now()
);

create table settings (
  user_id     uuid primary key references auth.users on delete cascade default auth.uid(),
  rating_axes jsonb not null default '[
    {"id":"food","name":"Food"},{"id":"walk","name":"Walkability"},{"id":"scenery","name":"Scenery"},
    {"id":"vibes","name":"Vibes"},{"id":"value","name":"Value for money"},{"id":"safety","name":"Felt safe"},
    {"id":"people","name":"People"},{"id":"lang","name":"Language ease"},{"id":"return","name":"Would return"}]',
  currency    text not null default 'USD',
  updated_at  timestamptz not null default now()
);

create table places (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id    text,
  name         text not null,
  country_code text not null,               -- ADM0_A3, e.g. SWE
  region_key   text,                        -- e.g. SE-AB; null = whole country
  region_name  text,
  lat          double precision,
  lon          double precision,
  wishlist     boolean not null default false,
  ratings      jsonb not null default '{}',  -- {axisId: 1..10}
  notes        text,
  tags         text[] not null default '{}',
  elo          integer not null default 1500,
  matches      integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, legacy_id)
);

create table trips (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id  text,
  name       text not null,
  start_date date,
  end_date   date,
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

-- One row per time you were somewhere. A place's status is its best visit tier.
create table visits (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  place_id     uuid not null references places on delete cascade,
  trip_id      uuid references trips on delete set null,
  tier         tier not null,
  start_date   date,
  end_date     date,
  nights       integer,
  months_lived numeric,                     -- decimals allowed (4.5)
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table trip_places (
  trip_id  uuid not null references trips on delete cascade,
  place_id uuid not null references places on delete cascade,
  position integer not null default 0,
  primary key (trip_id, place_id)
);

create table experiences (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users on delete cascade default auth.uid(),
  legacy_id   text,
  place_id    uuid references places on delete set null,
  trip_id     uuid references trips on delete set null,
  title       text not null,
  category    text not null default 'Other',
  occurred_on date,
  occurred_at time,
  rating      smallint check (rating between 0 and 10),
  details     text,                         -- score, distance, price...
  notes       text,
  tags        text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, legacy_id)
);

-- Manual map shading, independent of places.
create table country_marks (
  user_id      uuid not null references auth.users on delete cascade default auth.uid(),
  country_code text not null,
  status       text not null check (status in ('want','layover','day','stay','live')),
  updated_at   timestamptz not null default now(),
  primary key (user_id, country_code)
);

create table region_marks (
  user_id    uuid not null references auth.users on delete cascade default auth.uid(),
  region_key text not null,
  status     text not null check (status in ('want','layover','day','stay','live')),
  updated_at timestamptz not null default now(),
  primary key (user_id, region_key)
);

create index on places (user_id, country_code);
create index on visits (place_id);
create index on experiences (user_id, occurred_on);

-- Per-place summary the UI reads instead of recomputing.
create view place_summary with (security_invoker = true) as
select p.*,
  (select v.tier from visits v where v.place_id = p.id order by v.tier desc limit 1) as best_tier,
  (select min(v.start_date) from visits v where v.place_id = p.id) as first_visit,
  (select max(coalesce(v.end_date, v.start_date)) from visits v where v.place_id = p.id) as last_visit,
  (select coalesce(sum(v.nights), 0) from visits v where v.place_id = p.id) as total_nights,
  (select coalesce(sum(v.months_lived), 0) from visits v where v.place_id = p.id) as total_months,
  (select count(*) from visits v where v.place_id = p.id) as visit_count
from places p;

-- updated_at
create function touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t before update on settings      for each row execute function touch();
create trigger t before update on places        for each row execute function touch();
create trigger t before update on trips         for each row execute function touch();
create trigger t before update on visits        for each row execute function touch();
create trigger t before update on experiences   for each row execute function touch();
create trigger t before update on country_marks for each row execute function touch();
create trigger t before update on region_marks  for each row execute function touch();

-- New user -> profile + settings
create function on_signup() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));
  insert into settings (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function on_signup();

-- Row-level security: owner only
alter table profiles      enable row level security;
alter table settings      enable row level security;
alter table places        enable row level security;
alter table trips         enable row level security;
alter table visits        enable row level security;
alter table trip_places   enable row level security;
alter table experiences   enable row level security;
alter table country_marks enable row level security;
alter table region_marks  enable row level security;

create policy own on profiles      for all using (id = auth.uid())      with check (id = auth.uid());
create policy own on settings      for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on places        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on trips         for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on visits        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on experiences   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on country_marks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on region_marks  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on trip_places   for all
  using (exists (select 1 from trips t where t.id = trip_id and t.user_id = auth.uid()))
  with check (exists (select 1 from trips t where t.id = trip_id and t.user_id = auth.uid()));
