# Wayfarer

Formerly called Detour. **Internal identifiers keep the old name on purpose** and must not be renamed
without a data migration: the Supabase tables/functions/policies (`detour_*`), the localStorage keys
(`detour.v1`, `detour.cache.<uid>`, `detour.outbox.<uid>` (unsynced changes!), `detour.auth` (login),
`detour.view`, `detour.plaque`), and the backup file marker `"app": "detour"`. Only what people see
(title, logos, text, docs, repo) says Wayfarer.

Personal travel tracker. Started as a single-file claude.ai artifact; this repo is its move to a real
web app that Yasin and his two brothers each use with their own account and their own data.

## How Yasin works (read first)
- Before building anything non-trivial, show a short plan (what changes, which files, risks) and
  WAIT for approval. One phase at a time, sign-off between phases. See `docs/PLAN.md`.
- When a phase is done: say what changed, how to test it, and what is next. No long recaps.
- Flag when a bigger model or higher effort would materially change the result.

## Commands
```
npm install
npm run dev       # http://localhost:5173/wayfarer/  (dev base path; the deploy uses /<repo name>/)
npm run build     # type-checks (tsc), then outputs dist/
npm run test      # vitest: derive, elo, backup round-trip
npm run typecheck
npm run preview
```

## Where things are
| Path | What |
|---|---|
| `src/main.ts` | Boot: load saved state, load map data, wire redraw-on-change |
| `src/types.ts`, `src/constants.ts` | Place/Experience/Trip/Marks/Settings types (match LEGACY-FORMAT.md), tiers, categories |
| `src/state/` | `state.ts` (S, D, `changed()`, upsert, `setStore`), `store.ts` (Store interface), `localStore.ts`, `supabaseStore.ts` (outbox, refetch, import), `rows.ts` (pure doc<->row + normalizing), `sync.ts` (pure last-write-wins merge), `importer.ts` (pure backup->rows), `summary.ts` (pure place status from visits, mirrors the SQL view), `search.ts` (pure: reorder, tag filter, search everything), `derive.ts` (pure), `elo.ts`, `backup.ts` |
| `src/offline.ts`, `scripts/swPlugin.mjs`, `scripts/sw.template.js` | Offline: service worker saved at build (`dist/sw.js`), registration, Settings status + reset. `src/fonts.ts` self-hosts the fonts (@fontsource) |
| `src/state/bootAuth.ts` | Pure startup decision: with a saved login but no connection, start offline from the cache instead of the sign-in screen |
| `src/supabase.ts`, `src/ui/auth.ts` | Supabase client, sign-in screen (email + password, invite-only), change password, sign out |
| `public/manifest.webmanifest`, `public/img/icon-*.png` | PWA manifest + icons (paths relative, so they work under any base path) |
| `src/map/` | `geo.ts` (load/lookups, atlas colours, ink meshes), `chart.ts` (pure: projection fit, colouring, label axis), `render.ts` (static chart), `fx.ts` (animated layer), `decor.ts` (paper, roses, ships, serpents, flags), `hit.ts`, `panel.ts` (country ledger, search), `viewbar.ts` (cartouche, dial, plaque), `mapState.ts` |
| `src/views/` | One file per tab: places, log, trips, rank, stats, settings (each has its modal). `place.ts`: place page `#places/<id>` + visit editor |
| `src/ui/` | tour (guided tour), modal, toast, status (rail button: tap for sync state, account, sign out), tabs (`#tab/<sub>` routes, renders the rail), icons (rail line icons), flag (framed flag plaque), tagPicker, tagFilter, searchAll (rail 🔍 and `/`), radar |
| `tests/` | Vitest tests. `tests/fixtures/sample-backup.json` is synthetic data in the backup format |
| `src/style.css` | All styles. Atlas tokens on `:root`, light only. Generic kit first (rail, buttons, fields, chips, slips, modal), then the map tab's own rules |
| `index.html` | Markup shell: header/nav, one `<section class="view">` per tab, modal, toast |
| `public/data/a0.topo.json` | Countries = the provinces merged by country (so edges match exactly); names/props from Natural Earth 50m. Props: `n` name, `c` ADM0_A3, `ct` continent, `s` 1 if sovereign |
| `public/data/a1.topo.json` | States/provinces (Natural Earth 10m admin-1, Visvalingam 36%, quantization 60000: Alamasim's detail). Props: `n` name, `c` ADM0_A3, `k` region key |
| `public/data/cities.json` | 3,119 searchable cities: `[name, ADM0_A3, admin1Name, lon, lat, pop]`, pop >= 100k or capital |
| `public/img/parks/<code>.png` | The 63 park emblems (cleaned by `scripts/build-park-emblems.mjs`, ~1.9 MB, saved for offline). Originals in `National Parks/` are gitignored |
| `data-import/*.json` | Yasin's real data. **Local only, gitignored, never commit** (repo is public). Import via Settings > Restore |
| `reference/artifact-v8-single-file.html` | The last published artifact, everything inlined. Reference only |
| `supabase/migrations/0001_init.sql` | Phase 2 schema: `detour_*` tables in a Supabase project SHARED with Daftar. Owner-only RLS |
| `supabase/migrations/0002_visits.sql`, `0003_drop_place_visit_columns.sql` | Phase 3a: visits table + `detour_place_summary` view; then drop the old place columns (0003: ALREADY RUN on the live database, confirmed 2026-11-30: do not suggest it again) |
| `supabase/migrations/0005_keep_data_on_user_delete.sql`, `0006_trash.sql` | No cascade from `auth.users`; deleted/truncated rows are copied to `detour_trash` with who did it |
| `supabase/migrations/0007_photo_links.sql` | `photo_url` on visits and trips (album link). Run it BEFORE the app version that writes it goes live, or visit/trip saves are refused and stay queued |
| `supabase/migrations/0008_phase5.sql` | ONE migration for Phase 5: places `bucket_priority`, `target_year`, `learn_language` (Bucket list) and `course_holes`, `course_par` (Disc golf), experiences `strokes` (Disc golf), trips `budget`, `expenses` JSON (Costs); recreates `detour_place_summary` with the new place columns appended. Run BEFORE the app version that writes them goes live (saves are refused and stay queued until then) |
| `supabase/migrations/0009_park_code.sql` | National Parks: nullable `park_code` on places (4 lowercase letters) and the summary view recreated with it appended. Run BEFORE the app version that writes it goes live (place saves are refused and stay queued until then) |
| `supabase/migrations/0004_grants.sql` | Explicit grants to `authenticated`: this shared project does not grant new tables automatically (caused "permission denied for table detour_trips") |
| `supabase/later/sharing.sql` | Optional brother-to-brother map sharing (Phase 5) |
| `docs/PLAN.md` | Phases, scope, model recommendations |
| `docs/PROMPTS.md` | Paste-ready prompts for each phase |
| `docs/LEGACY-FORMAT.md` | The backup JSON format. This is the import contract, keep it working |
| `scripts/` | Map data build: `build-geo.sh` (slim, simplify, merge countries), `fill-null-geo.mjs` (puts back shapes too tiny to survive, e.g. Vatican), `check-geo.mjs` (fails if any region/country key changes) |

## App structure today (TypeScript modules, rendering with lit-html)
Tabs: Map, Places, Log (experiences), Trips, Rank (head-to-head Elo), Stats, Settings.
- `S` is the whole state: `{places, exps, trips, marks, cfg}`. See `docs/LEGACY-FORMAT.md`.
- `Store` (`src/state/store.ts`): persistence interface (`load`, `put`, `delete`, `flush`, `subscribe`).
  Views never touch storage. With `VITE_SUPABASE_*` set, login is required and `SupabaseStore` is used:
  per-user offline cache `detour.cache.<uid>`, persistent outbox `detour.outbox.<uid>`, refetch on
  load / focus / reconnect (no Realtime: the publication is shared with Daftar). Without the env vars,
  `LocalStore` keeps everything in `localStorage` key `detour.v1` ("Local mode").
- Shared Supabase project: every Wayfarer object is prefixed `detour_` (the old name, kept), no triggers on `auth.users`,
  the settings row is created lazily by the app. Doc ids are uuids (`newId()`); legacy ids live in `legacy_id`.
- Visits (Phase 3): `S.visits` / `detour_visits`. A place's `tier`, `firstVisit`, `lastVisit`, `nights`,
  `years`, `months` are a DERIVED summary of its visits (`applySummaries` in `derive()`), never saved;
  `wishlist` is saved and only counts while a place has no visits. Places are read through the
  `detour_place_summary` view. Lived time is stored as `monthsLived` and shown as years + months.
- `computeDerived()` (pure, `state/derive.ts`) builds `D = {cty, reg, cReg}`: best tier per country and per region from places +
  manual marks, plus count of visited regions per country. `changed()` re-derives, then runs the `onChange` listeners (map redraw + active tab).
- `Map_`: canvas map (d3 Natural Earth projection + d3-zoom). Panel on the right for marking.
- Tiers, in rank order: `layover`(1) `day`(2) `stay`(3) `live`(4); `want` is separate (wishlist).

## Map: things that must keep working
The map tab is a parchment "Chart of the World", ported from the author's Alamasim project
(`../Alamasim`). Assets come from `scripts/build-atlas.mjs`: `public/flags/*.png`,
`public/data/atlas.json` (flag code, capital, label point per ADM0_A3), `public/img/parchment.jpg`.
- Region key scheme: `iso_3166_2` when it is a real code (e.g. `SE-AB`, `US-ID`), else
  `ADM0_A3 + ':' + name`. Countries are keyed by ADM0_A3 (`SWE`, not `SE`). Saved marks and places
  reference these keys, so never change the scheme without a migration. Keep Natural Earth admin-1
  (not Alamasim's finer split regions).
- Projection: Mercator, 84°N to 72°S (a strip of Antarctica stays clickable), `chart.ts fitChart`.
  Zoom 1x to `maxZoom(pk)` (`chart.ts`; was 40): 800 on a desktop-width chart, deeper on narrower ones (phones up to 2000) so the on-screen detail is the same, applied in `resize()` and `zoomTo`. Chrome draws it cleanly (Liechtenstein's 11 communes fill the screen), but Safari/iPhone at depth is untested; if a browser misdraws fills deep in, lower `MAX_ZOOM` (the real fix would be building viewport-clipped paths per draw). Borders are quantized to ~0.5 km, so going far past 800 only shows the steps.
- Two canvases: `#map` is the static chart (`render.ts`), drawn once per view and only
  CSS-transformed during a gesture, redrawn ~140 ms after it settles. `#fx` (`fx.ts`) animates at
  ~30 fps while the map tab is visible: ships, serpents, roses, waving flags, hover, selection,
  pins, frame. Zoom/pointer events live on `#mapbox`, not on a canvas.
- `Path2D` per feature is built once per resize in projected coordinates; hit-testing uses
  `isPointInPath` with an identity transform and `t.invert()`ed coords, bbox-culled first.
- Colour modes (bottom plaque, saved with the view in `detour.view`): **Atlas** paints every
  country in 6 watercolour tints (neighbours never share one, `colorGraph`), visited countries get
  a gilt edge and their flag; **My travels** paints only visits by tier. Regions / Countries and the
  tier chips work in both. In My travels + Regions, a country with any visit only gets the faint
  partial wash: a country-level mark must NOT paint every region (a real complaint).
- Border detail matches Alamasim (same Natural Earth source and settings). Shapes are projected once
  at unit scale and only scaled per resize (`unit()` in `render.ts`); projection uses `precision(0)`.
  Don't re-project ~330k points per resize (took ~0.5 s). Don't go back to a separate 50m country
  file: its lines don't sit on the province lines.
- Country names sit at Natural Earth's label point (`atlas.json` `lab`), stretched along the country. Where that
  point is poor, `LABEL_AT` in `chart.ts` overrides it (Russia: NE's point is over the Baltic, so it is centred in Siberia).
- Region borders ink in at zoom > 2, province names at >= 3.2, capitals/cities at >= 2.6.

## Bugs already hit (do not reintroduce)
1. Natural Earth has features with null geometry and null names. Filtered/defaulted in `Map_.load`.
2. The artifact db returned frozen objects, so mutating marks threw silently and clicks "did
   nothing". Rule: treat remote data as immutable, copy before editing.
3. Remote snapshots arriving late overwrote newer local edits. Rule: last-write-wins by timestamp
   (`updated_at` in Supabase), optimistic local update, ignore older echoes.
4. External script/data URLs failed inside the artifact sandbox. Irrelevant now, but do not assume
   the old single-file constraints still apply: use npm deps and `public/data`.
5. `months` can be decimal (`"4.5"`) and numeric fields were stored as strings (`nights: ""`,
   `years: "0"`). Normalize on import; store numbers in the DB.
6. Delete actions use a "tap again to confirm" pattern because `confirm()` was blocked. A real
   modal is fine now.
7. Phase 2-3: the shared Supabase project did not grant the `detour_*` tables to `authenticated`.
   Every write was refused (42501), and the push code dropped refused rows and still showed
   "Saved", so data lived only in the browser cache until a successful fetch replaced it with the
   empty server copy. Rules: never drop a change the server refuses (keep it queued, show it),
   "Saved" only when the outbox is empty, and never let an empty server silently wipe a device's
   data (`rescue` in supabaseStore asks first). New tables need explicit grants (0004).

- A place says nothing about WHEN. Add place (Places tab or the map's "Add a place here") only takes where it is, ratings,
  notes, tags and a "want to go" switch; every stay, day trip or stretch lived is a visit added on the place page (a place
  can have many: lived 6 months, back for 3 days a year later). A new place has no visits and shows "No status" until one is
  added; saving opens its page. Don't put time fields back into `placeModal`.
- A Day trip visit is one day: the visit editor shows a single "Date" (no "To", no nights) and saves `end = start`, `nights = ''` (`wireVisitFields` / `readVisitFields` in `views/place.ts`). A day-trip stop created from a trip's route gets the trip's first day.
- Trips: `placeIds` is the ordered route (drag to reorder in the trip editor). Picking a tier for a
  stop creates a visit with that `tripId`; a visit saved with a `tripId` appends its place to the route.

## Guided tour
`ui/tour.ts` rings one button at a time and explains it in a box beside it; `ui/tourPlace.ts` (pure, tested) places the box.
It opens on every app start until "Don't show this again" is ticked when it closes, stored per device and account in
localStorage `detour.tour.<uid>` (`detour.tour.local` in Local mode). Replay: Settings > "Take the tour". It waits for the
first sync (8 s at most) and stands aside while `#modal` is open, so it never covers the "save this device's data?" question.
Steps are in `STEPS`; their targets are `data-tour` attributes or ids. If you move or rename one of those buttons, update
the step (a step whose target is missing just shows a centred box).

## Bucket list planner
`Place` has optional `bucketPriority` (1 next up, 2 soon, 3 someday, 0 = none), `targetYear` (0 = none), `learnLanguage`.
A place is "on the list" when `tier === 'want'` (wishlist and no visits): add a visit and it leaves the list on its own.
`state/bucket.ts` (pure, tested): `planBucket` groups by target year (soonest first, "no year yet" last, years that
have passed are marked), ordered by priority then name; `languageGroups` merges spelling and case. `views/bucket.ts`:
the planner at `#places/bucket` (chip "Bucket list ›" on Places) and `bucketControls(p)`, also shown on the place page
under the wishlist box. Saves on every change. The controls bind with `live()` on purpose: when a row moves, lit
reuses its dropdowns for the next place and would keep the value just chosen.

## Year in review
Stats has a "Year in review" button -> `#stats/<year>` (`views/review.ts`, calculations in pure `state/review.ts`, tested).
Same rules as Stats where they overlap (a visit belongs to a year if it starts or ends in it; a trip if it starts in it),
with two deliberate differences: nights are shared out across New Year by the days in each year (`nightsIn`), and "new"
countries/regions are those never visited, by a dated visit, in an earlier year. Distance is straight lines between the
stops of that year's trips ("about", only for places with coordinates). Share uses the share sheet, then the clipboard,
then a box with the text selected. `ui/bars.ts` holds the shared `hbars`/`sec`. Spend per currency is shown there too (see Costs).

## Costs
A `Trip` has optional `budget` (`{category: amount}`) and `expenses` (`[{id, date, cat, note, amount}]`), both JSON columns on
`detour_trips` (0008). Categories are fixed in `COST_CATS` (Transport, Lodging, Food, Activities, Other); anything else becomes Other.
`state/costs.ts` (pure, tested): `cleanBudget`/`cleanExpenses` (used by `rows.ts`, empty is stored as null), `tripCosts` (actual =
sum of expenses; with no expenses it falls back to the old single `cost` total, shown as "Not itemised"), `spendByCurrency`
(one currency per trip, never converted or mixed: Stats and Year in review show one tile per currency). `views/costs.ts`:
`costsEditor` (section of the trip editor, saved with the trip's Save) and `costSummary` (bars, budget tick, over-budget in `--seal`).

## National Parks
The 63 parks (the official "National Park" designation only, not other NPS sites) are static data in `src/data/parks.ts`
(`code` = NPS code, but Sequoia/Kings Canyon are `sequ`/`kica` because the NPS runs them as one site). A park is an ordinary
place with `Place.parkCode`; you have "been" when that place has a visit. Never change a code: they are saved on places.
`state/parks.ts` (pure, tested): `parkStatuses`, `parkProgress`, `findExistingForPark` (a place you already have, e.g.
"Yosemite National Park", gets linked instead of duplicated), `parkPlace`, `axesFor`. Parks are rated on `PARK_AXES`
(`constants.ts`, ids `np_*`, not editable in Settings) instead of your own axes: `axesFor(p, axes())` is used by the place
editor and place page, and `radar` takes the axis list. Rating a place that was linked later keeps its old ratings under the
old axis ids (hidden, but still in `overall`). `views/parks.ts`: the checklist at `#places/parks` (chip "National parks ›"),
"Add" creates a wishlist place pinned at the park (or puts back one you un-wishlisted: a park place that is neither been nor `listed` counts as not added), "Remove" deletes the place if it is bare (`isBarePlace`: no ratings, notes, tags, visits, experiences, trips) else only un-wishlists it, "See on the map" turns the map mode on. Visited parks show `medallion` (emblem in a round red-ringed badge with the first-visit year), the rest the drawn stamp (`ui/stamp.ts`). A place page's "← Places" goes back to National parks / Bucket list if that is where it was opened from (`backToPlaces` in `ui/tabs.ts`).
- **Map mode** (`M.view.parks`, saved in `detour.view`; the tools button `#zparks` toggles it and zooms to the lower 48; `#parkbar`
  has the count and jumps to Lower 48 / Alaska / Hawaii / Samoa / Virgin Is.). `map/territory.ts` (pure, tested): a Voronoi diagram
  of the 63 parks in projected coordinates, so each park owns the land nearest it and all 63 cover the country. Parks west of
  lon -128 are also placed one map-width left and right (ghosts), or the Aleutians (far right edge of the flat map) would go to
  Acadia. `map/parkLayer.ts` clips the cells to USA + ASM + VIR land (canvas clip, no polygon clipping) and washes visited ones green
  with pooled edges (`drawTerritories`, on the static chart under the ink; every border dotted); `drawEmblems` is on the moving
  layer (fx.ts) so emblems stay sharp while zooming. Hover tooltip and click go through `parkAt`; the click action is `parkHooks.pick`
  (set in views/parks.ts: the place page if you have it, else the checklist). In this mode the pins of park places are hidden. The normal country/region wash and the Atlas gilt edges/hatching are off in this mode (clean parchment, so the territories are the only colour on the land).
- **Emblems** (`map/emblems.ts`, pure, tested): all 63 are always drawn, visited or not (the territory fill is the only difference).
  Size = `baseSize(k)` squeezed to 0.92 x the distance to the nearest park; under 16 px it becomes a dot, never hidden.
  Files are `public/img/parks/<code>.png`; a park without a file shows a plain badge. Originals live in the gitignored
  `National Parks/Logo Emblems/`; `node scripts/build-park-emblems.mjs` (macOS: uses `sips`, no dependencies) matches files to
  parks by name, removes the plain background (flood fill from the edges, plus a second pass for a flat grey rectangle),
  trims and shrinks to 160 px. Options: `--only`, `--skip`, `--size`, `--dry`. It lists files it cannot match (Chiricahua is a
  national monument, not one of the 63).

## Pasting coordinates
Add/Edit place has a "Paste coordinates" field. `utils/coords.ts` (`parseCoords`, pure, tested) reads Google's formats: degrees-
minutes-seconds with the real prime marks (`33°31′20″N, 5°06′42″W`), plain quotes, degrees + decimal minutes, and decimals
(`33.5222, -5.1117`, with or without N/S/E/W). With letters the order is free, without them the first number is the latitude;
anything contradictory or out of range returns null. `locate(lon, lat)` in `map/geo.ts` gives the country and region key:
exact polygon first, then a ring of probes (~2/4/11 km) because the borders are simplified and coasts can miss, then the
nearest city (60 km for a country, 25 km for a region, same country only). It handles boxes that cross the antimeridian
(Russia, Fiji), also fixed in `regionFor`. `window.wayfarer` exposes `Geo` and `locate` for console testing.

## Photo albums (links, not photos)
Wayfarer stores no photos. A visit or a trip can carry one `photoUrl` (Google Photos, Apple Photos or any web link).
`utils/links.ts` is the only gate: `cleanLink` (trim, add https://, http(s) only, <= 2000 chars) when saving and in
`rows.ts`, `safeHref` when rendering (never put a stored URL in an href without it), `linkLabel` names the service.
Shown as a "Photo albums" section on the place page (visits + trips of that place, one entry per link) and an album
link on trip cards. Links open in a new tab (`noopener noreferrer`) and need a connection. Not on places themselves:
the place list is read through the `detour_place_summary` view, which names its columns, so a place-level link would
mean recreating that view.

## Offline
The app opens with no connection. `scripts/swPlugin.mjs` writes `dist/sw.js` after every build (version = hash of all built
files, so each deploy is a fresh cache; old caches are deleted on activate). It saves every built file (~10 MB, ~3 MB
download), handles only same-origin GETs inside the app folder (Supabase is never touched), loads pages network-first
(4 s) then from the saved copy, and everything else from the saved copy first. Registered in production builds only,
never in `npm run dev`. Settings > Storage shows the state and has "Reset offline copy" (clears the app files, never data).
- Fonts are self-hosted (`src/fonts.ts`, @fontsource, only the weights the CSS uses): Google Fonts would not work offline.
- Startup (`state/bootAuth.ts`): supabase-js reports "no session" when the access token has expired (~1 h) and it cannot
  refresh, and keeps retrying ~30 s, which used to mean a blank screen. With a saved login (`detour.auth`) we wait at most
  3 s (not at all when `navigator.onLine` is false), then start from the saved login and the cache; sync resumes by itself.
  If the login is really dead, the usual SIGNED_OUT reload shows sign-in; the per-user outbox keeps queued edits.
- iPhone: a home-screen app has its own storage, so you sign in once inside the installed app. Installed apps are
  exempt from Safari's 7-day storage clearing; what lives only on the device is the queued unsynced edits and the login.
- To test offline: build in Local mode (`VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npm run build`), `wayfarer-preview`
  (port 5190), load once, stop the server, reload. The real-Supabase offline start was tested with an unreachable
  Supabase URL and a fake saved login; an expired login against real Supabase and iPhone are untested.

## UI: the Atlas look everywhere
The whole app is the parchment Atlas, not just the map tab. Navigation is a side rail of brass medals on
the left (`#rail`, `.rbtn` + `.medal`), there is no top header. The generic tokens (`--bg --panel --ink
--muted --line --accent`, tier colours) are remapped to the Atlas palette on `:root`, so shared classes
(`.btn .card .kpi .sec .chip .seg .pill`, fields, `#modal`) are already themed. Fonts: IM Fell English SC
(`--display`, headings/labels), IM Fell English (`--italic`), EB Garamond (`--body`, text and fields; fields
stay >= 16px so iPhones don't zoom). Light only: dark mode was dropped on purpose.
- `parchment.jpg` has a decorative border baked in: always use it at `230% auto` (as `.slip` does), never `cover`.
- Don't put the parchment photo on each list card (heavy); cards use the flat `--slip` gradient.
- SVG fragments inside lit templates need the `svg` tag (`ui/icons.ts`), or they become unknown HTML elements.
- Phone rules live in a `@media (max-width:720px)` block placed BEFORE some base rules in `style.css`
  (place header, `.vs`). Same specificity, later wins, so those overrides are written `main .phead`, `main .vs`.
  Check at 375px after touching them.
- Logos come from the Wayfarer logo sheet (cut out with transparent backgrounds): `public/img/emblem.png` (rail),
  `logomark.png` (map cartouche), `emblem-detail.png` (sign-in), `icon-*.png` (favicon, home screen, install; on a
  parchment square). The sheet was only ~300 px per piece, so the large icons are upscaled and a bit soft: swap in
  a higher-resolution original when there is one (keep the file names).
- Contrast was checked (WCAG): body/muted/ink-2 text, buttons, pills all >= 4.5:1. Pressed brass is `#6b4f1f -> #86642a`
  (the map's own pressed buttons use a lighter brass and were left alone).

## Conventions
- Render with lit-html `html\`\`` templates: interpolated values are escaped automatically. Never build HTML
  strings or assign `innerHTML`. Bind form values with `.value=${live(x)}` (property, not attribute).
- Dates are `YYYY-MM-DD` strings; render with `fmtDate` (noon local to dodge timezone shifts).
- Countries count denominator is 204 (Natural Earth sovereign + country types, includes some
  disputed). If Yasin wants UN-193, add an explicit list instead of changing the data.
- New Supabase tables need explicit `grant ... to authenticated` (see 0004) besides RLS policies.
- Hosting: GitHub Pages at `https://jbandre0.github.io/wayfarer/`. The base path is `/wayfarer/` (`vite.config.ts`, overridable with `VITE_BASE`) and must match the repo name: if the repo is renamed again, change it there. Pushing edits to `.github/workflows/` needs a GitHub token with the `workflow` scope, which this setup lacks. Supabase variables are repository
  Variables (not Secrets) read by `deploy.yml`.
- Sign-in is email + password (`signInWithPassword`; magic links were dropped 2026-12-04). The app has no sign-up
  and no "forgot password" email: users are added in the Supabase dashboard and reset by SQL (`docs/PLAN.md`
  "People and passwords"). Signed-in users change their own password and sign out from Settings > Account (or the rail's status button). Never turn off
  project-wide signups or change Site URL: the project is Daftar's too (same accounts, so same password).
- Never commit `.env`. Supabase anon key is fine in the client; the service role key never is.
