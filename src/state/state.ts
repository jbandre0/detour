import { DEFAULT_AXES } from '../constants';
import { Geo } from '../map/geo';
import type { AnyDoc, AppState, Kind } from '../types';
import { computeDerived, type Derived } from './derive';
import { applySummaries, isWishlist, legacyVisit } from './summary';
import { LocalStore } from './localStore';
import type { Store } from './store';

const emptyMarks = (): AppState['marks'] => ({ id: 'marks', type: 'marks', countries: {}, regions: {} });

/** The whole app state. Mutated in place; call `changed()` after edits. */
export const S: AppState = {
  places: [],
  visits: [],
  exps: [],
  trips: [],
  marks: emptyMarks(),
  cfg: { id: 'cfg', type: 'cfg', axes: DEFAULT_AXES.slice(), currency: 'USD' },
};

/** Derived geography: best tier per country / region. Recomputed by `changed()`. */
export const D: Derived = { cty: {}, reg: {}, cReg: {} };

/** The active store. LocalStore until boot picks SupabaseStore for a signed-in user. */
export let store: Store = new LocalStore(() => S);
export function setStore(s: Store) {
  store = s;
}

/** Fill in anything missing after loading or importing. */
export function fixS(s: AppState = S) {
  s.places = s.places || [];
  for (const p of s.places) if (p.wishlist == null) p.wishlist = isWishlist(p);
  // Data from before visits existed (v1 local snapshot): one visit per place from its own fields.
  if (!Array.isArray(s.visits)) s.visits = s.places.map((p) => legacyVisit(p)).filter((v) => v !== null);
  s.exps = s.exps || [];
  s.trips = s.trips || [];
  s.marks = s.marks || ({} as AppState['marks']);
  s.marks.id = 'marks';
  s.marks.type = 'marks';
  s.marks.countries = s.marks.countries || {};
  s.marks.regions = s.marks.regions || {};
  s.cfg = s.cfg || ({} as AppState['cfg']);
  s.cfg.id = 'cfg';
  s.cfg.type = 'cfg';
  if (!s.cfg.axes || !s.cfg.axes.length) s.cfg.axes = DEFAULT_AXES.slice();
  s.cfg.currency = s.cfg.currency || 'USD';
}

/** Replace the in-memory state, e.g. from the stored snapshot. */
export function setState(j: Partial<AppState>) {
  // A snapshot from before visits existed: let fixS rebuild visits from the place fields.
  if (j.places !== undefined && j.visits === undefined) (S as Partial<AppState>).visits = undefined;
  for (const k of ['places', 'visits', 'exps', 'trips', 'marks', 'cfg'] as const) if (j[k] !== undefined) (S as unknown as Record<string, unknown>)[k] = j[k];
  fixS();
}

export function derive() {
  // Place status, dates and totals come from its visits.
  applySummaries(S.places, S.visits);
  Object.assign(D, computeDerived(S.places, S.marks, (k) => Geo.a1ByK.get(k)?.properties.c));
}

const listeners = new Set<() => void>();
/** Run `fn` after every state change (the map and the active tab redraw from here). */
export function onChange(fn: () => void) {
  listeners.add(fn);
}
export function changed() {
  derive();
  listeners.forEach((f) => f());
}

export const axes = () => S.cfg.axes;
export const placeById = (id: string) => S.places.find((p) => p.id === id);

export function upsert<K extends Kind>(kind: K, obj: AppState[K][number]) {
  const a = S[kind] as AnyDoc[];
  const i = a.findIndex((x) => x.id === obj.id);
  if (i >= 0) a[i] = obj;
  else a.push(obj);
  store.put(obj);
  changed();
}
export function removeItem(kind: Kind, id: string) {
  if (kind === 'places') {
    // The database cascades too; doing it here keeps the screen and Local mode right.
    for (const v of S.visits) if (v.placeId === id) store.delete(v.id, 'visits');
    S.visits = S.visits.filter((v) => v.placeId !== id);
  }
  if (kind === 'trips') for (const v of S.visits) if (v.tripId === id) v.tripId = ''; // server: on delete set null
  (S[kind] as AnyDoc[]) = (S[kind] as AnyDoc[]).filter((x) => x.id !== id);
  store.delete(id, kind);
  changed();
}
export const visitsOf = (placeId: string) => S.visits.filter((v) => v.placeId === placeId);
export function saveMarks() {
  store.put(S.marks);
  changed();
}
export function saveCfg() {
  store.put(S.cfg);
  changed();
}
