import { describe, expect, it } from 'vitest';
import { PARK_AXES } from '../src/constants';
import { PARKS } from '../src/data/parks';
import { axesFor, findExistingForPark, isBarePlace, parkPlace, parkProgress, parkStatuses } from '../src/state/parks';
import { placeToRow, rowToPlace, type PlaceSummaryRow } from '../src/state/rows';
import { stampLines } from '../src/ui/stamp';
import type { Axis, Place } from '../src/types';

const USER = '00000000-0000-4000-8000-000000000001';
const place = (id: string, name: string, over: Partial<Place> = {}): Place => ({
  id, type: 'place', name, country: 'USA', regionKey: '', regionName: '', lon: null, lat: null, wishlist: false, tier: '', firstVisit: '', lastVisit: '',
  nights: '', ratings: {}, notes: '', tags: [], elo: 1500, matches: 0, ...over,
});
const yose = PARKS.find((p) => p.code === 'yose')!;

describe('park list', () => {
  it('has the 63 national parks with unique 4-letter codes and sane data', () => {
    expect(PARKS).toHaveLength(63);
    expect(new Set(PARKS.map((p) => p.code)).size).toBe(63);
    expect(new Set(PARKS.map((p) => p.name)).size).toBe(63);
    for (const p of PARKS) {
      expect(p.code).toMatch(/^[a-z]{4}$/); // same rule as the database check
      expect(p.states.length).toBeGreaterThan(0);
      expect(Math.abs(p.lat)).toBeLessThanOrEqual(72);
      expect(p.lon).toBeGreaterThanOrEqual(-180);
      expect(p.lon).toBeLessThanOrEqual(-60);
      expect(p.est).toBeGreaterThanOrEqual(1872);
      expect(p.est).toBeLessThanOrEqual(2020);
    }
  });
  it('keeps Sequoia and Kings Canyon as two parks', () => {
    expect(PARKS.map((p) => p.code)).toEqual(expect.arrayContaining(['sequ', 'kica']));
  });
});

describe('parkStatuses', () => {
  it('lists all 63 and marks only visited parks as been', () => {
    const ps = [place('a', 'Yosemite National Park', { parkCode: 'yose', tier: 'stay', firstVisit: '2021-07-04' }), place('b', 'Zion National Park', { parkCode: 'zion', tier: 'want', wishlist: true })];
    const all = parkStatuses(ps);
    expect(all).toHaveLength(63);
    const y = all.find((s) => s.park.code === 'yose')!;
    expect(y).toMatchObject({ been: true, firstYear: '2021' });
    const z = all.find((s) => s.park.code === 'zion')!;
    expect(z.place?.id).toBe('b');
    expect(z.been).toBe(false);
    expect(parkProgress(ps)).toEqual({ been: 1, total: 63 });
  });
  it('lets the visited place win if two claim a park', () => {
    const ps = [place('w', 'Yose', { parkCode: 'yose', tier: 'want' }), place('v', 'Yosemite', { parkCode: 'yose', tier: 'day' })];
    expect(parkStatuses(ps).find((s) => s.park.code === 'yose')!.place!.id).toBe('v');
  });
});

describe('findExistingForPark', () => {
  it('finds an unlinked place by name, ignoring "National Park", case and accents', () => {
    expect(findExistingForPark([place('a', 'Yosemite National Park')], yose)?.id).toBe('a');
    expect(findExistingForPark([place('a', 'yosemite')], yose)?.id).toBe('a');
    expect(findExistingForPark([place('a', 'Yosemite Valley')], yose)).toBeNull();
    expect(findExistingForPark([place('a', 'Yosemite', { parkCode: 'yose' })], yose)).toBeNull(); // already linked
    const hv = PARKS.find((p) => p.code === 'havo')!;
    expect(findExistingForPark([place('h', 'Hawaii Volcanoes NP')], hv)?.id).toBe('h');
  });
});

