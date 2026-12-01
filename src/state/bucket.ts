// Pure: the bucket list planner. A bucket list place is a wishlist place with no visits yet (tier 'want').

import type { Place } from '../types';

export const PRIORITIES = [
  { id: 1, label: 'Next up' },
  { id: 2, label: 'Soon' },
  { id: 3, label: 'Someday' },
] as const;

export const priorityLabel = (n: number | undefined) => PRIORITIES.find((p) => p.id === n)?.label ?? '';

export const onBucketList = (p: Place) => p.tier === 'want';

export interface BucketGroup {
  /** The target year, or 0 for "no year yet". */
  year: number;
  /** A year that has already passed. */
  overdue: boolean;
  places: Place[];
}

/** Next up first, then soon, then someday, then places without a priority; ties by name. */
const byPriority = (a: Place, b: Place) => (a.bucketPriority || 9) - (b.bucketPriority || 9) || a.name.localeCompare(b.name);

/** The list grouped by target year (soonest first, "no year yet" last), each group ordered by priority. */
export function planBucket(places: Place[], thisYear = new Date().getFullYear()): BucketGroup[] {
  const groups = new Map<number, Place[]>();
  for (const p of places.filter(onBucketList)) {
    const y = p.targetYear && p.targetYear > 0 ? p.targetYear : 0;
    groups.set(y, [...(groups.get(y) || []), p]);
  }
  return [...groups]
    .sort((a, b) => (a[0] || Infinity) - (b[0] || Infinity))
    .map(([year, ps]) => ({ year, overdue: year > 0 && year < thisYear, places: ps.slice().sort(byPriority) }));
}

export interface LanguageGroup {
  language: string;
  places: Place[];
}

/** Languages you want to learn, with the places they are for. Spelling and case are merged ("italian" = "Italian"). */
export function languageGroups(places: Place[]): LanguageGroup[] {
  const by = new Map<string, LanguageGroup>();
  for (const p of places.filter(onBucketList)) {
    const label = (p.learnLanguage || '').trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const g = by.get(key) || { language: label, places: [] };
    g.places.push(p);
    by.set(key, g);
  }
  return [...by.values()]
    .map((g) => ({ ...g, places: g.places.slice().sort(byPriority) }))
    .sort((a, b) => b.places.length - a.places.length || a.language.localeCompare(b.language));
}
