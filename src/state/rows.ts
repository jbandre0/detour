// Pure mapping between app docs (src/types.ts) and Supabase rows (supabase/migrations/0001_init.sql).
// Docs keep the legacy shape the views expect ('' for empty, strings allowed); rows are normalized:
// empty strings become null, numeric strings become numbers, invalid dates become null.

import { DEFAULT_AXES } from '../constants';
import type { Axis, Experience, Marks, Place, Settings, Status, Tier, Trip, Visit } from '../types';
import { cleanBudget, cleanExpenses } from './costs';
import { cleanLink } from '../utils/links';
import { splitMonths } from './summary';

export const TABLE = {
  places: 'detour_places',
  /** Read places through the summary view (0002_visits.sql); write to detour_places. */
  placeSummary: 'detour_place_summary',
  visits: 'detour_visits',
  trips: 'detour_trips',
  exps: 'detour_experiences',
  settings: 'detour_settings',
  countryMarks: 'detour_country_marks',
  regionMarks: 'detour_region_marks',
} as const;

const TIER_SET = new Set<string>(['layover', 'day', 'stay', 'live']);
const STATUS_SET = new Set<string>(['want', 'layover', 'day', 'stay', 'live']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID.test(s);

// ---- normalizers -------------------------------------------------------------------------------

/** '' / null / junk -> null; "4.5" -> 4.5; numbers pass through if finite. */
export function num(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export function int(v: unknown): number | null {
  const n = num(v);
  return n == null ? null : Math.round(n);
}
/** '' / whitespace / non-string -> null. */
export function str(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v);
  return s.trim() ? s : null;
}
/** Valid YYYY-MM-DD or null. */
export function date(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return isNaN(new Date(v + 'T12:00:00').getTime()) ? null : v;
}
/** HH:MM or HH:MM:SS, or null. */
export function time(v: unknown): string | null {
  return typeof v === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(v) ? v : null;
}
const strArr = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map(String) : [];
const ratingsOf = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      const n = num(x);
      if (n != null) out[k] = n;
    }
  return out;
};
const iso = (t: number | undefined) => new Date(t && Number.isFinite(t) ? t : Date.now()).toISOString();
const ms = (s: string | null | undefined) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : undefined;
};
/** null -> '' for fields the views treat as strings. */
/** A whole number within [lo, hi], else null. */
const inRange = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
};
const s0 = (v: string | null | undefined) => v ?? '';
const n0 = (v: number | null | undefined) => (v == null ? '' : v);

// ---- row types ---------------------------------------------------------------------------------

export interface PlaceRow {
  id: string;
  user_id: string;
  legacy_id: string | null;
  name: string;
  country_code: string;
  region_key: string | null;
  region_name: string | null;
  lat: number | null;
  lon: number | null;
  wishlist: boolean;
  ratings: Record<string, number>;
  notes: string | null;
  tags: string[];
  elo: number;
  matches: number;
  /** Bucket list planner (0008_phase5.sql). The summary view also returns course_holes / course_par (Disc golf). */
  bucket_priority: number | null;
  target_year: number | null;
  learn_language: string | null;
  /** National parks (0009_park_code.sql): the NPS code, or null. */
  park_code: string | null;
  updated_at: string;
}

/** A row of detour_place_summary: the place plus its visit summary. */
export interface PlaceSummaryRow extends PlaceRow {
  best_tier: Tier | null;
  first_visit: string | null;
  last_visit: string | null;
  total_nights: number | null;
  total_months: number | null;
  visit_count: number;
}

export interface VisitRow {
  id: string;
  user_id: string;
  legacy_id: string | null;
  place_id: string;
  trip_id: string | null;
  tier: Tier;
  start_date: string | null;
  end_date: string | null;
  nights: number | null;
  months_lived: number | null;
  notes: string | null;
  /** Photo album link (0007_photo_links.sql). */
  photo_url: string | null;
  updated_at: string;
}

export interface TripRow {
  id: string;
  user_id: string;
  legacy_id: string | null;
  name: string;
  start_date: string | null;
  end_date: string | null;
  place_ids: string[];
  transport: string | null;
  cost: number | null;
  currency: string | null;
  languages: string[];
  words: string | null;
  journal: string | null;
  /** Photo album link (0007_photo_links.sql). */
  photo_url: string | null;
  /** Costs (0008_phase5.sql): `{category: amount}` and `[{id, date, cat, note, amount}]`. */
  budget: Record<string, number> | null;
  expenses: unknown[] | null;
  updated_at: string;
}

