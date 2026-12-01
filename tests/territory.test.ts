import { describe, expect, it } from 'vitest';
import { ownerAt, territoryCells, type Pt } from '../src/map/territory';

const area = (poly: Pt[]) => {
  let a = 0;
  for (let i = 0; i < poly.length - 1; i++) a += poly[i][0] * poly[i + 1][1] - poly[i + 1][0] * poly[i][1];
  return Math.abs(a / 2);
};
const inside = (poly: Pt[], x: number, y: number) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

describe('territoryCells', () => {
  const bounds: [number, number, number, number] = [0, 0, 100, 60];
  const sites: Pt[] = [[20, 20], [70, 15], [50, 45], [90, 50]];

  it('gives every site a cell holding the site, and the cells fill the chart exactly', () => {
    const cells = territoryCells(sites, bounds);
    expect(cells).toHaveLength(4);
    cells.forEach((polys, i) => {
      expect(polys).toHaveLength(1);
      expect(inside(polys[0], sites[i][0], sites[i][1])).toBe(true);
    });
    const total = cells.reduce((a, polys) => a + polys.reduce((b, p) => b + area(p), 0), 0);
    expect(total).toBeCloseTo(100 * 60, 3);
  });

  it('puts a point in the cell of its nearest site', () => {
    const cells = territoryCells(sites, bounds);
    for (const [x, y] of [[5, 5], [60, 10], [45, 55], [99, 59], [30, 30]] as Pt[]) {
      const o = ownerAt(sites, x, y);
      expect(inside(cells[o][0], x, y)).toBe(true);
    }
  });

  it('with one site only, it owns everything', () => {
    const [c] = territoryCells([[10, 10]], bounds);
    expect(area(c[0])).toBeCloseTo(6000, 3);
  });

  it('a ghosted site also claims land across the edge it is next to', () => {
    const width = 100;
    // A site at the far left and one in the middle. Without ghosts the far right belongs to the middle site;
    // with a ghost of the left site (one map width over) the far right is nearer the left site.
    const s: Pt[] = [[2, 30], [50, 30]];
    const plain = territoryCells(s, bounds);
    expect(inside(plain[0][0], 98, 30)).toBe(false);
    expect(inside(plain[1][0], 98, 30)).toBe(true);
    const wrapped = territoryCells(s, bounds, { width, ghost: [true, false] });
    expect(wrapped[0].some((p) => inside(p, 98, 30))).toBe(true);
    expect(wrapped[1].some((p) => inside(p, 98, 30))).toBe(false);
    expect(ownerAt(s, 98, 30, { width, ghost: [true, false] })).toBe(0);
    // still covers the chart exactly once
    const total = wrapped.reduce((a, polys) => a + polys.reduce((b, p) => b + area(p), 0), 0);
    expect(total).toBeCloseTo(6000, 3);
  });
});
