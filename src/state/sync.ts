// Pure sync rules for SupabaseStore. No I/O here so they can be unit tested.
//
// Last write wins, with local edits protected:
// - The server keeps the newest updated_at per row (detour_touch() skips older updates).
// - When a fetch comes back, a key the user touched locally since that fetch started, or that is
//   still waiting in the outbox, keeps its local state (doc, or absence if deleted). Everything
//   else takes the server's state. A fetch that started before a write was confirmed is a stale
//   echo; this rule ignores it for exactly the keys it could be stale about.

import type { Marks, Status } from '../types';

export interface Protect {
  /** Keys still waiting in the outbox (put or delete not yet confirmed). */
  pending: ReadonlySet<string>;
  /** Last local edit time per key (ms). */
  touched: ReadonlyMap<string, number>;
  /** When the fetch whose result is being merged was started (ms). */
  fetchStartedAt: number;
}

export function isProtected(key: string, p: Protect): boolean {
  if (p.pending.has(key)) return true;
  const t = p.touched.get(key);
  return t != null && t >= p.fetchStartedAt;
}

/**
 * Merge a server snapshot of one collection into the local one.
 * `keyOf` maps an id to its protect key (e.g. "places:<id>").
 * Server order is kept; local-only protected docs (new, not yet confirmed) are appended.
 */
export function mergeDocs<T extends { id: string }>(
  local: readonly T[],
  remote: readonly T[],
  keyOf: (id: string) => string,
  p: Protect,
): T[] {
  const localById = new Map(local.map((d) => [d.id, d]));
  const out: T[] = [];
  const seen = new Set<string>();
  for (const r of remote) {
    seen.add(r.id);
    if (isProtected(keyOf(r.id), p)) {
      const l = localById.get(r.id);
      if (l) out.push(l); // keep the local edit
      // else: deleted locally, the delete wins
    } else out.push(r);
  }
  for (const l of local) if (!seen.has(l.id) && isProtected(keyOf(l.id), p)) out.push(l);
  return out;
}

/** Same rule for a key -> value record (map marks). */
export function mergeRecord<V>(
  local: Readonly<Record<string, V>>,
  remote: Readonly<Record<string, V>>,
  keyOf: (k: string) => string,
  p: Protect,
): Record<string, V> {
  const out: Record<string, V> = {};
  for (const k of Object.keys(remote)) {
    if (isProtected(keyOf(k), p)) {
      if (k in local) out[k] = local[k];
    } else out[k] = remote[k];
  }
  for (const k of Object.keys(local)) if (!(k in remote) && isProtected(keyOf(k), p)) out[k] = local[k];
  return out;
}

export interface MarksDiff {
  put: [string, Status][];
  del: string[];
}

/** What changed between two mark records. */
export function diffRecord(prev: Readonly<Record<string, Status>>, next: Readonly<Record<string, Status>>): MarksDiff {
  const put: [string, Status][] = [];
  const del: string[] = [];
  for (const [k, v] of Object.entries(next)) if (prev[k] !== v) put.push([k, v]);
  for (const k of Object.keys(prev)) if (!(k in next)) del.push(k);
  return { put, del };
}

export const copyMarks = (m: Marks): Marks => ({
  id: 'marks',
  type: 'marks',
  countries: { ...m.countries },
  regions: { ...m.regions },
});

/** Protect keys used by the store and the merge. */
export const key = {
  doc: (kind: 'places' | 'visits' | 'trips' | 'exps', id: string) => kind + ':' + id,
  cfg: 'cfg',
  country: (code: string) => 'mc:' + code,
  region: (k: string) => 'mr:' + k,
};
