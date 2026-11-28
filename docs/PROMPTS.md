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
Read CLAUDE.md, docs/PLAN.md (Phase 2), docs/LEGACY-FORMAT.md and
supabase/migrations/0001_init.sql.

Add Supabase: auth (magic-link email) and a SupabaseStore implementing the existing Store
interface, using the schema in 0001_init.sql (review it first and tell me if you'd change
anything before I apply it).

Requirements:
- Env vars VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (.env.example exists).
- Sign-in screen, sign-out button, header shows who is signed in and sync status.
- Optimistic updates; last-write-wins on updated_at; ignore stale echoes; never mutate objects
  returned by the client (see "Bugs already hit" in CLAUDE.md).
- Importer from the legacy backup JSON into the new tables per the mapping in LEGACY-FORMAT.md,
  idempotent via legacy_id. Wire it to Settings > Restore when signed in.
- localStorage only as an offline cache.
- Walk me through creating the Supabase project and applying the migration, step by step.

Plan first, wait for approval. When done, give me a test checklist covering: two browsers same
account, and a second account that must see none of my data.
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
