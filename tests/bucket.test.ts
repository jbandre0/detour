import { describe, expect, it } from 'vitest';
import { languageGroups, onBucketList, planBucket, priorityLabel } from '../src/state/bucket';
import { placeToRow, rowToPlace, type PlaceSummaryRow } from '../src/state/rows';
import type { Place } from '../src/types';

const USER = '00000000-0000-4000-8000-000000000001';
const place = (id: string, name: string, over: Partial<Place> = {}): Place => ({
  id, type: 'place', name, country: 'ITA', regionKey: '', regionName: '', lon: null, lat: null, wishlist: true, tier: 'want', firstVisit: '', lastVisit: '',
  nights: '', ratings: {}, notes: '', tags: [], elo: 1500, matches: 0, ...over,
});

describe('onBucketList', () => {
  it('is a wishlist place with no visits (tier want)', () => {
    expect(onBucketList(place('a', 'A'))).toBe(true);
    expect(onBucketList(place('a', 'A', { tier: 'stay' }))).toBe(false); // visited since: off the list
    expect(onBucketList(place('a', 'A', { tier: '', wishlist: false }))).toBe(false);
  });
});

describe('planBucket', () => {
  const ps = [
    place('rome', 'Rome', { targetYear: 2027, bucketPriority: 1, learnLanguage: 'Italian' }),
    place('lima', 'Lima', { targetYear: 2027, bucketPriority: 3 }),
    place('oslo', 'Oslo', { targetYear: 2027 }),
    place('kyiv', 'Kyiv', { targetYear: 2027, bucketPriority: 2 }),
    place('cairo', 'Cairo', { targetYear: 2029, bucketPriority: 1 }),
    place('bali', 'Bali', { bucketPriority: 2 }),
    place('fez', 'Fez'),
    place('paris', 'Paris', { tier: 'stay', targetYear: 2027 }), // already visited: not listed
    place('past', 'Athens', { targetYear: 2024, bucketPriority: 1 }),
  ];
  const g = planBucket(ps, 2026);

  it('groups by year, soonest first, "no year yet" last', () => {
    expect(g.map((x) => x.year)).toEqual([2024, 2027, 2029, 0]);
  });
  it('orders each group by priority, then unprioritised, then name', () => {
    expect(g.find((x) => x.year === 2027)!.places.map((p) => p.name)).toEqual(['Rome', 'Kyiv', 'Lima', 'Oslo']);
    expect(g.find((x) => x.year === 0)!.places.map((p) => p.name)).toEqual(['Bali', 'Fez']);
  });
  it('marks years that have passed as overdue', () => {
    expect(g.find((x) => x.year === 2024)!.overdue).toBe(true);
    expect(g.find((x) => x.year === 2027)!.overdue).toBe(false);
    expect(g.find((x) => x.year === 0)!.overdue).toBe(false);
  });
  it('leaves visited places out and does not change its input', () => {
    expect(g.flatMap((x) => x.places).some((p) => p.id === 'paris')).toBe(false);
    const before = JSON.stringify(ps);
    planBucket(ps, 2026);
    expect(JSON.stringify(ps)).toBe(before);
  });
  it('copes with nothing', () => {
    expect(planBucket([], 2026)).toEqual([]);
  });
});

describe('languageGroups', () => {
  const ps = [
    place('rome', 'Rome', { learnLanguage: 'Italian', bucketPriority: 2 }),
    place('flor', 'Florence', { learnLanguage: ' italian ', bucketPriority: 1 }),
    place('lis', 'Lisbon', { learnLanguage: 'Portuguese' }),
    place('oslo', 'Oslo', { learnLanguage: '' }),
    place('visited', 'Venice', { learnLanguage: 'Italian', tier: 'day' }),
  ];
  it('merges spelling and case, counts places, most places first', () => {
    const g = languageGroups(ps);
    expect(g.map((x) => [x.language, x.places.map((p) => p.name)])).toEqual([
      ['Italian', ['Florence', 'Rome']],
      ['Portuguese', ['Lisbon']],
    ]);
  });
});

describe('priorityLabel', () => {
  it('names the three priorities and nothing else', () => {
    expect(priorityLabel(1)).toBe('Next up');
    expect(priorityLabel(2)).toBe('Soon');
    expect(priorityLabel(3)).toBe('Someday');
    expect(priorityLabel(0)).toBe('');
    expect(priorityLabel(undefined)).toBe('');
  });
});

describe('bucket fields in the place row', () => {
  it('are saved when valid and cleaned when not', () => {
    const r = placeToRow(place('p', 'P', { bucketPriority: 2, targetYear: 2028, learnLanguage: '  Italian ' }), USER);
    expect([r.bucket_priority, r.target_year, r.learn_language]).toEqual([2, 2028, 'Italian']);
    const none = placeToRow(place('p', 'P'), USER);
    expect([none.bucket_priority, none.target_year, none.learn_language]).toEqual([null, null, null]);
    const bad = placeToRow(place('p', 'P', { bucketPriority: 9, targetYear: 12, learnLanguage: 'x'.repeat(200) }), USER);
    expect([bad.bucket_priority, bad.target_year, bad.learn_language?.length]).toEqual([null, null, 80]);
    const zero = placeToRow(place('p', 'P', { bucketPriority: 0, targetYear: 0 }), USER);
    expect([zero.bucket_priority, zero.target_year]).toEqual([null, null]);
  });
  it('read back from a summary row, and an older row without them reads as not set', () => {
    const row = { ...placeToRow(place('p', 'P', { bucketPriority: 1, targetYear: 2027, learnLanguage: 'Italian' }), USER), best_tier: null, first_visit: null, last_visit: null, total_nights: null, total_months: null, visit_count: 0 } as PlaceSummaryRow;
    const p = rowToPlace(row);
    expect([p.bucketPriority, p.targetYear, p.learnLanguage]).toEqual([1, 2027, 'Italian']);
    const old = { ...row } as Partial<PlaceSummaryRow>;
    delete old.bucket_priority;
    delete old.target_year;
    delete old.learn_language;
    const o = rowToPlace(old as PlaceSummaryRow);
    expect([o.bucketPriority, o.targetYear, o.learnLanguage]).toEqual([0, 0, '']);
  });
});
