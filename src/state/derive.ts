import { RANK } from '../constants';
import type { Marks, Place, Status } from '../types';

export interface Agg {
  rank: number;
  want: boolean;
}
export interface Derived {
  /** Best tier per country (ADM0_A3). */
  cty: Record<string, Agg>;
  /** Best tier per region key. */
  reg: Record<string, Agg>;
  /** Count of visited regions per country. */
  cReg: Record<string, number>;
}

/**
 * Best tier per country and per region, from places plus manual marks.
 * `regionCountry` maps a region key to its country code (undefined if unknown).
 */
export function computeDerived(
  places: Pick<Place, 'regionKey' | 'country' | 'tier'>[],
  marks: Pick<Marks, 'countries' | 'regions'>,
  regionCountry: (key: string) => string | undefined,
): Derived {
  const reg: Record<string, Agg> = {};
  const cty: Record<string, Agg> = {};
  const cReg: Record<string, number> = {};
  const bump = (m: Record<string, Agg>, key: string | undefined, tier: Status | '' | undefined) => {
    if (!key || !tier) return;
    const cur = m[key] || (m[key] = { rank: 0, want: false });
    if (tier === 'want') cur.want = true;
    else cur.rank = Math.max(cur.rank, RANK[tier] || 0);
  };
  places.forEach((p) => {
    bump(reg, p.regionKey, p.tier);
    bump(cty, p.country, p.tier);
  });
  Object.keys(marks.regions).forEach((k) => {
    const t = marks.regions[k];
    bump(reg, k, t);
    const c = regionCountry(k);
    if (c !== undefined) bump(cty, c, t);
  });
  Object.keys(marks.countries).forEach((c) => bump(cty, c, marks.countries[c]));
  Object.keys(reg).forEach((k) => {
    if (reg[k].rank > 0) {
      const c = regionCountry(k);
      if (c !== undefined) cReg[c] = (cReg[c] || 0) + 1;
    }
  });
  return { cty, reg, cReg };
}
