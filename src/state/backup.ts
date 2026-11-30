import { fixS, S, store } from './state';
import { legacyVisit } from './summary';
import type { AppState, Backup } from '../types';

/**
 * Backup JSON, docs/LEGACY-FORMAT.md v2: the v1 shape (places still carry tier, dates and totals,
 * as a summary of their visits, so v1 readers keep working) plus a `visits` array.
 */
export function exportData(s: AppState = S): string {
  return JSON.stringify(
    { app: 'detour', version: 2, exported: new Date().toISOString(), places: s.places, visits: s.visits, exps: s.exps, trips: s.trips, marks: s.marks, cfg: s.cfg },
    null,
    1,
  );
}

/** Parse a backup file. Returns null if it is not valid JSON or not a Wayfarer backup. */
export function parseBackup(txt: string): { backup: Backup } | { error: string } {
  let j: Backup;
  try {
    j = JSON.parse(txt);
  } catch {
    return { error: 'That file is not valid JSON' };
  }
  if (!j || !Array.isArray(j.places)) return { error: 'Not a Wayfarer backup' };
  return { backup: j };
}

/** Merge a backup into the current state, or replace everything with it. */
export function applyBackup(j: Backup, replace: boolean) {
  // v1 files: one visit per place from the place's own fields.
  const visits = Array.isArray(j.visits) ? j.visits : (j.places || []).map((p) => legacyVisit(p)).filter((v) => v !== null);
  const src = { ...j, visits };
  const mergeK = (k: 'places' | 'visits' | 'exps' | 'trips', t: 'place' | 'visit' | 'exp' | 'trip') => {
    const inc = ((src[k] || []) as { id: string }[]).map((o) => Object.assign({}, o, { type: t }));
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
  mergeK('visits', 'visit');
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
