import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mapBackup, type Existing, type ImportRows } from '../src/state/importer';
import { date, int, num, rowToExp, rowToPlace, rowToTrip, rowToVisit, str, type PlaceRow, type PlaceSummaryRow } from '../src/state/rows';
import type { Backup } from '../src/types';

const backup = JSON.parse(readFileSync(new URL('./fixtures/sample-backup.json', import.meta.url), 'utf8')) as Backup;
const USER = '00000000-0000-4000-8000-000000000001';

/** Deterministic uuids so tests can compare runs. */
function ids() {
  let n = 0;
  return () => `10000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}
const empty = (): Existing => ({ places: new Map(), visits: new Map(), trips: new Map(), exps: new Map() });
/** A place row as the summary view returns it (no visits). */
const asSummary = (r: PlaceRow): PlaceSummaryRow => ({ ...r, best_tier: null, first_visit: null, last_visit: null, total_nights: null, total_months: null, visit_count: 0 });
/** What the database holds after upserting `rows`: id -> legacy_id. */
const existingAfter = (rows: ImportRows): Existing => ({
  places: new Map(rows.places.map((r) => [r.id, r.legacy_id])),
  visits: new Map(rows.visits.map((r) => [r.id, r.legacy_id])),
  trips: new Map(rows.trips.map((r) => [r.id, r.legacy_id])),
  exps: new Map(rows.exps.map((r) => [r.id, r.legacy_id])),
});

/** A richer backup on top of the fixture: experiences, trips and messy legacy values. */
const rich: Backup = {
  ...backup,
  places: [
    ...backup.places,
    {
      id: 'p-want', type: 'place', name: 'Somewhere', country: 'JPN', regionKey: '', regionName: '', lat: null, lon: null,
      tier: 'want', firstVisit: '', lastVisit: 'not a date', nights: '', years: '', months: '', ratings: { food: 0 }, notes: '', tags: [], elo: 1500, matches: 0,
    },
  ],
  exps: [
    { id: 'x1', type: 'exp', title: 'Fika', cat: 'Food', placeId: 'p1', date: '2024-03-01', time: '15:30', rating: 8, score: '', notes: '', tags: ['coffee'] },
    { id: 'x2', type: 'exp', title: 'Orphan', cat: '', placeId: 'gone', date: '', time: '', rating: 0, score: '12 km', notes: 'x', tags: [] },
  ],
  trips: [
    { id: 't1', type: 'trip', name: 'Spring', start: '2024-03-01', end: '2024-03-09', placeIds: ['p1', 'gone', 'p-want'], transport: 'Train', cost: '1250.50', currency: 'SEK', languages: ['Swedish'], words: 'tack', notes: 'Journal' },
  ],
};

describe('normalizers', () => {
  it('turns legacy strings into numbers and empties into null', () => {
    expect(num('4.5')).toBe(4.5);
    expect(num('')).toBeNull();
    expect(num('  ')).toBeNull();
    expect(num('abc')).toBeNull();
    expect(num(3)).toBe(3);
    expect(int('2.6')).toBe(3);
    expect(str('')).toBeNull();
    expect(date('2024-02-30x')).toBeNull();
    expect(date('2024-02-08')).toBe('2024-02-08');
  });
});

describe('importer mapping', () => {
  it('maps the fixture into rows', () => {
    const rows = mapBackup(backup, empty(), { userId: USER, replace: true, newId: ids(), now: 0 });
    expect(rows.places).toHaveLength(backup.places.length);
    const p1 = rows.places.find((r) => r.legacy_id === 'p1')!;
    expect(p1).toMatchObject({
      user_id: USER,
      name: 'Sampletown',
      country_code: 'SWE',
      region_key: 'SE-AB',
      wishlist: false,
      notes: 'Line one\nLine two',
    });
    expect(p1).not.toHaveProperty('tier'); // visit data lives in detour_visits now
    expect(p1.id).toMatch(/^[0-9a-f-]{36}$/);
    // v1 place fields become one visit, id scheme 'place:<row id>' like the SQL migration.
    const v1 = rows.visits.find((v) => v.place_id === p1.id)!;
    expect(v1).toMatchObject({
      legacy_id: 'place:' + p1.id,
      tier: 'live',
      start_date: '2024-02-08',
      end_date: '2025-08-25',
      nights: null, // lived: no nights
      months_lived: 4.5, // years "0" * 12 + months "4.5"
    });
    expect(rows.countryMarks.find((m) => m.country_code === 'SWE')?.status).toBe('live');
    expect(rows.settings).not.toBeNull(); // replace brings the file's rating traits
    expect(mapBackup(backup, empty(), { userId: USER, replace: false, newId: ids() }).settings).toBeNull();
  });

  it('maps wishlist places, experiences and trips, resolving references', () => {
    const rows = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    const want = rows.places.find((r) => r.legacy_id === 'p-want')!;
    expect(want).toMatchObject({ wishlist: true, ratings: { food: 0 } });
    expect(rows.visits.some((v) => v.place_id === want.id)).toBe(false); // wishlist: no visit

    const p1 = rows.places.find((r) => r.legacy_id === 'p1')!;
    const x1 = rows.exps.find((r) => r.legacy_id === 'x1')!;
    const x2 = rows.exps.find((r) => r.legacy_id === 'x2')!;
    expect(x1).toMatchObject({ place_id: p1.id, occurred_on: '2024-03-01', occurred_at: '15:30', rating: 8, category: 'Food', details: null });
    expect(x2).toMatchObject({ place_id: null, occurred_on: null, category: 'Other', details: '12 km' });

    const t1 = rows.trips[0];
    expect(t1.place_ids).toEqual([p1.id, want.id]); // order kept, unknown id dropped
    expect(t1).toMatchObject({ cost: 1250.5, journal: 'Journal', languages: ['Swedish'] });
  });

  it('is idempotent: importing the same file twice reuses every row', () => {
    const first = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    expect(first.created).toMatchObject({ places: 4, trips: 1, exps: 2 });
    expect(first.created.visits).toBe(first.visits.length);

    const second = mapBackup(rich, existingAfter(first), { userId: USER, replace: false, newId: ids(), now: 0 });
    expect(second.created).toEqual({ places: 0, visits: 0, trips: 0, exps: 0 });
    expect(second.visits.map((r) => r.id).sort()).toEqual(first.visits.map((r) => r.id).sort());
    expect(second.places.map((r) => r.id).sort()).toEqual(first.places.map((r) => r.id).sort());
    expect(second.exps.map((r) => r.id).sort()).toEqual(first.exps.map((r) => r.id).sort());
    expect(second.trips[0].place_ids).toEqual(first.trips[0].place_ids);
  });

  it('re-importing an export from the new app matches by row id and keeps legacy_id', () => {
    const first = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    // What Settings > Download backup produces after the first import: docs with uuid ids.
    const exported: Backup = {
      version: 2,
      places: first.places.map(asSummary).map(rowToPlace),
      visits: first.visits.map(rowToVisit),
      exps: first.exps.map(rowToExp),
      trips: first.trips.map(rowToTrip),
    };
    const again = mapBackup(exported, existingAfter(first), { userId: USER, replace: false, newId: ids(), now: 0 });
    expect(again.created).toEqual({ places: 0, visits: 0, trips: 0, exps: 0 });
    expect(again.visits.map((r) => r.id).sort()).toEqual(first.visits.map((r) => r.id).sort());
    const byId = new Map(first.places.map((r) => [r.id, r.legacy_id]));
    for (const r of again.places) expect(r.legacy_id).toBe(byId.get(r.id)); // original legacy id not lost
    expect(again.exps.find((r) => r.legacy_id === 'x1')?.place_id).toBe(first.exps.find((r) => r.legacy_id === 'x1')?.place_id);
  });

  it('round-trips rows back into the doc shape the views use', () => {
    const rows = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    const p = rowToPlace({ ...asSummary(rows.places.find((r) => r.legacy_id === 'p1')!), best_tier: 'live', total_months: 4.5, updated_at: '2026-01-01T00:00:00Z' });
    expect(p).toMatchObject({ type: 'place', tier: 'live', regionKey: 'SE-AB', nights: '', years: 0, months: 4.5, wishlist: false });
    expect(p._t).toBe(Date.parse('2026-01-01T00:00:00Z'));
    expect(rowToPlace(asSummary(rows.places.find((r) => r.legacy_id === 'p-want')!)).tier).toBe('want');
    expect(rowToExp({ ...rows.exps[0], occurred_at: '15:30:00' }).time).toBe('15:30');
  });

  it('imports v2 visits, resolving place and trip, and normalizing ids from older exports', () => {
    const v2: Backup = {
      ...rich,
      version: 2,
      visits: [
        { id: 'place:p1', type: 'visit', placeId: 'p1', tripId: '', tier: 'live', start: '2024-02-08', end: '', nights: '', monthsLived: '4.5', notes: '' },
        { id: 'v2', type: 'visit', placeId: 'p1', tripId: 't1', tier: 'day', start: '2024-03-02', end: '', nights: '0', monthsLived: '', notes: 'x' },
        { id: 'v3', type: 'visit', placeId: 'gone', tripId: '', tier: 'stay', start: '', end: '', nights: '', monthsLived: '', notes: '' },
      ],
    };
    const rows = mapBackup(v2, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    const p1 = rows.places.find((r) => r.legacy_id === 'p1')!;
    const t1 = rows.trips[0];
    expect(rows.visits).toHaveLength(2); // the visit for an unknown place is skipped
    expect(rows.visits.find((v) => v.legacy_id === 'place:' + p1.id)).toMatchObject({ months_lived: 4.5, nights: null });
    expect(rows.visits.find((v) => v.legacy_id === 'v2')).toMatchObject({ place_id: p1.id, trip_id: t1.id, nights: 0, months_lived: null });
    // The same place imported from a v1 file maps to the same 'place:<id>' visit: no duplicate.
    const v1again = mapBackup(rich, existingAfter(rows), { userId: USER, replace: false, newId: ids(), now: 0 });
    const key = 'place:' + p1.id;
    expect(v1again.visits.find((v) => v.legacy_id === key)!.id).toBe(rows.visits.find((v) => v.legacy_id === key)!.id);
  });
});
