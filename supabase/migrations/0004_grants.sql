-- Detour: explicit table privileges for signed-in users.
-- This shared project does not reliably grant new tables to the `authenticated` role, so the app
-- got "permission denied for table detour_trips (42501)". Row-level security still limits every
-- row to its owner; these grants only let signed-in users reach the tables at all.
-- Nothing is granted to `anon` (signed-out visitors). Safe to run more than once.

grant select, insert, update, delete on
  detour_settings,
  detour_places,
  detour_visits,
  detour_trips,
  detour_experiences,
  detour_country_marks,
  detour_region_marks
to authenticated;

grant select on detour_place_summary to authenticated;

notify pgrst, 'reload schema';
