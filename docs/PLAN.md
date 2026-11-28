# Detour build plan

Goal: a hosted travel tracker that Yasin and his two brothers each use with their own login and
their own private data, then grows into the "much more detailed" version. Each phase ends with
something that works, and Yasin signs off before the next one starts.

| # | Phase | Outcome | Model / effort |
|---|---|---|---|
| 0 | Run it | The ported app runs locally with Yasin's data imported | You, 5 min |
| 1 | TypeScript + modules | Same app, same behavior, split into typed modules | Sonnet, normal |
| 2 | Accounts + database | Supabase login, data saved per user, backup import into an account | **Opus**, high (storage layer and sync are where bugs hid last time) |
| 3 | Richer data model | Multiple visits per place, ordered trip itineraries, tag filters | Sonnet, normal |
| 4 | Ship it | Deployed on Vercel, invite-only signup, brothers onboarded | Sonnet (Haiku is fine) |
| 5 | Detail features | Pick from the menu below, one at a time | Sonnet; Opus for sharing |

## Phase 0: run it (Yasin)
1. Install Node 20+ (`node -v` to check).
2. In this folder: `npm install`, then `npm run dev`, open the URL it prints.
3. Settings > Restore from file > `data-import/yasin-detour-backup-2026-11-28.json` > Replace.
4. Check: 8 places, Sweden regions shaded on the map, header says "Local mode".

## Phase 1: TypeScript + module split (no new features)
- Vite + TypeScript. Suggested layout: `src/state/` (types, store, derive), `src/map/` (load,
  render, hit-test, panel, view bar), `src/views/` (places, log, trips, rank, stats, settings),
  `src/ui/` (modal, toast, tag picker, radar).
- Types for Place, Experience, Trip, Marks, Settings matching `docs/LEGACY-FORMAT.md`.
- Keep the `Store` interface (`load`, `put`, `delete`, `subscribe`) so Phase 2 only swaps the backend.
- Replace raw `innerHTML` string building with a renderer that escapes by default
  (lit-html or Preact; pick one and say why). Optional but recommended.
- Done when: every tab behaves exactly as before, backup import/export round-trips, `npm run build`
  passes with no type errors.

## Phase 2: accounts + database
- Create a Supabase project, apply `supabase/migrations/0001_init.sql`.
- Auth: magic-link email (simplest for three people). Turn off open signups later in Phase 4.
- `SupabaseStore` implementing the Phase 1 interface. Optimistic updates, last-write-wins on
  `updated_at`, never mutate data returned from the client library.
- Importer: legacy backup JSON -> new tables, per `docs/LEGACY-FORMAT.md` mapping. Idempotent via
  `legacy_id` (running it twice must not duplicate).
- localStorage stays as an offline cache only.
- Done when: log in on two browsers, edit in one, see it in the other after reload; a second
  test account sees none of Yasin's data.

## Phase 3: richer data model
- Place page with a visit list (add visit: tier, dates, nights or months, optional trip). Place status
  = best visit tier (`place_summary` view).
- Trip itinerary: ordered places (drag to reorder), visits created from the trip.
- Tag filters on Places and Log. Search across everything.
- Stats updated for visits (e.g. nights per country, months lived per country).

## Phase 4: ship it
- Vercel (or Netlify/Cloudflare Pages) with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
- Supabase auth: disable public signups, invite the two brothers by email.
- Add Supabase auth redirect URL for the production domain.
- PWA manifest so it installs on phones (home screen icon).

## Phase 5 menu (pick in any order)
- **Brothers' map compare**: apply `supabase/later/0002_sharing.sql`, overlay or side-by-side maps,
  "who has been where" leaderboard.
- **Photos**: Supabase Storage bucket per user, photos on places, visits and experiences.
- **Year in review**: Wrapped-style page per year (countries, nights away, top places, languages).
- **Disc golf mode**: courses as places with a course type, rounds as experiences with scores.
- **Bucket list planner**: wishlist places with priority and target year, tied to language goals.
- **Costs**: per-trip budget vs actual by category, cost per day.
- **Offline-first**: queue edits while offline, sync on reconnect.
- **UN-193 counter**: explicit country list instead of the Natural Earth 204.

## Open decisions for Yasin
1. Login method: magic link (default) or Google sign-in?
2. Domain: free `*.vercel.app` or buy one?
3. Should brothers see each other's maps at all (Phase 5) or stay fully separate?
