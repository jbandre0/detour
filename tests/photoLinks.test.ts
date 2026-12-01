import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exportData, parseBackup } from '../src/state/backup';
import { mapBackup, type Existing } from '../src/state/importer';
import { rowToTrip, rowToVisit, tripToRow, visitToRow, type TripRow, type VisitRow } from '../src/state/rows';
import type { AppState, Backup, Trip, Visit } from '../src/types';

const USER = '00000000-0000-4000-8000-000000000001';
const ID = '20000000-0000-4000-8000-000000000001';
const PLACE = '20000000-0000-4000-8000-000000000002';
const GOOGLE = 'https://photos.app.goo.gl/AbCdEf123';
const APPLE = 'https://share.icloud.com/photos/0abc_def';

const visit = (over: Partial<Visit> = {}): Visit => ({
  id: ID, type: 'visit', placeId: PLACE, tripId: '', tier: 'stay', start: '2026-07-01', end: '2026-07-10', nights: 9, monthsLived: '', notes: '', ...over,
});
const trip = (over: Partial<Trip> = {}): Trip => ({
  id: ID, type: 'trip', name: 'Scandi loop', start: '2026-07-01', end: '2026-07-10', placeIds: [], transport: '', cost: '', currency: 'USD', languages: [], words: '', notes: '', ...over,
});

describe('photo album link on visits and trips', () => {
  it('is stored cleaned: https:// added, junk and unsafe links become null', () => {
    expect(visitToRow(visit({ photoUrl: GOOGLE }), USER).photo_url).toBe(GOOGLE);
    expect(visitToRow(visit({ photoUrl: ' photos.app.goo.gl/AbCdEf123 ' }), USER).photo_url).toBe(GOOGLE);
    expect(visitToRow(visit({ photoUrl: 'javascript:alert(1)' }), USER).photo_url).toBeNull();
    expect(visitToRow(visit({ photoUrl: 'my photos' }), USER).photo_url).toBeNull();
    expect(visitToRow(visit({ photoUrl: '' }), USER).photo_url).toBeNull();
    expect(visitToRow(visit(), USER).photo_url).toBeNull(); // older docs have no field
    expect(tripToRow(trip({ photoUrl: APPLE }), USER).photo_url).toBe(APPLE);
    expect(tripToRow(trip({ photoUrl: 'data:text/html,x' }), USER).photo_url).toBeNull();
    expect(tripToRow(trip(), USER).photo_url).toBeNull();
  });

  it('reads back from rows, empty when there is none', () => {
    const vr: VisitRow = { ...visitToRow(visit({ photoUrl: GOOGLE }), USER) };
    expect(rowToVisit(vr).photoUrl).toBe(GOOGLE);
    expect(rowToVisit({ ...vr, photo_url: null }).photoUrl).toBe('');
    const tr: TripRow = { ...tripToRow(trip({ photoUrl: APPLE }), USER) };
    expect(rowToTrip(tr).photoUrl).toBe(APPLE);
    expect(rowToTrip({ ...tr, photo_url: null }).photoUrl).toBe('');
  });

  it('survives a backup export and parse', () => {
    const s = { places: [], visits: [visit({ photoUrl: GOOGLE })], exps: [], trips: [trip({ photoUrl: APPLE })], marks: { id: 'marks', type: 'marks', countries: {}, regions: {} }, cfg: { id: 'cfg', type: 'cfg', axes: [], currency: 'USD' } } as unknown as AppState;
    const parsed = parseBackup(exportData(s));
    if ('error' in parsed) throw new Error(parsed.error);
    expect(parsed.backup.visits![0].photoUrl).toBe(GOOGLE);
    expect(parsed.backup.trips![0].photoUrl).toBe(APPLE);
  });

  it('is imported into rows, and old backups without it still import', () => {
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/sample-backup.json', import.meta.url), 'utf8')) as Backup;
    const empty: Existing = { places: new Map(), visits: new Map(), trips: new Map(), exps: new Map() };
    let n = 0;
    const newId = () => `30000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    const withLinks: Backup = {
      ...fixture,
      version: 2,
      // The fixture is the older format (no visits array): add an explicit visit to its first place.
      visits: [visit({ id: 'v-links', placeId: fixture.places[0].id, photoUrl: GOOGLE })],
      trips: [...(fixture.trips || []), trip({ id: 't-links', photoUrl: APPLE })],
    };
    const rows = mapBackup(withLinks, empty, { userId: USER, replace: false, newId, now: 0 });
    expect(rows.visits.filter((r) => r.photo_url === GOOGLE)).toHaveLength(1);
    expect(rows.trips.filter((r) => r.photo_url === APPLE)).toHaveLength(1);
    const plain = mapBackup(fixture, empty, { userId: USER, replace: false, newId, now: 0 });
    expect(plain.visits.length).toBeGreaterThan(0);
    expect(plain.visits.every((r) => r.photo_url === null)).toBe(true);
    expect(plain.trips.every((r) => r.photo_url === null)).toBe(true);
  });
});
