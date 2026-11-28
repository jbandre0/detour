# Backup / legacy data format (v1)

Produced by Settings > Download backup, both in the artifact and in this repo. Any new version of
Detour must be able to import this file. `data-import/yasin-detour-backup-2026-11-28.json` is a real one.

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

## Mapping to the Supabase schema (Phase 2)
- Place -> `places` row (`legacy_id` = old id) + one `visits` row
  (tier, start_date = firstVisit, end_date = lastVisit, nights, months_lived = years*12 + months).
  If tier is `want`: `places.wishlist = true` and no visit row.
- Experience -> `experiences` (resolve `placeId` through `legacy_id`).
- Trip -> `trips` + `trip_places` (keep `placeIds` order as `position`).
- marks.countries -> `country_marks`; marks.regions -> `region_marks`.
- cfg -> `settings` (rating_axes, currency).
- Empty strings become NULL; numeric strings become numbers.