export interface ExpRow {
  id: string;
  user_id: string;
  legacy_id: string | null;
  place_id: string | null;
  title: string;
  category: string;
  occurred_on: string | null;
  occurred_at: string | null;
  rating: number | null;
  details: string | null;
  notes: string | null;
  tags: string[];
  updated_at: string;
}

export interface SettingsRow {
  user_id: string;
  rating_axes: Axis[];
  currency: string;
  updated_at: string;
}

export interface CountryMarkRow {
  user_id: string;
  country_code: string;
  status: Status;
  updated_at: string;
}
export interface RegionMarkRow {
  user_id: string;
  region_key: string;
  status: Status;
  updated_at: string;
}

// ---- docs -> rows ------------------------------------------------------------------------------

/** Visit data is not written here: it lives in detour_visits (Phase 3). */
export function placeToRow(p: Place, userId: string, legacyId: string | null = null): PlaceRow {
  return {
    id: p.id,
    user_id: userId,
    legacy_id: legacyId,
    name: String(p.name ?? '').trim() || 'Untitled',
    country_code: String(p.country ?? ''),
    region_key: str(p.regionKey),
    region_name: str(p.regionName),
    lat: num(p.lat),
    lon: num(p.lon),
    wishlist: p.wishlist != null ? !!p.wishlist : p.tier === 'want',
    ratings: ratingsOf(p.ratings),
    notes: str(p.notes),
    tags: strArr(p.tags),
    elo: int(p.elo) ?? 1500,
    matches: int(p.matches) ?? 0,
    bucket_priority: inRange(p.bucketPriority, 1, 3),
    target_year: inRange(p.targetYear, 1900, 2200),
    learn_language: str(String(p.learnLanguage ?? '').trim().slice(0, 80)),
    park_code: /^[a-z]{4}$/.test(p.parkCode ?? '') ? p.parkCode! : null,
    updated_at: iso(p._t),
  };
}

export const isTier = (t: unknown): t is Tier => typeof t === 'string' && TIER_SET.has(t);

export function visitToRow(v: Visit, userId: string, legacyId: string | null = null): VisitRow {
  const live = v.tier === 'live';
  return {
    id: v.id,
    user_id: userId,
    legacy_id: legacyId,
    place_id: v.placeId,
    trip_id: isUuid(v.tripId) ? v.tripId : null,
    tier: isTier(v.tier) ? v.tier : 'stay',
    start_date: date(v.start),
    end_date: date(v.end),
    nights: live ? null : int(v.nights),
    months_lived: live ? num(v.monthsLived) : null,
    notes: str(v.notes),
    photo_url: cleanLink(v.photoUrl) || null,
    updated_at: iso(v._t),
  };
}

export function tripToRow(t: Trip, userId: string, legacyId: string | null = null): TripRow {
  return {
    id: t.id,
    user_id: userId,
    legacy_id: legacyId,
    name: String(t.name ?? '').trim() || 'Untitled trip',
    start_date: date(t.start),
    end_date: date(t.end),
    // The column is uuid[]: anything that is not a uuid (a stale legacy id) is dropped.
    place_ids: (t.placeIds || []).filter(isUuid),
    transport: str(t.transport),
    cost: num(t.cost),
    currency: str(t.currency),
    languages: strArr(t.languages),
    words: str(t.words),
    journal: str(t.notes),
    photo_url: cleanLink(t.photoUrl) || null,
    budget: Object.keys(cleanBudget(t.budget)).length ? cleanBudget(t.budget) : null,
    expenses: cleanExpenses(t.expenses).length ? cleanExpenses(t.expenses) : null,
    updated_at: iso(t._t),
  };
}

export function expToRow(x: Experience, userId: string, legacyId: string | null = null): ExpRow {
  const r = int(x.rating);
  return {
    id: x.id,
    user_id: userId,
    legacy_id: legacyId,
    place_id: isUuid(x.placeId) ? x.placeId : null,
    title: String(x.title ?? '').trim() || 'Untitled',
    category: str(x.cat) ?? 'Other',
    occurred_on: date(x.date),
    occurred_at: time(x.time),
    rating: r == null ? null : Math.min(10, Math.max(0, r)),
    details: str(x.score),
    notes: str(x.notes),
    tags: strArr(x.tags),
    updated_at: iso(x._t),
  };
}

