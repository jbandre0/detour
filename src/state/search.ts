// Pure helpers for Phase 3b: list reordering, tag filtering, search across everything.

import type { AppState, Experience, Place, Trip } from '../types';

/** Move the item at `from` to index `to` (both clamped). Returns a new array. */
export function moveItem<T>(arr: readonly T[], from: number, to: number): T[] {
  const a = arr.slice();
  if (from < 0 || from >= a.length) return a;
  const t = Math.max(0, Math.min(a.length - 1, to));
  const [x] = a.splice(from, 1);
  a.splice(t, 0, x);
  return a;
}

/** Tags in use on these items, most common first (ties A to Z). */
export function tagCounts(items: readonly { tags?: string[] }[]): [string, number][] {
  const c = new Map<string, number>();
  for (const o of items) for (const t of o.tags || []) c.set(t, (c.get(t) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Items that have ALL of the selected tags (case-insensitive). No selection = everything. */
export function hasAllTags<T extends { tags?: string[] }>(items: readonly T[], selected: ReadonlySet<string>): T[] {
  if (!selected.size) return items.slice();
  const want = [...selected].map((t) => t.toLowerCase());
  return items.filter((o) => {
    const have = new Set((o.tags || []).map((t) => t.toLowerCase()));
    return want.every((t) => have.has(t));
  });
}

export type Hit =
  | { kind: 'place'; item: Place; score: number }
  | { kind: 'exp'; item: Experience; score: number }
  | { kind: 'trip'; item: Trip; score: number };

/** Lowercase, accents removed, so "malmo" finds "Malmö". */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Score one item: every word of the query must appear somewhere. Title matches rank highest,
 * then a title that starts with the query, then matches only in the other fields.
 */
function score(q: string, words: string[], title: string, rest: string): number {
  const t = fold(title);
  const all = t + ' ' + fold(rest);
  if (!words.every((w) => all.includes(w))) return 0;
  let s = 1;
  if (words.every((w) => t.includes(w))) s += 2;
  if (t.startsWith(q)) s += 2;
  if (t === q) s += 2;
  return s;
}

/**
 * Search places, experiences and trips. `countryName` turns ADM0_A3 into a name so "sweden" works.
 * Results are grouped by kind, best match first, at most `limit` per kind.
 */
export function searchAll(
  s: Pick<AppState, 'places' | 'exps' | 'trips'>,
  query: string,
  countryName: (code: string) => string = (c) => c,
  limit = 8,
): { places: Hit[]; exps: Hit[]; trips: Hit[] } {
  const q = fold(query.trim());
  const words = q.split(/\s+/).filter(Boolean);
  if (!words.length) return { places: [], exps: [], trips: [] };
  const top = <H extends Hit>(hits: H[]) => hits.filter((h) => h.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
  return {
    places: top(
      s.places.map((p): Hit => ({
        kind: 'place',
        item: p,
        score: score(q, words, p.name, [p.regionName, countryName(p.country), p.notes, (p.tags || []).join(' ')].join(' ')),
      })),
    ),
    exps: top(
      s.exps.map((x): Hit => ({
        kind: 'exp',
        item: x,
        score: score(q, words, x.title, [x.cat, x.score, x.notes, (x.tags || []).join(' ')].join(' ')),
      })),
    ),
    trips: top(
      s.trips.map((t): Hit => ({
        kind: 'trip',
        item: t,
        score: score(q, words, t.name, [t.notes, t.words, t.transport, (t.languages || []).join(' ')].join(' ')),
      })),
    ),
  };
}
