import { DEFAULT_AXES } from '../constants';
import { Geo } from '../map/geo';
import type { AnyDoc, AppState, Kind } from '../types';
import { computeDerived, type Derived } from './derive';
import { LocalStore } from './localStore';
import type { Store } from './store';

const emptyMarks = (): AppState['marks'] => ({ id: 'marks', type: 'marks', countries: {}, regions: {} });

/** The whole app state. Mutated in place; call `changed()` after edits. */
export const S: AppState = {
  places: [],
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
  for (const k of ['places', 'exps', 'trips', 'marks', 'cfg'] as const) if (j[k] !== undefined) (S as unknown as Record<string, unknown>)[k] = j[k];
  fixS();
}

export function derive() {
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
  (S[kind] as AnyDoc[]) = (S[kind] as AnyDoc[]).filter((x) => x.id !== id);
  store.delete(id, kind);
  changed();
}
export function saveMarks() {
  store.put(S.marks);
  changed();
}
export function saveCfg() {
  store.put(S.cfg);
  changed();
}
