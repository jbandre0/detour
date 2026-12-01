// Pure: park territories. Every park claims the land nearest to it (a Voronoi diagram of the 63 parks, in the map's
// projected coordinates), so the whole country is covered once you have them all. Clipping to land is the
// renderer's job (canvas clip), so this only returns cells clipped to the chart's bounds.

import * as d3 from 'd3';

export type Pt = [number, number];
/** [x0, y0, x1, y1] */
export type Bounds = [number, number, number, number];

/**
 * One list of polygons per site. A site flagged in `ghost` is also placed one map-width to the left and right,
 * so land across the antimeridian (the Aleutians sit at the far right edge of a flat map) goes to the nearest
 * park in the real world, not to an eastern park that happens to be nearest on the flat chart.
 */
export function territoryCells(sites: Pt[], bounds: Bounds, wrap?: { width: number; ghost: boolean[] }): Pt[][][] {
  const all: Pt[] = sites.slice();
  const owner = sites.map((_, i) => i);
  if (wrap)
    sites.forEach((s, i) => {
      if (!wrap.ghost[i]) return;
      all.push([s[0] + wrap.width, s[1]], [s[0] - wrap.width, s[1]]);
      owner.push(i, i);
    });
  const vor = d3.Delaunay.from(all).voronoi(bounds);
  const out: Pt[][][] = sites.map(() => []);
  all.forEach((_, j) => {
    const cell = vor.cellPolygon(j);
    if (cell && cell.length > 2) out[owner[j]].push(cell.map((p) => [p[0], p[1]] as Pt));
  });
  return out;
}

/** Which site owns a point (nearest, ghosts included). For tests and hit-testing. */
export function ownerAt(sites: Pt[], x: number, y: number, wrap?: { width: number; ghost: boolean[] }): number {
  let best = -1;
  let bd = Infinity;
  const test = (sx: number, i: number, sy: number) => {
    const d = (sx - x) ** 2 + (sy - y) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  };
  sites.forEach((s, i) => {
    test(s[0], i, s[1]);
    if (wrap?.ghost[i]) {
      test(s[0] + wrap.width, i, s[1]);
      test(s[0] - wrap.width, i, s[1]);
    }
  });
  return best;
}
