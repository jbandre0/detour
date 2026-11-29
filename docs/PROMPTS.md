# Paste-ready prompts for Claude Code

Run `claude` in this folder, then paste one phase at a time. Each prompt asks for a plan first;
approve it (or push back) before any code gets written.

---

## Phase 1: TypeScript + modules

```
Read CLAUDE.md, docs/PLAN.md (Phase 1) and docs/LEGACY-FORMAT.md.

Convert this project to Vite + TypeScript and split src/main.js into modules, with NO behavior
change. Every tab, the map view bar, tag suggestions, backup export/import and the Elo ranking
must work exactly as now.

Requirements:
- Types for Place, Experience, Trip, Marks, Settings that match docs/LEGACY-FORMAT.md.
- A Store interface (load, put, delete, subscribe) with a LocalStore implementation (localStorage
  key "detour.v1") so Phase 2 can swap in Supabase without touching views.
- Keep the canvas map approach and the region key scheme described in CLAUDE.md.
- Rendering must escape user text by default. Propose lit-html or Preact and justify it.
- npm run build with zero type errors.

First give me the file layout and the renderer choice. Wait for my OK before writing code.
When done, tell me how to verify it in under 5 minutes.
```

---

## Phase 2: accounts + database

```
Read CLAUDE.md, docs/PLAN.md (Phase 2), docs/LEGACY-FORMAT.md, src/state/store.ts,
src/state/localStore.ts and supabase/migrations/0001_init.sql. Phase 1 is done (TypeScript, lit-html,
Store interface, tests). Pages deploys from main via .github/workflows/deploy.yml.

Add Supabase: magic-link email login and a SupabaseStore implementing the existing Store
interface. The Supabase project is SHARED with another app (Daftar), so:
- Do not touch anything that already exists there. Every Detour object gets a `detour_` prefix:
  tables (detour_places, detour_trips, ...), the enum, the view, the functions, the triggers and
  the policies. Everything stays in the `public` schema (no custom schema).
- No trigger on auth.users (it would fire for Daftar signups). Create the user's settings row
  lazily on first load instead.
- Row-level security on every table, owner-only, using auth.uid().
- Rewrite supabase/migrations/0001_init.sql with those changes. Review it first and tell me what
  you changed. I will paste it into the Supabase SQL editor myself.

Decision already made: in this phase KEEP tier and visit dates on the place row, matching how the
app stores them today (tier, firstVisit, lastVisit, nights, years, months). Do NOT build the
`visits` table or place_summary view yet. That is Phase 3. Keep the schema easy to migrate to it.

Credentials: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are already in .env.local (gitignored,
never commit). Update .env.example with placeholders. The deploy workflow reads them from GitHub
repo Variables; tell me exactly where to add them. Never ask for or use the service role key.

Requirements:
- Sign-in screen when signed out, sign-out button, header shows who is signed in and sync status
  (replaces "Local mode"). Keep a working signed-out/local path only if it is cheap; otherwise
  require login.
- Optimistic updates; last-write-wins on updated_at; ignore stale echoes; never mutate objects
  returned by the client (see "Bugs already hit" in CLAUDE.md).
- Normalize on the way in: numeric strings to numbers ("4.5" -> 4.5, "" -> null).
- Importer from the legacy backup JSON into the new tables per LEGACY-FORMAT.md (adapted to the
  decision above), idempotent via legacy_id (running it twice must not duplicate). Wire it to
  Settings > Restore when signed in. tests/fixtures/sample-backup.json is the test input.
  My real file is in data-import/ (local only). Never read it into anything committed.
- localStorage only as an offline cache.
- Magic-link redirect must work on both http://localhost:5173/detour/ and
  https://jbandre0.github.io/detour/ (base path /detour/, hash routing for tabs).
- Keep tests green and add tests for the importer mapping and the last-write-wins logic.

Plan first (files, schema changes, risks) and wait for my approval. Then build. When done, give me
a step-by-step Supabase checklist (run the SQL, Authentication > URL Configuration > add the two
redirect URLs without changing Site URL, check Email provider is on) and a test checklist: two
browsers same account, and a second account that must see none of my data.
```

---

## Phase 3: richer data model

```
Read CLAUDE.md and docs/PLAN.md (Phase 3).

Build: a place detail page with a list of visits (tier, dates, nights or months lived, optional
trip); place status = best visit tier via the place_summary view; trip itineraries with ordered,
drag-to-reorder places; tag filters on Places and Log; one search box across places, experiences
and trips; stats updated to use visits.

"Lived" visits use years + months (decimals allowed), not nights. Keep the map's Regions/Countries
views and tier chips working off visit data plus manual marks.

Plan first (UI sketch in words + any schema changes as a new migration), wait for approval.
```

---

## Phase 4: ship it

```
Read CLAUDE.md and docs/PLAN.md (Phase 4).

Get Detour deployed for me and my two brothers: Vercel deploy with env vars, Supabase auth
redirect URLs for the production domain, public signups disabled with invites by email, and a PWA
manifest + icons so it installs on phones. Give me exact click-by-click steps for anything I have
to do in the Vercel or Supabase dashboards. Plan first, wait for approval.
```

---

## Phase 5 template

```
Read CLAUDE.md and docs/PLAN.md (Phase 5 menu). Build: <pick one item>.
Plan first with any schema changes as a new migration, wait for approval, then build it.
```
