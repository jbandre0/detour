-- Detour Phase 3a, step 2 of 2. Run ONLY after 0002_visits.sql has run AND the Phase 3a app is
-- deployed and you have checked your places and visits look right. Close/reload old tabs first:
-- an old tab would still try to write these columns.
--
-- Visit data now lives in detour_visits; the app no longer reads or writes these columns.
-- (The wishlist/tier check constraint goes away with the tier column.)
alter table detour_places
  drop column tier,
  drop column first_visit,
  drop column last_visit,
  drop column nights,
  drop column years,
  drop column months;
