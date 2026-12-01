import { describe, expect, it } from 'vitest';
import { haversineKm, nightsIn, reviewText, reviewYears, yearReview, type ReviewData } from '../src/state/review';
import type { Experience, Place, Trip, Visit } from '../src/types';

const place = (id: string, name: string, country: string, over: Partial<Place> = {}): Place => ({
  id, type: 'place', name, country, regionKey: '', regionName: '', lon: null, lat: null, tier: '', firstVisit: '', lastVisit: '', nights: '',
  ratings: {}, notes: '', tags: [], elo: 1500, matches: 0, ...over,
});
const visit = (id: string, placeId: string, start: string, end: string, over: Partial<Visit> = {}): Visit => ({
  id, type: 'visit', placeId, tripId: '', tier: 'stay', start, end, nights: '', monthsLived: '', notes: '', ...over,
});
const trip = (id: string, name: string, start: string, end: string, placeIds: string[], over: Partial<Trip> = {}): Trip => ({
  id, type: 'trip', name, start, end, placeIds, transport: '', cost: '', currency: 'USD', languages: [], words: '', notes: '', ...over,
});
const exp = (id: string, title: string, date: string, over: Partial<Experience> = {}): Experience => ({
  id, type: 'exp', title, cat: 'Food', placeId: '', date, time: '', rating: 0, score: '', notes: '', tags: [], ...over,
});

const sto = place('sto', 'Stockholm', 'SWE', { lat: 59.33, lon: 18.07, regionKey: 'SE-AB', ratings: { food: 8, vibes: 9 } });
const lis = place('lis', 'Lisbon', 'PRT', { lat: 38.72, lon: -9.14, regionKey: 'PT-11', ratings: { food: 10 } });
const tok = place('tok', 'Tokyo', 'JPN', { lat: 35.68, lon: 139.69, ratings: { food: 6 } });

const data: ReviewData = {
  places: [sto, lis, tok],
  visits: [
    visit('v1', 'sto', '2022-02-01', '2022-07-31', { tier: 'live', monthsLived: 6 }),
    visit('v2', 'sto', '2023-06-10', '2023-06-13', { nights: 3 }),
    visit('v3', 'lis', '2023-09-01', '2023-09-08', { nights: 7 }),
    visit('v4', 'tok', '2022-12-30', '2023-01-03', { nights: 4 }),
    visit('v5', 'lis', '', '', { nights: 5 }), // undated: ignored everywhere
  ],
  trips: [
    trip('t1', 'Iberia', '2023-09-01', '2023-09-08', ['sto', 'lis'], { languages: ['Portuguese', 'Spanish'] }),
    trip('t2', 'Long one', '2023-10-01', '2023-10-20', ['lis', 'tok'], { languages: ['Portuguese'] }),
    trip('t3', 'Other year', '2022-04-01', '2022-04-05', ['tok']),
  ],
  exps: [
    exp('e1', 'Fika', '2023-06-11', { rating: 7 }),
    exp('e2', 'Pastel de nata', '2023-09-02', { rating: 9, cat: 'Food' }),
    exp('e3', 'Disc round', '2023-09-03', { cat: 'Disc golf', rating: 9 }),
    exp('e4', 'Old', '2022-01-01', { rating: 10 }),
  ],
};

describe('reviewYears', () => {
  it('lists every year with anything logged, newest first', () => {
    expect(reviewYears(data)).toEqual(['2023', '2022']);
  });
});

describe('nightsIn', () => {
  it('counts a visit in the year it happens', () => {
    expect(nightsIn(data.visits[1], '2023')).toBe(3);
    expect(nightsIn(data.visits[1], '2022')).toBe(0);
  });
  it('shares nights across New Year by the days in each year', () => {
    const v = data.visits[3]; // 30 Dec - 3 Jan, 4 nights, 5 days: 2 days in 2022, 3 in 2023
    expect(nightsIn(v, '2022')).toBe(2);
    expect(nightsIn(v, '2023')).toBe(2);
    expect(nightsIn(v, '2021')).toBe(0);
    expect(nightsIn(v, '2024')).toBe(0);
  });
  it('does not count lived visits or visits without nights', () => {
    expect(nightsIn(data.visits[0], '2022')).toBe(0);
    expect(nightsIn(visit('x', 'sto', '2023-01-01', '2023-01-02'), '2023')).toBe(0);
  });
});

