import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mapBackup, type Existing, type ImportRows } from '../src/state/importer';
import { date, int, num, rowToExp, rowToPlace, rowToTrip, str } from '../src/state/rows';
import type { Backup } from '../src/types';

const backup = JSON.parse(readFileSync(new URL('./fixtures/sample-backup.json', import.meta.url), 'utf8')) as Backup;
const USER = '00000000-0000-4000-8000-000000000001';

/** Deterministic uuids so tests can compare runs. */
function ids() {
  let n = 0;
  return () => `10000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}
const empty = (): Existing => ({ places: new Map(), trips: new Map(), exps: new Map() });
/** What the database holds after upserting `rows`: id -> legacy_id. */
const existingAfter = (rows: ImportRows): Existing => ({
  places: new Map(rows.places.map((r) => [r.id, r.legacy_id])),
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
      tier: 'live',
      wishlist: false,
      first_visit: '2024-02-08',
      nights: null, // "" -> null
      years: 0, // "0" -> 0
      months: 4.5, // "4.5" -> 4.5
      notes: 'Line one\nLine two',
    });
    expect(p1.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rows.countryMarks.find((m) => m.country_code === 'SWE')?.status).toBe('live');
    expect(rows.settings).not.toBeNull(); // replace brings the file's rating traits
    expect(mapBackup(backup, empty(), { userId: USER, replace: false, newId: ids() }).settings).toBeNull();
  });

  it('maps wishlist places, experiences and trips, resolving references', () => {
    const rows = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    const want = rows.places.find((r) => r.legacy_id === 'p-want')!;
    expect(want).toMatchObject({ wishlist: true, tier: null, last_visit: null, years: null, ratings: { food: 0 } });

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
    expect(first.created).toEqual({ places: 4, trips: 1, exps: 2 });

    const second = mapBackup(rich, existingAfter(first), { userId: USER, replace: false, newId: ids(), now: 0 });
    expect(second.created).toEqual({ places: 0, trips: 0, exps: 0 });
    expect(second.places.map((r) => r.id).sort()).toEqual(first.places.map((r) => r.id).sort());
    expect(second.exps.map((r) => r.id).sort()).toEqual(first.exps.map((r) => r.id).sort());
    expect(second.trips[0].place_ids).toEqual(first.trips[0].place_ids);
  });

  it('re-importing an export from the new app matches by row id and keeps legacy_id', () => {
    const first = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    // What Settings > Download backup produces after the first import: docs with uuid ids.
    const exported: Backup = {
      places: first.places.map(rowToPlace),
      exps: first.exps.map(rowToExp),
      trips: first.trips.map(rowToTrip),
    };
    const again = mapBackup(exported, existingAfter(first), { userId: USER, replace: false, newId: ids(), now: 0 });
    expect(again.created).toEqual({ places: 0, trips: 0, exps: 0 });
    const byId = new Map(first.places.map((r) => [r.id, r.legacy_id]));
    for (const r of again.places) expect(r.legacy_id).toBe(byId.get(r.id)); // original legacy id not lost
    expect(again.exps.find((r) => r.legacy_id === 'x1')?.place_id).toBe(first.exps.find((r) => r.legacy_id === 'x1')?.place_id);
  });

  it('round-trips rows back into the doc shape the views use', () => {
    const rows = mapBackup(rich, empty(), { userId: USER, replace: false, newId: ids(), now: 0 });
    const p = rowToPlace({ ...rows.places.find((r) => r.legacy_id === 'p1')!, updated_at: '2026-01-01T00:00:00Z' });
    expect(p).toMatchObject({ type: 'place', tier: 'live', regionKey: 'SE-AB', nights: '', years: 0, months: 4.5 });
    expect(p._t).toBe(Date.parse('2026-01-01T00:00:00Z'));
    expect(rowToPlace(rows.places.find((r) => r.legacy_id === 'p-want')!).tier).toBe('want');
    expect(rowToExp({ ...rows.exps[0], occurred_at: '15:30:00' }).time).toBe('15:30');
  });
});