export function settingsToRow(c: Settings, userId: string): SettingsRow {
  const axes = Array.isArray(c.axes) ? c.axes.filter((a) => a && a.id).map((a) => ({ id: String(a.id), name: String(a.name ?? '') })) : [];
  return {
    user_id: userId,
    rating_axes: axes.length ? axes : DEFAULT_AXES.slice(),
    currency: str(c.currency)?.trim() || 'USD',
    updated_at: iso(c._t),
  };
}

export const countryMarkRow = (code: string, status: Status, userId: string, t?: number): CountryMarkRow => ({
  user_id: userId,
  country_code: code,
  status,
  updated_at: iso(t),
});
export const regionMarkRow = (key: string, status: Status, userId: string, t?: number): RegionMarkRow => ({
  user_id: userId,
  region_key: key,
  status,
  updated_at: iso(t),
});
export const isStatus = (s: unknown): s is Status => typeof s === 'string' && STATUS_SET.has(s);

// ---- rows -> docs (always fresh objects: never hand client-library objects to the app) ---------

/** From the summary view. The summary fields are recomputed from visits on every change anyway. */
export function rowToPlace(r: PlaceSummaryRow): Place {
  const lived = r.total_months == null ? null : splitMonths(Number(r.total_months));
  return {
    id: r.id,
    type: 'place',
    name: r.name,
    country: r.country_code,
    regionKey: s0(r.region_key),
    regionName: s0(r.region_name),
    lat: r.lat,
    lon: r.lon,
    wishlist: r.wishlist,
    tier: r.best_tier ?? (r.wishlist ? 'want' : ''),
    firstVisit: s0(r.first_visit),
    lastVisit: s0(r.last_visit),
    nights: n0(r.total_nights),
    years: lived ? lived.years : '',
    months: lived ? lived.months : '',
    ratings: { ...(r.ratings || {}) },
    notes: s0(r.notes),
    tags: [...(r.tags || [])],
    elo: r.elo,
    matches: r.matches,
    bucketPriority: r.bucket_priority ?? 0,
    targetYear: r.target_year ?? 0,
    learnLanguage: s0(r.learn_language),
    parkCode: s0(r.park_code),
    _t: ms(r.updated_at),
  };
}

export function rowToVisit(r: VisitRow): Visit {
  return {
    id: r.id,
    type: 'visit',
    placeId: r.place_id,
    tripId: s0(r.trip_id),
    tier: r.tier,
    start: s0(r.start_date),
    end: s0(r.end_date),
    nights: n0(r.nights),
    monthsLived: r.months_lived == null ? '' : Number(r.months_lived),
    notes: s0(r.notes),
    photoUrl: s0(r.photo_url),
    _t: ms(r.updated_at),
  };
}

export function rowToTrip(r: TripRow): Trip {
  return {
    id: r.id,
    type: 'trip',
    name: r.name,
    start: s0(r.start_date),
    end: s0(r.end_date),
    placeIds: [...(r.place_ids || [])],
    transport: s0(r.transport),
    cost: n0(r.cost),
    currency: s0(r.currency),
    languages: [...(r.languages || [])],
    words: s0(r.words),
    notes: s0(r.journal),
    photoUrl: s0(r.photo_url),
    budget: cleanBudget(r.budget),
    expenses: cleanExpenses(r.expenses),
    _t: ms(r.updated_at),
  };
}

export function rowToExp(r: ExpRow): Experience {
  return {
    id: r.id,
    type: 'exp',
    title: r.title,
    cat: r.category,
    placeId: s0(r.place_id),
    date: s0(r.occurred_on),
    // Postgres returns HH:MM:SS; <input type="time"> wants HH:MM.
    time: r.occurred_at ? r.occurred_at.slice(0, 5) : '',
    rating: r.rating ?? 0,
    score: s0(r.details),
    notes: s0(r.notes),
    tags: [...(r.tags || [])],
    _t: ms(r.updated_at),
  };
}

export function rowToSettings(r: SettingsRow): Settings {
  return {
    id: 'cfg',
    type: 'cfg',
    axes: (r.rating_axes || []).map((a) => ({ id: a.id, name: a.name })),
    currency: r.currency,
    _t: ms(r.updated_at),
  };
}

export function rowsToMarks(c: CountryMarkRow[], r: RegionMarkRow[]): Marks {
  const m: Marks = { id: 'marks', type: 'marks', countries: {}, regions: {} };
  for (const x of c) if (isStatus(x.status)) m.countries[x.country_code] = x.status;
  for (const x of r) if (isStatus(x.status)) m.regions[x.region_key] = x.status;
  return m;
}
