// Pure: everything the "Year in review" page shows, worked out from places, visits, trips and experiences.
// Rules match the Stats tab where they overlap: a visit belongs to a year if it starts or ends in it, a trip if it starts
// in it. Two differences, on purpose: nights are shared out across New Year by the days that fall in each year, and
// "new" countries are those never visited (by a dated visit) in an earlier year.

import type { Experience, Place, Trip, Visit } from '../types';
import { money, spendByCurrency, type CurrencyTotal } from './costs';
import { days, overall, yearOf } from '../utils/format';

export interface ReviewData {
  places: Place[];
  visits: Visit[];
  trips: Trip[];
  exps: Experience[];
}

export interface Review {
  year: string;
  /** Nothing logged in this year. */
  empty: boolean;
  /** Countries (ADM0_A3) visited, most nights first. */
  countries: string[];
  /** Countries first visited this year. */
  newCountries: string[];
  newRegions: number;
  places: number;
  nights: number;
  tripCount: number;
  tripDays: number;
  /** Trips that started this year, oldest first. */
  trips: Trip[];
  longestTrip: Trip | null;
  /** Straight lines between the stops of this year's trips. */
  km: number;
  sleptMost: { place: Place; nights: number } | null;
  topRated: Place[];
  lived: { place: Place; months: number }[];
  expCount: number;
  topCats: [string, number][];
  bestExp: Experience | null;
  languages: [string, number][];
  busiestMonth: { month: number; count: number } | null;
  /** What this year's trips cost, per currency (never mixed). */
  spend: CurrencyTotal[];
}

/** Years that have anything logged, newest first. */
export function reviewYears(d: ReviewData): string[] {
  const y = new Set<string>();
  for (const v of d.visits) [yearOf(v.start), yearOf(v.end)].forEach((s) => s && y.add(s));
  for (const t of d.trips) if (yearOf(t.start)) y.add(yearOf(t.start));
  for (const x of d.exps) if (yearOf(x.date)) y.add(yearOf(x.date));
  return [...y].sort().reverse();
}

const touches = (v: Visit, y: string) => yearOf(v.start) === y || yearOf(v.end) === y;

/** Nights of a visit that fall in year `y`: shared out by days when it runs across New Year. */
export function nightsIn(v: Visit, y: string): number {
  if (v.tier === 'live') return 0;
  const n = Number(v.nights) || 0;
  if (!n) return 0;
  const a = v.start;
  const b = v.end;
  if (a && b && yearOf(a) !== yearOf(b)) {
    if (y < yearOf(a) || y > yearOf(b)) return 0;
    const total = days(a, b);
    if (!total) return 0;
    const part = days(yearOf(a) === y ? a : y + '-01-01', yearOf(b) === y ? b : y + '-12-31');
    return Math.round((n * part) / total);
  }
  return yearOf(a || b) === y ? n : 0;
}