describe('ratings axes', () => {
  const mine: Axis[] = [{ id: 'food', name: 'Food' }];
  it('uses the park axes for a park and your own for anything else', () => {
    expect(axesFor({ parkCode: 'yose' }, mine)).toBe(PARK_AXES);
    expect(axesFor({ parkCode: '' }, mine)).toBe(mine);
    expect(axesFor({}, mine)).toBe(mine);
    expect(axesFor(null, mine)).toBe(mine);
  });
  it('park axis ids cannot clash with the default axes', () => {
    expect(new Set(PARK_AXES.map((a) => a.id)).size).toBe(PARK_AXES.length);
    expect(PARK_AXES.every((a) => a.id.startsWith('np_'))).toBe(true);
  });
});

describe('a new park place', () => {
  it('is a wishlist place pinned at the park, and the code survives the database round trip', () => {
    const p = parkPlace(yose, '11111111-1111-4111-8111-111111111111', { country: 'USA', regionKey: 'US-CA', regionName: 'California' });
    expect(p).toMatchObject({ name: 'Yosemite National Park', wishlist: true, tier: 'want', parkCode: 'yose', lat: yose.lat, lon: yose.lon });
    const row = placeToRow(p, USER);
    expect(row.park_code).toBe('yose');
    const back = rowToPlace({ ...row, best_tier: null, first_visit: null, last_visit: null, total_nights: null, total_months: null, visit_count: 0 } as PlaceSummaryRow);
    expect(back.parkCode).toBe('yose');
  });
  it('stores no code for ordinary places or junk codes', () => {
    expect(placeToRow(place('a', 'A'), USER).park_code).toBeNull();
    expect(placeToRow(place('a', 'A', { parkCode: 'YOSEMITE!' }), USER).park_code).toBeNull();
    expect(placeToRow(place('a', 'A', { parkCode: '' }), USER).park_code).toBeNull();
  });
});

describe('stamp lines', () => {
  it('wraps long names into short lines', () => {
    expect(stampLines('Black Canyon of the Gunnison')).toEqual(['Black Canyon', 'of the', 'Gunnison']);
    expect(stampLines('Zion')).toEqual(['Zion']);
  });
});

describe('listed vs added', () => {
  it('a park place you un-wishlisted is neither listed nor been', () => {
    const wish = place('a', 'Yosemite National Park', { parkCode: 'yose', tier: 'want', wishlist: true });
    const off = place('a', 'Yosemite National Park', { parkCode: 'yose', tier: '', wishlist: false });
    const seen = place('a', 'Yosemite National Park', { parkCode: 'yose', tier: 'day' });
    const f = (p: Place) => parkStatuses([p]).find((s) => s.park.code === 'yose')!;
    expect(f(wish)).toMatchObject({ listed: true, been: false });
    expect(f(off)).toMatchObject({ listed: false, been: false });
    expect(f(seen)).toMatchObject({ listed: false, been: true });
    expect(parkStatuses([]).every((s) => !s.listed && !s.place)).toBe(true);
  });
});

describe('isBarePlace', () => {
  const none = { visits: 0, exps: 0, trips: 0 };
  it('is true only when nothing of yours is on the place', () => {
    expect(isBarePlace(place('a', 'A'), none)).toBe(true);
    expect(isBarePlace(place('a', 'A', { ratings: { np_hiking: 0 } }), none)).toBe(true); // a zero is not a rating
    expect(isBarePlace(place('a', 'A', { ratings: { np_hiking: 7 } }), none)).toBe(false);
    expect(isBarePlace(place('a', 'A', { notes: '  ' }), none)).toBe(true);
    expect(isBarePlace(place('a', 'A', { notes: 'great' }), none)).toBe(false);
    expect(isBarePlace(place('a', 'A', { tags: ['x'] }), none)).toBe(false);
    expect(isBarePlace(place('a', 'A'), { ...none, visits: 1 })).toBe(false);
    expect(isBarePlace(place('a', 'A'), { ...none, exps: 1 })).toBe(false);
    expect(isBarePlace(place('a', 'A'), { ...none, trips: 1 })).toBe(false);
  });
});
