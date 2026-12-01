# Wayfarer build plan

Goal: a hosted travel tracker that Yasin and his two brothers each use with their own login and
their own private data, then grows into the "much more detailed" version. Each phase ends with
something that works, and Yasin signs off before the next one starts.

| # | Phase | Outcome | Model / effort |
|---|---|---|---|
| 0 | Run it | The ported app runs locally with Yasin's data imported | You, 5 min |
| 1 | TypeScript + modules | Same app, same behavior, split into typed modules | Sonnet, normal |
| 2 | Accounts + database | Supabase login, data saved per user, backup import into an account | **Opus**, high (storage layer and sync are where bugs hid last time) |
| 3 | Richer data model | Multiple visits per place, ordered trip itineraries, tag filters | Sonnet, normal |
| 4 | Ship it | Live on GitHub Pages, invite-only sign-in, installs on phones, brothers onboarded | Sonnet (Haiku is fine) |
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
Hosting stays on GitHub Pages (`https://jbandre0.github.io/<repo name>/`, deployed by
`.github/workflows/deploy.yml` on every push to main). Vercel would add preview links and server
code, neither of which Wayfarer needs.

Built:
- Sign-in is invite-only from the app (`shouldCreateUser: false`). Project-wide signups stay ON
  because the Supabase project is shared with Daftar, which needs them.
- "Email has a code? Enter it instead" on the check-your-email screen (`verifyOtp`). Needed on
  iPhone: a home-screen app has its own storage, so the email link signs in Safari, not the app.
  Only works once the email template carries `{{ .Token }}` (step 3 below).
- PWA manifest (`public/manifest.webmanifest`) + 192/512/maskable icons. No service worker:
  the app shell needs a connection to open; data is still cached per device. (Offline-first is Phase 5.)

Yasin's dashboard checklist (Supabase project shared with Daftar: change only what is listed):
1. Authentication > URL Configuration > Redirect URLs: `https://jbandre0.github.io/<repo name>/**` is
   listed (add it if not). Do NOT change Site URL, it is Daftar's.
2. Authentication > Users > Add user > Create new user, once per brother: their email, any long
   random password (never used), tick Auto Confirm User. Not "Send invitation": invite links go to
   Daftar's Site URL. Daftar's signup trigger also gives them a Daftar trial; harmless.
3. Only if anyone installs on an iPhone: set up custom SMTP (Authentication > Emails > SMTP
   Settings, e.g. Resend free tier), then in Authentication > Emails > Templates > Magic Link add
   a line `Or enter this code: {{ .Token }}`. Both are project-wide, so Daftar's emails change too.
4. DONE (confirmed 2026-11-30: the old place columns no longer exist): `supabase/migrations/0003_drop_place_visit_columns.sql`.
   Running it again just errors ("column tier does not exist"), which is harmless.

Renaming the app/repo (done: Detour -> Wayfarer). Checklist for the GitHub + Supabase side:
1. GitHub: Settings > General > Repository name. The Pages URL becomes `https://jbandre0.github.io/<new name>/`.
2. Locally: `git remote set-url origin https://github.com/jbandre0/<new name>.git`.
3. Set `base` in `vite.config.ts` to `/<new name>/`, push (or Actions > "Deploy to GitHub Pages" > Run
   workflow). A rename alone does not redeploy, and the base path must match the repo name.
4. Supabase > Authentication > URL Configuration > Redirect URLs: add `https://jbandre0.github.io/<new name>/**`
   (leave Site URL alone, it is Daftar's). Sign-in links fail until this is added.
5. Reinstall the home-screen app from the new URL (the old URL no longer exists). Data is safe: it is in your account.

Install: iPhone: Safari > Share > Add to Home Screen. Android: Chrome > menu > Install app.

## Phase 5 menu (pick in any order)
- **Brothers' map compare**: apply `supabase/later/0002_sharing.sql`, overlay or side-by-side maps,
  "who has been where" leaderboard.
- **Photos** (DONE as links, not storage): one album link (Google/Apple Photos) per visit and per trip, shown on the place page and trip cards. See CLAUDE.md "Photo albums".
- **Year in review** (DONE): Wrapped-style page per year at `#stats/<year>` (countries with first-time marks, nights, days on the road, km, where you slept most, best-rated, trips, home for a while, experiences, languages, share). See CLAUDE.md.
- **Disc golf mode** (SKIPPED on purpose: UDisc already does scoring and course maps better; log a round as an experience instead). The `course_holes`, `course_par` and `strokes` columns from 0008 stay in the database, unused.
- **Bucket list planner** (DONE): wishlist places with priority, target year and a language to learn, planner at `#places/bucket`, controls on the place page. Needs `0008_phase5.sql`. See CLAUDE.md.
- **Costs** (DONE): per-trip budget by category and itemised expenses in the trip editor, budget vs actual + cost per day on trip cards, spend in Stats and Year in review. Needs `0008_phase5.sql`. See CLAUDE.md.
- **Offline-first** (DONE): the app opens offline (service worker + self-hosted fonts), starts from the saved login without a connection; edits queue and sync on reconnect. See CLAUDE.md "Offline".
- **National Parks edition** (step 1 DONE: list of 63, `park_code` link, park rating axes, checklist at `#places/parks`; step 2: map button zooming to the US, a territory per park that fills in when visited, emblems on the map; needs `0009_park_code.sql`). See CLAUDE.md.
- **UN-193 counter**: explicit country list instead of the Natural Earth 204.

## Open decisions for Yasin
1. Login method: magic link (default) or Google sign-in?
2. Domain: free `*.vercel.app` or buy one?
3. Should brothers see each other's maps at all (Phase 5) or stay fully separate?