/** Great-circle distance in km. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lon2 - lon1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

const top = (counts: Map<string, number>, n: number): [string, number][] =>
  [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

export function yearReview(d: ReviewData, year: string): Review {
  const placeOf = new Map(d.places.map((p) => [p.id, p]));
  const V = d.visits.filter((v) => touches(v, year) && placeOf.has(v.placeId));
  const trips = d.trips.filter((t) => yearOf(t.start) === year).sort((a, b) => a.start.localeCompare(b.start));
  const X = d.exps.filter((x) => yearOf(x.date) === year);

  // Countries and regions, with the first year each was ever visited (dated visits only).
  const firstC = new Map<string, string>();
  const firstR = new Map<string, string>();
  for (const v of d.visits) {
    const p = placeOf.get(v.placeId);
    const vy = yearOf(v.start) || yearOf(v.end);
    if (!p || !vy) continue;
    if (p.country && (!firstC.has(p.country) || vy < firstC.get(p.country)!)) firstC.set(p.country, vy);
    if (p.regionKey && (!firstR.has(p.regionKey) || vy < firstR.get(p.regionKey)!)) firstR.set(p.regionKey, vy);
  }

  const nightsByPlace = new Map<string, number>();
  const nightsByCountry = new Map<string, number>();
  const countries = new Set<string>();
  const regions = new Set<string>();
  let nights = 0;
  for (const v of V) {
    const p = placeOf.get(v.placeId)!;
    const n = nightsIn(v, year);
    nights += n;
    nightsByPlace.set(p.id, (nightsByPlace.get(p.id) || 0) + n);
    if (p.country) {
      countries.add(p.country);
      nightsByCountry.set(p.country, (nightsByCountry.get(p.country) || 0) + n);
    }
    if (p.regionKey) regions.add(p.regionKey);
  }
  const visitedPlaces = [...new Set(V.map((v) => v.placeId))].map((id) => placeOf.get(id)!);

  let sleptMost: Review['sleptMost'] = null;
  for (const p of visitedPlaces) {
    const n = nightsByPlace.get(p.id) || 0;
    if (n > 0 && (!sleptMost || n > sleptMost.nights || (n === sleptMost.nights && p.name.localeCompare(sleptMost.place.name) < 0))) sleptMost = { place: p, nights: n };
  }

  const lived = new Map<string, number>();
  for (const v of V) if (v.tier === 'live') lived.set(v.placeId, (lived.get(v.placeId) || 0) + (Number(v.monthsLived) || 0));

  const cats = new Map<string, number>();
  for (const x of X) cats.set(x.cat || 'Other', (cats.get(x.cat || 'Other') || 0) + 1);
  let bestExp: Experience | null = null;
  for (const x of X) if (x.rating > 0 && (!bestExp || x.rating > bestExp.rating || (x.rating === bestExp.rating && x.date > bestExp.date))) bestExp = x;

  const langs = new Map<string, number>();
  for (const t of trips) for (const l of t.languages || []) langs.set(l, (langs.get(l) || 0) + 1);

  let km = 0;
  for (const t of trips) {
    const stops = (t.placeIds || []).map((id) => placeOf.get(id)).filter((p): p is Place => !!p && p.lat != null && p.lon != null);
    for (let i = 1; i < stops.length; i++) km += haversineKm(stops[i - 1].lat!, stops[i - 1].lon!, stops[i].lat!, stops[i].lon!);
  }

  const months = new Map<string, number>();
  const bump = (date: string) => {
    if (yearOf(date) === year && date.length >= 7) months.set(date.slice(5, 7), (months.get(date.slice(5, 7)) || 0) + 1);
  };
  for (const v of V) bump(v.start);
  for (const t of trips) bump(t.start);
  for (const x of X) bump(x.date);
  const bm = top(months, 1)[0];

  const tripDays = trips.reduce((a, t) => a + days(t.start, t.end), 0);
  return {
    year,
    empty: !V.length && !trips.length && !X.length,
    countries: [...countries].sort((a, b) => (nightsByCountry.get(b) || 0) - (nightsByCountry.get(a) || 0) || a.localeCompare(b)),
    newCountries: [...countries].filter((c) => firstC.get(c) === year).sort(),
    newRegions: [...regions].filter((r) => firstR.get(r) === year).length,
    places: visitedPlaces.length,
    nights,
    tripCount: trips.length,
    tripDays,
    trips,
    longestTrip: trips.reduce<Trip | null>((best, t) => (days(t.start, t.end) > (best ? days(best.start, best.end) : 0) ? t : best), null),
    km: Math.round(km),
    sleptMost,
    topRated: visitedPlaces.filter((p) => overall(p.ratings) > 0).sort((a, b) => overall(b.ratings) - overall(a.ratings) || a.name.localeCompare(b.name)).slice(0, 3),
    lived: [...lived].map(([id, m]) => ({ place: placeOf.get(id)!, months: m })).sort((a, b) => b.months - a.months),
    expCount: X.length,
    topCats: top(cats, 3),
    bestExp,
    languages: top(langs, 5),
    busiestMonth: bm && bm[1] >= 2 ? { month: Number(bm[0]), count: bm[1] } : null,
    spend: spendByCurrency(trips),
  };
}

/** A short text version to share or copy. */
export function reviewText(r: Review, countryName: (c: string) => string): string {
  const parts: string[] = [];
  parts.push(`${r.countries.length} ${r.countries.length === 1 ? 'country' : 'countries'}${r.newCountries.length ? ` (${r.newCountries.length} new)` : ''}`);
  if (r.nights) parts.push(`${r.nights} nights away`);
  if (r.tripDays) parts.push(`${r.tripDays} days on the road`);
  if (r.km) parts.push(`about ${r.km.toLocaleString()} km`);
  for (const x of r.spend) parts.push(`${money(x.actual, x.currency)} spent`);
  const lines = [`My ${r.year} in Wayfarer: ${parts.join(', ')}.`];
  if (r.countries.length) lines.push('Countries: ' + r.countries.map(countryName).join(', ') + '.');
  if (r.sleptMost) lines.push(`Most nights: ${r.sleptMost.place.name} (${r.sleptMost.nights}).`);
  return lines.join('\n');
}