describe('haversineKm', () => {
  it('is about right for Stockholm to Lisbon', () => {
    const km = haversineKm(59.33, 18.07, 38.72, -9.14);
    expect(km).toBeGreaterThan(2900);
    expect(km).toBeLessThan(3100);
  });
  it('is zero for the same point', () => {
    expect(haversineKm(10, 10, 10, 10)).toBe(0);
  });
});

describe('yearReview 2023', () => {
  const r = yearReview(data, '2023');
  it('is not empty and finds the countries, most nights first', () => {
    expect(r.empty).toBe(false);
    expect(r.countries).toEqual(['PRT', 'SWE', 'JPN']);
  });
  it('knows which countries are new this year', () => {
    expect(r.newCountries).toEqual(['PRT']); // Sweden was first visited in 2022, Japan in 2022
  });
  it('counts new regions the same way', () => {
    expect(r.newRegions).toBe(1); // PT-11 is new; SE-AB was in 2022
  });
  it('adds up nights, with the New Year visit shared out', () => {
    expect(r.nights).toBe(3 + 7 + 2);
  });
  it('finds where you slept most and the places visited', () => {
    expect(r.sleptMost?.place.name).toBe('Lisbon');
    expect(r.sleptMost?.nights).toBe(7);
    expect(r.places).toBe(3);
  });
  it('summarises trips: days, longest, distance along the stops', () => {
    expect(r.tripCount).toBe(2);
    expect(r.tripDays).toBe(8 + 20);
    expect(r.longestTrip?.name).toBe('Long one');
    const expected = haversineKm(59.33, 18.07, 38.72, -9.14) + haversineKm(38.72, -9.14, 35.68, 139.69);
    expect(r.km).toBe(Math.round(expected));
  });
  it('ranks the best-rated places', () => {
    expect(r.topRated.map((p) => p.name)).toEqual(['Lisbon', 'Stockholm', 'Tokyo']);
  });
  it('counts experiences, categories and the best one', () => {
    expect(r.expCount).toBe(3);
    expect(r.topCats).toEqual([['Food', 2], ['Disc golf', 1]]);
    expect(r.bestExp?.title).toBe('Disc round'); // rating 9 ties with the pastel; the later date wins
  });
  it('counts languages', () => {
    expect(r.languages).toEqual([['Portuguese', 2], ['Spanish', 1]]);
  });
  it('finds the busiest month', () => {
    expect(r.busiestMonth).toEqual({ month: 9, count: 4 }); // visit + trip + 2 experiences in September
  });
  it('does not mutate its input', () => {
    const before = JSON.stringify(data);
    yearReview(data, '2023');
    expect(JSON.stringify(data)).toBe(before);
  });
});

describe('yearReview 2022', () => {
  const r = yearReview(data, '2022');
  it('lists what you lived and the Dec visit, and new countries are the first-time ones', () => {
    expect(r.lived).toHaveLength(1);
    expect(r.lived[0].place.name).toBe('Stockholm');
    expect(r.lived[0].months).toBe(6);
    expect(r.newCountries).toEqual(['JPN', 'SWE']);
    expect(r.nights).toBe(2);
  });
});

describe('yearReview of an empty year', () => {
  it('is empty and safe', () => {
    const r = yearReview(data, '2019');
    expect(r.empty).toBe(true);
    expect(r.countries).toEqual([]);
    expect(r.sleptMost).toBeNull();
    expect(r.longestTrip).toBeNull();
    expect(r.busiestMonth).toBeNull();
    expect(r.km).toBe(0);
  });
  it('copes with no data at all', () => {
    expect(yearReview({ places: [], visits: [], trips: [], exps: [] }, '2024').empty).toBe(true);
  });
});

describe('reviewText', () => {
  it('writes a short shareable summary', () => {
    const t = reviewText(yearReview(data, '2023'), (c) => ({ PRT: 'Portugal', SWE: 'Sweden', JPN: 'Japan' }[c] || c));
    expect(t).toContain('My 2023 in Wayfarer: 3 countries (1 new), 12 nights away, 28 days on the road');
    expect(t).toContain('Countries: Portugal, Sweden, Japan.');
    expect(t).toContain('Most nights: Lisbon (7).');
  });
});
