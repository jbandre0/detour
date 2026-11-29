import { fixS, S, store } from './state';
import type { AppState, Backup } from '../types';

/** Backup JSON, docs/LEGACY-FORMAT.md v1. */
export function exportData(s: AppState = S): string {
  return JSON.stringify(
    { app: 'detour', version: 1, exported: new Date().toISOString(), places: s.places, exps: s.exps, trips: s.trips, marks: s.marks, cfg: s.cfg },
    null,
    1,
  );
}

/** Parse a backup file. Returns null if it is not valid JSON or not a Detour backup. */
export function parseBackup(txt: string): { backup: Backup } | { error: string } {
  let j: Backup;
  try {
    j = JSON.parse(txt);
  } catch {
    return { error: 'That file is not valid JSON' };
  }
  if (!j || !Array.isArray(j.places)) return { error: 'Not a Detour backup' };
  return { backup: j };
}

/** Merge a backup into the current state, or replace everything with it. */
export function applyBackup(j: Backup, replace: boolean) {
  const mergeK = (k: 'places' | 'exps' | 'trips', t: 'place' | 'exp' | 'trip') => {
    const inc = ((j[k] || []) as { id: string }[]).map((o) => Object.assign({}, o, { type: t }));
    const cur = S[k] as { id: string }[];
    if (replace) {
      cur.forEach((o) => store.delete(o.id, k));
      (S[k] as unknown[]) = [];
    }
    const arr = S[k] as { id: string }[];
    inc.forEach((o) => {
      const i = arr.findIndex((x) => x.id === o.id);
      if (i >= 0) arr[i] = o;
      else arr.push(o);
      store.put(o as never, { skipMirror: true });
    });
  };
  mergeK('places', 'place');
  mergeK('exps', 'exp');
  mergeK('trips', 'trip');
  if (j.marks) {
    if (replace) {
      S.marks = { id: 'marks', type: 'marks', countries: j.marks.countries || {}, regions: j.marks.regions || {} };
    } else {
      Object.assign(S.marks.countries, j.marks.countries || {});
      Object.assign(S.marks.regions, j.marks.regions || {});
    }
    store.put(S.marks, { skipMirror: true });
  }
  if (j.cfg && replace) {
    S.cfg = Object.assign({ id: 'cfg', type: 'cfg' }, j.cfg) as AppState['cfg'];
    store.put(S.cfg, { skipMirror: true });
  }
  fixS();
  store.flush();
}
