# Backup / legacy data format (v1, v2)

Produced by Settings > Download backup, both in the artifact and in this repo. Any new version of
Wayfarer must be able to import this file. `data-import/yasin-detour-backup-2026-11-28.json` is a real one.

```jsonc
{
  "app": "detour",
  "version": 1,
  "exported": "ISO timestamp",
  "places": [Place],
  "exps": [Experience],
  "trips": [Trip],
  "marks": { "id": "marks", "type": "marks",
             "countries": { "SWE": "live", "CAN": "stay" },      // ADM0_A3 -> tier
             "regions":   { "SE-AB": "live", "US-AK": "want" } }, // region key -> tier
  "cfg": { "id": "cfg", "type": "cfg", "currency": "USD",
           "axes": [ { "id": "food", "name": "Food" } ] }         // rating traits
}
```

Tier values: `want | layover | day | stay | live`.

**v2** (Phase 3, `version: 2`) is v1 plus a `visits` array. Place `tier`, `firstVisit`, `lastVisit`,
`nights`, `years`, `months` are still written, as a summary of the place's visits, so v1 readers
keep working; places also get `wishlist: boolean`. Importers use `visits` when present, otherwise
they make one visit per place from the v1 fields (id `place:<place id>`).

## Visit (v2)
`{id, type:"visit", placeId, tripId ("" = none), tier (layover|day|stay|live), start, end, nights, monthsLived, notes}`
`monthsLived` = total months lived (decimals allowed), used when tier is `live`; `nights` otherwise.
Optional `photoUrl` (string): a link to a photo album (Google Photos, Apple Photos, ...). Only the link is stored.
It is also an optional field on trips. Backups made before it existed simply lack it (read as ""). Stored in
`detour_visits.photo_url` / `detour_trips.photo_url` (`0007_photo_links.sql`).

## Place
| field | type | notes |
|---|---|---|
| id | string | client-generated |
| type | `"place"` | |
| name | string | |
| country | string | ADM0_A3 |
| regionKey / regionName | string | `""` = whole country |
| lat / lon | number or null | map pin |
| tier | tier | |
| firstVisit / lastVisit | `YYYY-MM-DD` or `""` | |
| nights | string number or `""` | used when tier != live |
| years / months | string number | used when tier == live; months may be decimal |
| ratings | `{axisId: 1..10}` | 0 / missing = unrated |
| notes | string | may contain newlines |
| tags | string[] | |
| elo / matches | number | head-to-head ranking, start 1500, K=32 |
| _t | number, optional | client write timestamp, ignore on import |

## Experience
`{id, type:"exp", title, cat, placeId, date, time, rating 0..10, score, notes, tags[]}`
`cat` is one of: Food, Hike, Museum, Sacred site, Disc golf, Event, People, Transit, Stay, Other.

## Trip
`{id, type:"trip", name, start, end, placeIds[], transport, cost, currency, languages[], words, notes}`
`notes` is the trip journal.

## Mapping to the Supabase schema (`src/state/importer.ts`)
- Place -> `detour_places` row (`legacy_id` = old id), `wishlist` = tier was `want`.
- Visits -> `detour_visits` (v2 `visits`, or one per v1 place with `legacy_id = 'place:<place row id>'`,
  the same scheme `0002_visits.sql` used, so nothing duplicates). `months_lived = years*12 + months`.
- Experience -> `detour_experiences` (`placeId` resolved to the new place id; `score` -> `details`).
- Trip -> `detour_trips` (`placeIds` resolved, order kept in `place_ids uuid[]`; `notes` -> `journal`).
- marks.countries -> `detour_country_marks`; marks.regions -> `detour_region_marks`.
- cfg -> `detour_settings` (rating_axes, currency), only on "Replace everything".
- Empty strings become NULL; numeric strings become numbers; invalid dates become NULL.
- Idempotent: an id that is already a row id, or matches a row's `legacy_id`, reuses that row.

Trip order stays in `detour_trips.place_ids` (decided in Phase 3: no join table).
