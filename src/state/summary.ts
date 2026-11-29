// Place summary from visits. Pure. Mirrors the detour_place_summary view (0002_visits.sql):
//   tier       = best visit tier (layover < day < stay < live); 'want' if wishlist and no visits; '' otherwise
//   firstVisit = earliest start date; lastVisit = latest (end date, or start if no end)
//   nights     = sum of nights; years/months = sum of months lived, split for display

import { RANK } from '../constants';
import type { Place, Status, Tier, Visit } from '../types';

const TIER_BY_RANK: Tier[] = ['layover', 'layover', 'day', 'stay', 'live'];

const n = (v: unknown): number | null => {
  if (v === '' || v == null) return null;
  const x = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(x) ? x : null;
};
/** Round to 2 decimals so 4.5 months stays 4.5 and float noise disappears. */
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Split a month total into years + remaining months (months may be decimal). */
export function splitMonths(total: number): { years: number; months: number } {
  const y = Math.floor(total / 12 + 1e-9);
  return { years: y, months: r2(total - y * 12) };
}

/** Months total from a years + months form (both optional, decimals allowed). */
export function joinMonths(years: unknown, months: unknown): number | '' {
  const y = n(years);
  const m = n(months);
  if (y == null && m == null) return '';
  return r2((y || 0) * 12 + (m || 0));
}

/** "1 yr 4.5 mo" from a month total, '' if none. */
export function livedText(total: unknown): string {
  const t = n(total);
  if (!t) return '';
  const { years, months } = splitMonths(t);
  return (years ? years + ' yr' : '') + (years && months ? ' ' : '') + (months ? months + ' mo' : '');
}

export interface Summary {
  tier: Status | '';
  firstVisit: string;
  lastVisit: string;
  nights: number | '';
  monthsLived: number | '';
  count: number;
}

export function summarize(wishlist: boolean, visits: readonly Visit[]): Summary {
  let best = 0;
  let first = '';
  let last = '';
  let nights: number | null = null;
  let months: number | null = null;
  for (const v of visits) {
    best = Math.max(best, RANK[v.tier] || 0);
    if (v.start && (!first || v.start < first)) first = v.start;
    const end = v.end || v.start;
    if (end && end > last) last = end;
    const ni = n(v.nights);
    if (ni != null) nights = (nights || 0) + ni;
    const mo = n(v.monthsLived);
    if (mo != null) months = r2((months || 0) + mo);
  }
  return {
    tier: best ? TIER_BY_RANK[best] : wishlist ? 'want' : '',
    firstVisit: first,
    lastVisit: last,
    nights: nights ?? '',
    monthsLived: months ?? '',
    count: visits.length,
  };
}

/** Group visits by place id. */
export function visitsByPlace(visits: readonly Visit[]): Map<string, Visit[]> {
  const m = new Map<string, Visit[]>();
  for (const v of visits) {
    const a = m.get(v.placeId);
    if (a) a.push(v);
    else m.set(v.placeId, [v]);
  }
  return m;
}

/** Write each place's summary fields (tier, dates, nights, years/months) from its visits. */
export function applySummaries(places: Place[], visits: readonly Visit[]) {
  const by = visitsByPlace(visits);
  for (const p of places) {
    const s = summarize(!!p.wishlist, by.get(p.id) || []);
    p.tier = s.tier;
    p.firstVisit = s.firstVisit;
    p.lastVisit = s.lastVisit;
    p.nights = s.nights;
    if (s.monthsLived === '') {
      p.years = '';
      p.months = '';
    } else {
      const { years, months } = splitMonths(s.monthsLived);
      p.years = years;
      p.months = months;
    }
  }
}

/**
 * A v1 place (visit data on the place) as one visit, or null if it has none (wishlist / no tier).
 * id 'place:<place id>' keeps this idempotent; the SQL migration uses the same scheme.
 */
export function legacyVisit(p: Place, placeId = p.id): Visit | null {
  const t = p.tier;
  if (!t || t === 'want' || !RANK[t]) return null;
  const live = t === 'live';
  return {
    id: 'place:' + placeId,
    type: 'visit',
    placeId,
    tripId: '',
    tier: t,
    start: p.firstVisit || '',
    end: p.lastVisit || '',
    nights: live ? '' : (n(p.nights) ?? ''),
    monthsLived: live ? joinMonths(p.years, p.months) : '',
    notes: '',
  };
}

/** v1 data has no `wishlist` field: tier 'want' meant wishlist. */
export const isWishlist = (p: Place) => (p.wishlist != null ? !!p.wishlist : p.tier === 'want');
