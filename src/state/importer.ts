// Legacy backup JSON (docs/LEGACY-FORMAT.md) -> Supabase rows. Pure: no I/O, so it is unit tested.
//
// Idempotent: an id in the file that is already a row id reuses that row; an id that matches a
// row's legacy_id reuses that row; anything else gets a new uuid with legacy_id = the file's id.
// Running the same file twice therefore upserts the same rows and creates nothing new.

import type { Backup, Experience, Place, Settings, Trip } from '../types';
import {
  countryMarkRow,
  expToRow,
  isStatus,
  placeToRow,
  regionMarkRow,
  settingsToRow,
  tripToRow,
  type CountryMarkRow,
  type ExpRow,
  type PlaceRow,
  type RegionMarkRow,
  type SettingsRow,
  type TripRow,
} from './rows';

/** Existing rows of one table: row id -> legacy_id. */
export type IdIndex = Map<string, string | null>;

export interface Existing {
  places: IdIndex;
  trips: IdIndex;
  exps: IdIndex;
}

export interface ImportRows {
  places: PlaceRow[];
  trips: TripRow[];
  exps: ExpRow[];
  countryMarks: CountryMarkRow[];
  regionMarks: RegionMarkRow[];
  /** Only when replacing, like the local restore: merging keeps your current settings. */
  settings: SettingsRow | null;
  /** Rows that did not exist before this import. */
  created: { places: number; trips: number; exps: number };
}

function resolver(index: IdIndex, newId: () => string) {
  const byLegacy = new Map<string, string>();
  for (const [id, leg] of index) if (leg) byLegacy.set(leg, id);
  const memo = new Map<string, { id: string; legacy: string | null; isNew: boolean }>();
  return (oldId: string) => {
    let r = memo.get(oldId);
    if (r) return r;
    if (index.has(oldId)) r = { id: oldId, legacy: index.get(oldId) ?? null, isNew: false };
    else if (byLegacy.has(oldId)) r = { id: byLegacy.get(oldId)!, legacy: oldId, isNew: false };
    else r = { id: newId(), legacy: oldId, isNew: true };
    memo.set(oldId, r);
    return r;
  };
}

export function mapBackup(
  b: Backup,
  existing: Existing,
  opts: { userId: string; replace: boolean; newId: () => string; now?: number },
): ImportRows {
  const { userId, replace, newId } = opts;
  const now = opts.now ?? Date.now();
  const resP = resolver(existing.places, newId);
  const resT = resolver(existing.trips, newId);
  const resX = resolver(existing.exps, newId);
  const created = { places: 0, trips: 0, exps: 0 };

  const docs = <T>(a: unknown): T[] =>
    Array.isArray(a) ? (a.filter((x) => x && typeof x === 'object' && (x as { id?: unknown }).id != null) as T[]) : [];

  // Places first: experiences and trips point at them.
  const placeMap = new Map<string, string>();
  const placeRows = new Map<string, PlaceRow>();
  for (const p of docs<Place>(b.places)) {
    const r = resP(String(p.id));
    placeMap.set(String(p.id), r.id);
    if (r.isNew && !placeRows.has(r.id)) created.places++;
    placeRows.set(r.id, placeToRow({ ...p, id: r.id, _t: now }, userId, r.legacy));
  }
  /** A place reference from the file: a place in this file, or a place already in the account. */
  const placeRef = (old: unknown): string | null => {
    if (old == null || old === '') return null;
    const s = String(old);
    if (placeMap.has(s)) return placeMap.get(s)!;
    if (existing.places.has(s)) return s;
    for (const [id, leg] of existing.places) if (leg === s) return id;
    return null;
  };

  const tripRows = new Map<string, TripRow>();
  for (const t of docs<Trip>(b.trips)) {
    const r = resT(String(t.id));
    if (r.isNew && !tripRows.has(r.id)) created.trips++;
    const placeIds = (t.placeIds || []).map(placeRef).filter((x): x is string => !!x);
    tripRows.set(r.id, tripToRow({ ...t, id: r.id, placeIds: [...new Set(placeIds)], _t: now }, userId, r.legacy));
  }

  const expRows = new Map<string, ExpRow>();
  for (const x of docs<Experience>(b.exps)) {
    const r = resX(String(x.id));
    if (r.isNew && !expRows.has(r.id)) created.exps++;
    expRows.set(r.id, expToRow({ ...x, id: r.id, placeId: placeRef(x.placeId) ?? '', _t: now }, userId, r.legacy));
  }

  const countryMarks: CountryMarkRow[] = [];
  const regionMarks: RegionMarkRow[] = [];
  for (const [k, v] of Object.entries(b.marks?.countries || {})) if (isStatus(v)) countryMarks.push(countryMarkRow(k, v, userId, now));
  for (const [k, v] of Object.entries(b.marks?.regions || {})) if (isStatus(v)) regionMarks.push(regionMarkRow(k, v, userId, now));

  const settings =
    replace && b.cfg ? settingsToRow({ id: 'cfg', type: 'cfg', axes: b.cfg.axes || [], currency: b.cfg.currency || '', _t: now } as Settings, userId) : null;

  return {
    places: [...placeRows.values()],
    trips: [...tripRows.values()],
    exps: [...expRows.values()],
    countryMarks,
    regionMarks,
    settings,
    created,
  };
}
