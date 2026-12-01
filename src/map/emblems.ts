// Pure: how big each park emblem is on screen and which ones fit. Every emblem is drawn at every zoom; where parks
// crowd together they shrink to fit their nearest neighbour, then become a dot, so nothing overlaps.

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Emblem size in px for a zoom level (before squeezing to fit neighbours). */
export const baseSize = (k: number) => clamp(28 + 6 * Math.log2(Math.max(k, 1)), 28, 72);
/** Below this an emblem is unreadable: show a dot instead. */
export const MIN_SIZE = 16;
export const DOT_SIZE = 9;

export interface EmblemIn {
  id: string;
  /** Screen position (px). */
  x: number;
  y: number;
  /** Screen distance (px) to the nearest other park. */
  nn: number;
}
export interface EmblemOut {
  id: string;
  x: number;
  y: number;
  size: number;
  dot: boolean;
}

/** `items` are in priority order (the ones listed first win a clash). */
export function layoutEmblems(items: EmblemIn[], k: number): EmblemOut[] {
  const base = baseSize(k);
  const placed: EmblemOut[] = [];
  for (const it of items) {
    const squeezed = Math.min(base, it.nn * 0.92);
    const dot = squeezed < MIN_SIZE;
    const size = dot ? DOT_SIZE : squeezed;
    const clash = placed.some((p) => Math.abs(p.x - it.x) < (p.size + size) / 2 && Math.abs(p.y - it.y) < (p.size + size) / 2);
    if (clash && !dot) {
      // No room even squeezed: fall back to a dot rather than hiding the park.
      placed.push({ id: it.id, x: it.x, y: it.y, size: DOT_SIZE, dot: true });
      continue;
    }
    placed.push({ id: it.id, x: it.x, y: it.y, size, dot });
  }
  return placed;
}

/** Distance from each point to its nearest other point (Infinity for a lone point). */
export function nearestDistances(pts: [number, number][]): number[] {
  return pts.map((p, i) => {
    let d = Infinity;
    pts.forEach((q, j) => {
      if (i !== j) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1]));
    });
    return d;
  });
}
