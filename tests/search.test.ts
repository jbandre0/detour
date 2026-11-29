import { describe, expect, it } from 'vitest';
import { fold, hasAllTags, moveItem, searchAll, tagCounts } from '../src/state/search';
import type { Experience, Place, Trip } from '../src/types';

describe('moveItem (itinerary reorder)', () => {
  it('moves down, up, and clamps', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveItem(['a', 'b'], 0, 9)).toEqual(['b', 'a']);
    expect(moveItem(['a', 'b'], 1, -3)).toEqual(['b', 'a']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });
  it('never mutates the input', () => {
    const a = ['a', 'b', 'c'];
    moveItem(a, 0, 2);
    expect(a).toEqual(['a', 'b', 'c']);
  });
});

describe('tag filters', () => {
  const items = [{ tags: ['food', 'Beach'] }, { tags: ['food'] }, { tags: [] }, {}];
  it('counts tags, most used first', () => {
    expect(tagCounts(items)).toEqual([['food', 2], ['Beach', 1]]);
  });
  it('requires all selected tags, case-insensitive', () => {
    expect(hasAllTags(items, new Set(['food']))).toHaveLength(2);
    expect(hasAllTags(items, new Set(['food', 'beach']))).toHaveLength(1);
    expect(hasAllTags(items, new Set())).toHaveLength(4);
  });
});

const P = (o: Partial<Place>): Place => ({
  id: 'p', type: 'place', name: '', country: 'SWE', regionKey: '', regionName: '', lon: null, lat: null, tier: '', firstVisit: '', lastVisit: '', nights: '',
  ratings: {}, notes: '', tags: [], elo: 1500, matches: 0, ...o,
});
const X = (o: Partial<Experience>): Experience => ({ id: 'x', type: 'exp', title: '', cat: 'Food', placeId: '', date: '', time: '', rating: 0, score: '', notes: '', tags: [], ...o });
const T = (o: Partial<Trip>): Trip => ({ id: 't', type: 'trip', name: '', start: '', end: '', placeIds: [], transport: '', cost: '', currency: '', languages: [], words: '', notes: '', ...o });

describe('search everything', () => {
  const s = {
    places: [P({ id: 'p1', name: 'Malmö', notes: 'great falafel' }), P({ id: 'p2', name: 'Stockholm Old Town' }), P({ id: 'p3', name: 'Oslo', country: 'NOR', tags: ['fjord'] })],
    exps: [X({ id: 'x1', title: 'Falafel at Möllan', tags: ['street food'] })],
    trips: [T({ id: 't1', name: 'Scandi loop', notes: 'Train from Malmö to Oslo', languages: ['Swedish'] })],
  };
  const names = (c: string) => ({ SWE: 'Sweden', NOR: 'Norway' })[c] || c;

  it('ignores accents and case', () => {
    expect(fold('Malmö')).toBe('malmo');
    expect(searchAll(s, 'malmo', names).places.map((h) => h.item.id)).toEqual(['p1']);
  });

  it('searches notes, tags, journals and languages, grouped by kind', () => {
    const r = searchAll(s, 'falafel', names);
    expect(r.exps.map((h) => h.item.id)).toEqual(['x1']);
    expect(r.places.map((h) => h.item.id)).toEqual(['p1']); // found in notes
    expect(searchAll(s, 'swedish', names).trips.map((h) => h.item.id)).toEqual(['t1']);
    expect(searchAll(s, 'fjord', names).places.map((h) => h.item.id)).toEqual(['p3']);
  });

  it('finds places by country name and needs every word', () => {
    expect(searchAll(s, 'norway', names).places.map((h) => h.item.id)).toEqual(['p3']);
    expect(searchAll(s, 'stockholm town', names).places.map((h) => h.item.id)).toEqual(['p2']);
    expect(searchAll(s, 'stockholm paris', names).places).toEqual([]);
  });

  it('ranks title matches above matches in notes', () => {
    const r = searchAll({ ...s, places: [P({ id: 'a', name: 'Lund', notes: 'near oslo' }), P({ id: 'b', name: 'Oslo' })] }, 'oslo', names);
    expect(r.places.map((h) => h.item.id)).toEqual(['b', 'a']);
  });

  it('empty query finds nothing', () => {
    expect(searchAll(s, '   ', names)).toEqual({ places: [], exps: [], trips: [] });
  });
});
