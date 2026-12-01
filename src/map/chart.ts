// Pure helpers for the chart-style map (no DOM, unit tested).

/** Chart extent: Mercator from 84°N down to 72°S, which keeps a narrow strip of Antarctica. */
export const LAT_N = 84;
export const LAT_S = -72;

/**
 * Deepest zoom. The static chart draws zoom-1 outlines under a scale of up to this, so coordinates reach ~10^6 device
 * px; fills were checked clean in Chrome at 800 (Liechtenstein's 11 communes fill the screen). The border data is
 * quantized to ~0.5 km, so going far beyond this only shows its steps. If a browser ever misdraws at depth, lower
 * this first. Used by the zoom behaviour and by zoomTo.
 */
export const MAX_ZOOM = 800;

/**
 * The same on-screen detail on every screen: the chart is narrower on a phone, so it can zoom deeper. MAX_ZOOM is for the
 * reference width (`pk` = projection scale in px per radian at zoom 1, ~138 for a 950 px wide chart); the cap is raised in
 * proportion for smaller charts (device px stay about as large as the tested desktop case) and never goes past 2000.
 */
export const maxZoom = (pk: number) => Math.min(2000, Math.max(MAX_ZOOM, Math.round((MAX_ZOOM * 138) / Math.max(pk, 1))));

/** Mercator y (radians-scale, north positive) for a latitude in degrees. */
export const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/**
 * Scale and translate so the whole chart (360° wide, LAT_S..LAT_N tall) fits in a box.
 * Returns d3.geoMercator settings plus the neatline rectangle in projected pixels.
 */
export function fitChart(box: { x: number; y: number; w: number; h: number }) {
  const mN = mercY(LAT_N);
  const mS = mercY(LAT_S);
  const k = Math.min(box.w / (2 * Math.PI), box.h / (mN - mS));
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const ty = cy + (k * (mN + mS)) / 2; // d3: y = ty - k * mercY(lat)
  return {
    scale: k,
    translate: [cx, ty] as [number, number],
    neat: { x0: cx - k * Math.PI, x1: cx + k * Math.PI, y0: ty - k * mN, y1: ty - k * mS },
  };
}

/**
 * Where a country's name is centred (lon, lat) when Natural Earth's label point is a poor spot.
 * Russia's is in the far west (44.7E, over the Baltic and Finland), so its long name spilled over its
 * neighbours: it is centred in Siberia instead, over the bulk of the country.
 */
export const LABEL_AT: Record<string, [number, number]> = { RUS: [96, 62] };

/** Watercolour tints (fill, pooled edge), from Alamasim. */
export const TINTS: [string, string][] = [
  ['#f2a89f', '#c4584f'],
  ['#b9d38b', '#6c9a45'],
  ['#f5dd7e', '#c9a02f'],
  ['#9fd0d3', '#4a8f96'],
  ['#f2b27a', '#c2772f'],
  ['#d2b6df', '#8d62a6'],
];

/** Small stable hash for picking colours / animation phases. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Colour a graph so that neighbours never share a colour (when k colours allow it).
 * Most-connected first; among the free colours, the least used so far (ties by `seed`),
 * so the palette stays balanced instead of piling onto colour 0.
 */
export function colorGraph(neighbors: readonly (readonly number[])[], k: number, seed: (i: number) => number): number[] {
  const n = neighbors.length;
  const color = new Array<number>(n).fill(-1);
  const used = new Array<number>(k).fill(0);
  const order = [...Array(n).keys()].sort((a, b) => neighbors[b].length - neighbors[a].length || seed(a) - seed(b));
  for (const i of order) {
    const taken = new Set(neighbors[i].map((j) => color[j]).filter((c) => c >= 0));
    let best = -1;
    for (let c = 0; c < k; c++) {
      if (taken.has(c)) continue;
      if (best < 0 || used[c] < used[best] || (used[c] === used[best] && (seed(i) + c) % k < (seed(i) + best) % k)) best = c;
    }
    if (best < 0) best = seed(i) % k; // more than k neighbours all different: unavoidable clash
    color[i] = best;
    used[best]++;
  }
  return color;
}

/**
 * Principal axis of a point cloud: angle (radians, kept within ±90°), length along it, and
 * aspect ratio. Long thin countries (Chile, Norway, Sweden) get their name set along it.
 */
export function principalAxis(pts: readonly [number, number][]) {
  const n = pts.length;
  if (n < 3) return { angle: 0, major: 0, minor: 0, aspect: 1 };
  let mx = 0;
  let my = 0;
  for (const [x, y] of pts) {
    mx += x;
    my += y;
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  let lo = Infinity;
  let hi = -Infinity;
  let lo2 = Infinity;
  let hi2 = -Infinity;
  for (const [x, y] of pts) {
    const u = (x - mx) * c + (y - my) * s;
    const v = -(x - mx) * s + (y - my) * c;
    lo = Math.min(lo, u);
    hi = Math.max(hi, u);
    lo2 = Math.min(lo2, v);
    hi2 = Math.max(hi2, v);
  }
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle < -Math.PI / 2) angle += Math.PI;
  const major = hi - lo;
  const minor = Math.max(1e-9, hi2 - lo2);
  return { angle, major, minor, aspect: major / minor };
}

/** "20°W", "0°", "45°N"... for the degree scale on the neatline. */
export const degLabel = (v: number, axis: 'lon' | 'lat') =>
  Math.abs(v) + '°' + (v === 0 ? '' : axis === 'lon' ? (v < 0 ? 'W' : 'E') : v < 0 ? 'S' : 'N');

/** Seeded random numbers, so ships and paper spots land in the same place every time. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0;
    s ^= s >>> 13;
    return (s >>> 0) / 4294967296;
  };
}
