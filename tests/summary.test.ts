import { describe, expect, it } from 'vitest';
import { applySummaries, joinMonths, legacyVisit, livedText, splitMonths, summarize } from '../src/state/summary';
import { fixS, S } from '../src/state/state';
import type { Place, Visit } from '../src/types';

const V = (o: Partial<Visit>): Visit => ({ id: 'v', type: 'visit', placeId: 'p', tripId: '', tier: 'stay', start: '', end: '', nights: '', monthsLived: '', notes: '', ...o });
const P = (o: Partial<Place> = {}): Place => ({
  id: 'p', type: 'place', name: 'X', country: 'SWE', regionKey: '', regionName: '', lon: null, lat: null, tier: '', firstVisit: '', lastVisit: '', nights: '',
  ratings: {}, notes: '', tags: [], elo: 1500, matches: 0, ...o,
});

describe('place summary (same rules as detour_place_summary)', () => {
  it('best tier wins, in rank order', () => {
    expect(summarize(false, [V({ tier: 'day' }), V({ tier: 'live' }), V({ tier: 'stay' })]).tier).toBe('live');
    expect(summarize(false, [V({ tier: 'layover' })]).tier).toBe('layover');
  });

  it('wishlist only matters without visits; no visits and no wishlist = no status', () => {
    expect(summarize(true, []).tier).toBe('want');
    expect(summarize(true, [V({ tier: 'day' })]).tier).toBe('day');
    expect(summarize(false, []).tier).toBe('');
  });

  it('dates: earliest start, latest end (or start when no end)', () => {
    const s = summarize(false, [V({ start: '2024-05-01', end: '2024-05-04' }), V({ start: '2023-01-10' }), V({ start: '2025-02-01' })]);
    expect(s.firstVisit).toBe('2023-01-10');
    expect(s.lastVisit).toBe('2025-02-01');
  });

  it('sums nights and months lived, ignoring blanks', () => {
    const s = summarize(false, [V({ nights: '3' }), V({ nights: 2 }), V({ nights: '' }), V({ tier: 'live', monthsLived: '4.5' }), V({ tier: 'live', monthsLived: 14 })]);
    expect(s.nights).toBe(5);
    expect(s.monthsLived).toBe(18.5);
    expect(summarize(false, [V({})]).nights).toBe('');
  });

  it('applySummaries writes the v1 fields the map, Rank and backups read', () => {
    const p = P({ id: 'a' });
    applySummaries([p], [V({ placeId: 'a', tier: 'live', monthsLived: 18.5, start: '2020-01-01' })]);
    expect(p).toMatchObject({ tier: 'live', firstVisit: '2020-01-01', years: 1, months: 6.5, nights: '' });
  });
});

describe('years + months', () => {
  it('splits and joins, decimals allowed', () => {
    expect(splitMonths(18.5)).toEqual({ years: 1, months: 6.5 });
    expect(splitMonths(12)).toEqual({ years: 1, months: 0 });
    expect(joinMonths('1', '4.5')).toBe(16.5);
    expect(joinMonths('', '')).toBe('');
    expect(livedText(16.5)).toBe('1 yr 4.5 mo');
    expect(livedText(3)).toBe('3 mo');
    expect(livedText('')).toBe('');
  });
});

describe('v1 places become visits', () => {
  it('one visit from the place fields, none for wishlist', () => {
    expect(legacyVisit(P({ id: 'p1', tier: 'stay', firstVisit: '2024-01-01', lastVisit: '2024-01-05', nights: '4' }))).toMatchObject({
      id: 'place:p1', placeId: 'p1', tier: 'stay', start: '2024-01-01', end: '2024-01-05', nights: 4, monthsLived: '',
    });
    expect(legacyVisit(P({ tier: 'live', years: '2', months: '1.5', nights: '9' }))).toMatchObject({ monthsLived: 25.5, nights: '' });
    expect(legacyVisit(P({ tier: 'want' }))).toBeNull();
  });

  it('an old local snapshot (no visits array) gets visits and wishlist flags on load', () => {
    S.places = [P({ id: 'a', tier: 'day' }), P({ id: 'b', tier: 'want' })];
    (S as { visits?: Visit[] }).visits = undefined;
    fixS();
    expect(S.visits.map((v) => v.placeId)).toEqual(['a']);
    expect(S.places.map((p) => p.wishlist)).toEqual([false, true]);
  });
});
