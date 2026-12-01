// The chart: everything that does not move, drawn once per view onto the static canvas.
// While you pan or zoom, the static canvas is only CSS-transformed; it is redrawn ~140 ms after
// the gesture settles. Moving things (flags, ships, hover, selection, frame) live in fx.ts.

import * as d3 from 'd3';
import { RANK } from '../constants';
import { D } from '../state/state';
import { $ } from '../utils/dom';
import { degLabel, fitChart, LABEL_AT, LAT_N, LAT_S, maxZoom, mercY, principalAxis, TINTS } from './chart';
import { buildPaper, INK, paper } from './decor';
import { Geo, type GFeature } from './geo';
import { M } from './mapState';
import { buildTerritories, drawTerritories } from './parkLayer';

const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Watercolour for "My travels" (fill, pooled edge), tuned to the app's tier greens. */
const TIER_TINT: Record<string, [string, string]> = {
  layover: ['#d3e6d6', '#86b59a'],
  day: ['#b2d9c4', '#57a283'],
  stay: ['#86c0aa', '#2f8068'],
  live: ['#5c9d8c', '#1d5e50'],
  want: ['#f5dd7e', '#c9a02f'],
  partial: ['#ebe1bf', '#b9a874'],
};
const TIER_BY_RANK = ['', 'layover', 'day', 'stay', 'live'];

/** Compass roses in open sea (lon, lat). */
export const ROSES: [number, number][] = [[-43, 17], [-142, -12], [78, -30]];
/** Sea names: text, lon, lat, rotation (deg), size factor (as in Alamasim). */
const SEAS: [string, number, number, number, number][] = [
  ['NORTH ATLANTIC OCEAN', -40, 38, -6, 0.05], ['SOUTH ATLANTIC OCEAN', -15, -26, -8, 0.042], ['NORTH PACIFIC OCEAN', -150, 30, 0, 0.05],
  ['SOUTH PACIFIC OCEAN', -118, -34, 0, 0.05], ['INDIAN OCEAN', 80, -14, 0, 0.05], ['ARCTIC OCEAN', -142, 76, 0, 0.034], ['SOUTHERN OCEAN', 55, -55, 0, 0.04],
  ['MEDITERRANEAN SEA', 17, 34.6, 0, 0.015], ['CARIBBEAN SEA', -75.5, 14.7, 0, 0.016], ['GULF OF MEXICO', -90, 25, 0, 0.014], ['NORTH SEA', 3, 56, 0, 0.012],
  ['BLACK SEA', 34, 43.3, 0, 0.01], ['ARABIAN SEA', 64, 15, 0, 0.018], ['BAY OF BENGAL', 88, 14, 0, 0.016], ['SOUTH CHINA SEA', 114, 12, -20, 0.014],
  ['SEA OF JAPAN', 134, 40, -50, 0.009], ['RED SEA', 38.5, 20.5, -52, 0.007], ['HUDSON BAY', -85, 60, 0, 0.014], ['NORWEGIAN SEA', 3, 68.5, 0, 0.014],
  ['TASMAN SEA', 160, -38, 0, 0.015], ['CORAL SEA', 154, -16, 0, 0.012], ['LABRADOR SEA', -52, 58, -20, 0.012], ['GULF OF GUINEA', 3, 3, 0, 0.01],
  ['BERING SEA', -178, 59, 0, 0.012], ['SEA OF OKHOTSK', 150, 55, 0, 0.011], ['BARENTS SEA', 40, 74.5, 0, 0.011], ['BAY OF BISCAY', -5, 45.5, 0, 0.006],
  ['GULF OF ALASKA', -145, 56, 0, 0.011], ['TIMOR SEA', 127, -12, 0, 0.007],
];

let hatch: CanvasPattern | null = null;
/** Set by index.ts: re-seed ships etc. after the projection changes. */
export const hooks = { afterResize: () => {} };

/** Projected (zoom 1) position of a lon/lat. */
export const P = (lon: number, lat: number) => M.proj!([lon, lat]) as [number, number];

type Bounds = [[number, number], [number, number]];
type UnitShape = { p: Path2D; b: Bounds; bm?: Bounds; c?: [number, number] };
type UnitCache = Map<GFeature, UnitShape> & { coast?: Path2D | null; borders?: Path2D | null; inner?: Path2D | null };
let unitCache: UnitCache | null = null;

/** Every shape projected once at scale 1, translate 0, clipped to the unit neatline (see resize). */
function unit() {
  if (unitCache) return unitCache;
  // The neatline at scale 1, translate 0 (d3: y = -mercY(lat)).
  const proj = d3.geoMercator().scale(1).translate([0, 0]).precision(0)
    .clipExtent([[-Math.PI, -mercY(LAT_N)], [Math.PI, -mercY(LAT_S)]]);
  const gp = d3.geoPath(proj);
  const path2d = (g: d3.GeoPermissibleObjects) => {
    const p = new Path2D();
    d3.geoPath(proj, p as unknown as CanvasRenderingContext2D)(g);
    return p;
  };
  const cache: UnitCache = new Map();
  for (const f0 of [...Geo.a0, ...Geo.a1]) {
    const s: UnitShape = { p: path2d(f0), b: gp.bounds(f0) };
    if (f0._main) {
      s.bm = gp.bounds(f0._main);
      s.c = gp.centroid(f0._main);
    }
    cache.set(f0, s);
  }
  cache.coast = Geo.coast ? path2d(Geo.coast) : null;
  cache.borders = Geo.borders ? path2d(Geo.borders) : null;
  cache.inner = Geo.inner ? path2d(Geo.inner) : null;
  return (unitCache = cache);
}

export function resize() {
  if (!Geo.ready) return;
  const box = $('#mapbox');
  const W = box.clientWidth;
  const H = box.clientHeight;
  if (W < 50 || H < 50) return;
  M.W = W;
  M.H = H;
  M.dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (const id of ['#map', '#fx']) {
    const cv = $<HTMLCanvasElement>(id);
    cv.width = Math.round(W * M.dpr);
    cv.height = Math.round(H * M.dpr);
  }
  const narrow = W < 720;
  const f = fitChart({ x: narrow ? 22 : 40, y: narrow ? 30 : 44, w: W - (narrow ? 44 : 80), h: H - (narrow ? 60 : 92) });
  M.pk = f.scale;
  M.neat = f.neat;
  // precision(0): no adaptive resampling. The borders are dense (Alamasim detail), so it adds nothing.
  M.proj = d3.geoMercator().scale(f.scale).translate(f.translate).precision(0).clipExtent([[f.neat.x0, f.neat.y0], [f.neat.x1, f.neat.y1]]);
  // Shapes are projected once at unit scale (unit()), then only scaled + shifted per resize: Mercator
  // at a new size is the same picture times k plus a translation. Projecting ~330k points on every
  // resize took ~0.5 s. Path2D objects live in zoom-1 projected coordinates (hit-testing uses them too).
  const U = unit();
  const k = f.scale;
  const [tx, ty] = f.translate;
  const m = new DOMMatrix([k, 0, 0, k, tx, ty]);
  const scaled = (u: Path2D) => {
    const p = new Path2D();
    p.addPath(u, m);
    return p;
  };
  const bx = (b: Bounds): Bounds => [[k * b[0][0] + tx, k * b[0][1] + ty], [k * b[1][0] + tx, k * b[1][1] + ty]];
  const land = new Path2D();
  for (const f0 of [...Geo.a0, ...Geo.a1]) {
    const u = U.get(f0)!;
    f0._p = scaled(u.p);
    f0._b = bx(u.b);
    if (u.bm) {
      f0._bm = bx(u.bm);
      f0._c = [k * u.c![0] + tx, k * u.c![1] + ty];
    }
  }
  for (const c of Geo.a0) land.addPath(c._p!);
  M.paths = {
    coast: U.coast ? scaled(U.coast) : null,
    borders: U.borders ? scaled(U.borders) : null,
    inner: U.inner ? scaled(U.inner) : null,
    land,
  };
  // Country label anchors: Natural Earth's label point, set along the long axis of the main shape.
  for (const c of Geo.a0) {
    if (!c._main || !c._bm) continue;
    const g = c._main.geometry as GeoJSON.Polygon;
    const ring = g.coordinates[0] || [];
    const step = Math.max(1, Math.floor(ring.length / 300));
    const pts: [number, number][] = [];
    for (let i = 0; i < ring.length; i += step) {
      const q = M.proj(ring[i] as [number, number]);
      if (q && isFinite(q[0]) && isFinite(q[1])) pts.push(q as [number, number]);
    }
    const ax = principalAxis(pts);
    const lab = LABEL_AT[c.properties.c] ?? Geo.atlas[c.properties.c]?.lab;
    const lp = lab ? M.proj(lab) : null;
    const nl = M.neat;
    const inChart = (q: [number, number] | null) => !!q && q[1] > nl.y0 + 4 && q[1] < nl.y1 - 4;
    const inside = inChart(lp as [number, number] | null) && lp![0] >= c._bm[0][0] && lp![0] <= c._bm[1][0] && lp![1] >= c._bm[0][1] && lp![1] <= c._bm[1][1];
    const [x, y] = inside ? lp! : c._c!;
    // Shapes cut by the chart edge (Antarctica) are labelled within what is visible.
    const height = c._bm[1][1] - c._bm[0][1];
    c._lab = { x, y, angle: ax.angle, major: Math.min(ax.major, c._bm[1][0] - c._bm[0][0] + height), width: c._bm[1][0] - c._bm[0][0], aspect: height > 0 ? ax.aspect : 1, height } as GFeature['_lab'];
  }
  buildTerritories();
  M.zoom!.scaleExtent([1, maxZoom(f.scale)]).extent([[0, 0], [W, H]]).translateExtent([[f.neat.x0 - 60, f.neat.y0 - 60], [f.neat.x1 + 60, f.neat.y1 + 60]]);
  buildPaper(W, H, M.dpr);
  hooks.afterResize();
  if (!M.moved) frameStart();
  renderStatic();
}

/**
 * Opening view. On a tall phone screen the whole world is a thin strip, so start zoomed in to
 * fill the height, centred on where you have been (Europe if nowhere yet).
 */
function frameStart() {
  const nl = M.neat;
  const chartH = nl.y1 - nl.y0;
  const k0 = Math.min(4, (M.H * 0.78) / chartH);
  const sel = d3.select($('#mapbox') as unknown as HTMLCanvasElement);
  if (k0 < 1.3) {
    // Wide enough for the whole world (e.g. a phone turned sideways): show all of it.
    if (M.t.k !== 1 || M.t.x || M.t.y) sel.call(M.zoom!.transform, d3.zoomIdentity);
    M.moved = false;
    return;
  }
  const pts = Geo.a0.filter((f) => (D.cty[f.properties.c]?.rank || 0) > 0 && f._lab).map((f) => [f._lab!.x, f._lab!.y]);
  const [cx, cy] = pts.length ? [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length] : P(15, 45);
  const T = d3.zoomIdentity.translate(M.W / 2 - cx * k0, M.H / 2 - cy * k0).scale(k0);
  sel.call(M.zoom!.transform, T);
  M.moved = false;
}

// ---- gesture handling ------------------------------------------------------------------------------

let staticTimer: ReturnType<typeof setTimeout> | undefined;
/** Called on every zoom/pan event: slide the cached chart, redraw it properly once things settle. */
export function gesture() {
  const t = M.t;
  const st = M.st;
  const sc = t.k / st.k;
  const cv = $<HTMLCanvasElement>('#map');
  cv.style.transform = `translate(${t.x - sc * st.x}px,${t.y - sc * st.y}px) scale(${sc})`;
  clearTimeout(staticTimer);
  staticTimer = setTimeout(renderStatic, 140);
}

/** Redraw the chart now (data, mode or size changed). */
export function draw() {
  clearTimeout(staticTimer);
  renderStatic();
}
/** Hover/selection only: the animated layer picks it up on its next frame. */
export function sched() {}

// ---- the static chart --------------------------------------------------------------------------------

function renderStatic() {
  const ctx = M.ctx;
  if (!ctx || !M.proj || !Geo.ready || !M.W) return;
  const { W, H, dpr } = M;
  const t = M.t;
  M.st = t;
  const k = t.k;
  const s = M.pk * k; // px per radian
  const world = () => ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * t.x, dpr * t.y);
  const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sx = (x: number) => t.x + x * k;
  const sy = (y: number) => t.y + y * k;
  const nl = M.neat;
  const rx0 = sx(nl.x0);
  const rx1 = sx(nl.x1);
  const ry0 = sy(nl.y0);
  const ry1 = sy(nl.y1);
  const vis = (f: GFeature) => {
    const b = f._b!;
    return sx(b[1][0]) >= 0 && sx(b[0][0]) <= W && sy(b[1][1]) >= 0 && sy(b[0][1]) <= H;
  };

  screen();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(paper.cv, 0, 0, W, H);

  // Sea wash, graticule, tropics and rhumb lines, inside the neatline.
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx0, ry0, rx1 - rx0, ry1 - ry0);
  ctx.clip();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = 'rgba(160,196,198,.20)';
  ctx.fillRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
  ctx.globalCompositeOperation = 'source-over';
  const step = k < 2 ? 15 : k < 5 ? 5 : k < 14 ? 2 : 1;
  ctx.lineWidth = 0.8;
  for (let lo = -180; lo <= 180; lo += step) {
    const gx = sx(P(lo, 0)[0]);
    if (gx < -4 || gx > W + 4) continue;
    ctx.strokeStyle = 'rgba(70,50,28,' + (lo % 30 === 0 ? 0.22 : 0.12) + ')';
    ctx.beginPath();
    ctx.moveTo(gx, ry0);
    ctx.lineTo(gx, ry1);
    ctx.stroke();
  }
  for (let la = -75; la <= 84; la += step) {
    if (la < -72) continue;
    const gy = sy(P(0, la)[1]);
    if (gy < -4 || gy > H + 4) continue;
    ctx.strokeStyle = 'rgba(70,50,28,' + (la % 30 === 0 ? 0.22 : 0.12) + ')';
    ctx.beginPath();
    ctx.moveTo(rx0, gy);
    ctx.lineTo(rx1, gy);
    ctx.stroke();
  }
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = 'rgba(120,50,30,.4)';
  for (const l of [0, 23.44, -23.44]) {
    const yy = sy(P(0, l)[1]);
    ctx.beginPath();
    ctx.moveTo(rx0, yy);
    ctx.lineTo(rx1, yy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const [lon, lat] of ROSES) {
    const [px, py] = P(lon, lat);
    const cx = sx(px);
    const cy = sy(py);
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32;
      ctx.strokeStyle = 'rgba(60,40,20,' + (i % 4 === 0 ? 0.2 : i % 2 === 0 ? 0.13 : 0.08) + ')';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 5000, cy + Math.sin(a) * 5000);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Coastal ripples in the sea.
  const { coast, borders, inner, land } = M.paths;
  ctx.save();
  world();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (coast)
    for (const [wd, a] of [[30, 0.05], [20, 0.06], [12, 0.07], [6, 0.09]]) {
      ctx.strokeStyle = 'rgba(70,108,116,' + a + ')';
      ctx.lineWidth = wd / k;
      ctx.stroke(coast);
    }
  ctx.restore();

  // Land itself stays clean parchment.
  if (land) {
    ctx.save();
    world();
    ctx.clip(land, 'evenodd');
    screen();
    ctx.drawImage(paper.cv, 0, 0, W, H);
    ctx.restore();
  }

  // Watercolour.
  const V = M.view;
  const travels = V.color === 'travels';
  const showTier = (rank: number) => rank > 0 && V.tiers.has(TIER_BY_RANK[rank] as never);
  const wash: [GFeature, [string, string], number][] = []; // feature, tint, alpha
  // National Parks mode: clean parchment, so the territories are the only colour on the land.
  if (V.parks) {
    /* no country or region wash */
  } else if (!travels) {
    for (const f of Geo.a0) if (vis(f)) wash.push([f, TINTS[Geo.tint.get(f.properties.c) ?? 0], 0.8]);
  } else {
    for (const f of Geo.a0) {
      if (!vis(f)) continue;
      const st = D.cty[f.properties.c];
      if (!st) continue;
      if (V.mode === 'countries') {
        if (showTier(st.rank)) wash.push([f, TIER_TINT[TIER_BY_RANK[st.rank]], 0.85]);
        else if (!st.rank && st.want && V.tiers.has('want')) wash.push([f, TIER_TINT.want, 0.7]);
      } else if (st.rank > 0) wash.push([f, TIER_TINT.partial, 0.75]);
      else if (st.want && V.tiers.has('want')) wash.push([f, TIER_TINT.want, 0.55]);
    }
    if (V.mode === 'regions')
      for (const key in D.reg) {
        const st = D.reg[key];
        const tint = showTier(st.rank) ? TIER_TINT[TIER_BY_RANK[st.rank]] : !st.rank && st.want && V.tiers.has('want') ? TIER_TINT.want : null;
        if (!tint) continue;
        for (const g of Geo.a1ByC.get(Geo.a1ByK.get(key)?.properties.c || '') || [])
          if (g.properties.k === key && g._p && vis(g)) wash.push([g, tint, 0.85]);
      }
  }
  ctx.save();
  world();
  ctx.globalCompositeOperation = 'multiply';
  for (const [f, tint, a] of wash) {
    ctx.globalAlpha = a;
    ctx.fillStyle = tint[0];
    ctx.fill(f._p!, 'evenodd');
  }
  ctx.restore();
  // Pigment pooled along each painted edge.
  ctx.save();
  world();
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'multiply';
  for (const [f, tint] of wash) {
    ctx.save();
    ctx.clip(f._p!, 'evenodd');
    ctx.strokeStyle = tint[1];
    for (const [a, wd] of [[0.2, 18], [0.28, 9], [0.4, 3.2]]) {
      ctx.globalAlpha = a;
      ctx.lineWidth = wd / k;
      ctx.stroke(f._p!);
    }
    ctx.restore();
  }
  ctx.restore();

  // Atlas mode: places you have been get a gilded edge, and visited regions are hatched up close.
  if (!travels && !V.parks) {
    ctx.save();
    world();
    ctx.lineJoin = 'round';
    for (const f of Geo.a0) {
      const st = D.cty[f.properties.c];
      if (!st || !st.rank || !vis(f) || !showTier(st.rank)) continue;
      ctx.save();
      ctx.clip(f._p!, 'evenodd');
      ctx.strokeStyle = 'rgba(214,170,60,.55)';
      ctx.lineWidth = 9 / k;
      ctx.stroke(f._p!);
      ctx.restore();
    }
    if (V.mode === 'regions' && k >= 2.2) {
      if (!hatch) {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const g = c.getContext('2d')!;
        g.strokeStyle = 'rgba(46,34,23,.42)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-2, 10);
        g.lineTo(10, -2);
        g.moveTo(-2, 2);
        g.lineTo(2, -2);
        g.moveTo(6, 10);
        g.lineTo(10, 6);
        g.stroke();
        hatch = ctx.createPattern(c, 'repeat');
      }
      if (hatch) {
        hatch.setTransform(new DOMMatrix().scale(1 / k));
        ctx.fillStyle = hatch;
        for (const key in D.reg) {
          if (!showTier(D.reg[key].rank)) continue;
          for (const g of Geo.a1ByC.get(Geo.a1ByK.get(key)?.properties.c || '') || []) if (g.properties.k === key && g._p && vis(g)) ctx.fill(g._p, 'evenodd');
        }
      }
    }
    ctx.restore();
  }

  // National Parks mode: territories (visited ones washed in), under the ink.
  drawTerritories(ctx, k, world);

  // Ink: dotted region borders up close, dash-dot country borders, solid coastline.
  ctx.save();
  world();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (inner && k > 2) {
    ctx.globalAlpha = clamp((k - 2) / 2, 0, 1) * 0.7;
    ctx.strokeStyle = '#5b4630';
    ctx.lineWidth = 0.8 / k;
    ctx.setLineDash([2.5 / k, 3 / k]);
    ctx.stroke(inner);
    ctx.setLineDash([]);
  }
  if (borders) {
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#3b2a1a';
    ctx.lineWidth = 1.25 / k;
    ctx.setLineDash([6 / k, 2.6 / k, 1.4 / k, 2.6 / k]);
    ctx.stroke(borders);
    ctx.setLineDash([]);
  }
  if (coast) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15 / k;
    ctx.stroke(coast);
  }
  ctx.restore();

  screen();
  drawLabels(ctx, s, sx, sy);
  drawNeatline(ctx, sx, sy, rx0, rx1, ry0, ry1, k);
  const cv = $<HTMLCanvasElement>('#map');
  cv.style.transform = '';
  cv.classList.add('ready');
}

// ---- lettering -------------------------------------------------------------------------------------

let placed: [number, number, number, number][] = [];
const free = (cx: number, cy: number, hw: number, hh: number) => placed.every((p) => Math.abs(cx - p[0]) >= hw + p[2] || Math.abs(cy - p[1]) >= hh + p[3]);
const reserve = (cx: number, cy: number, hw: number, hh: number) => placed.push([cx, cy, hw, hh]);
function textW(ctx: CanvasRenderingContext2D, str: string, sp: number) {
  let t = 0;
  for (const ch of str) t += ctx.measureText(ch).width + sp;
  return t - sp;
}
/** Letter-spaced text centred on x (canvas letterSpacing is not everywhere yet). */
function spaced(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, sp: number, halo: boolean) {
  const tw = textW(ctx, str, sp);
  let cx = x - tw / 2;
  ctx.textAlign = 'left';
  for (const ch of str) {
    if (halo) ctx.strokeText(ch, cx, y);
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + sp;
  }
  return tw;
}

function drawLabels(ctx: CanvasRenderingContext2D, s: number, sx: (x: number) => number, sy: (y: number) => number) {
  placed = [];
  const { W, H } = M;
  const k = M.t.k;
  const margin = 40;
  ctx.textBaseline = 'alphabetic';
  // Oceans and seas first, so they claim open water.
  ctx.fillStyle = 'rgba(70,52,34,.62)';
  for (const [name, lon, lat, rot, size] of SEAS) {
    const [qx, qy] = P(lon, lat);
    const px = sx(qx);
    const py = sy(qy);
    const f = size * s * 0.62;
    if (f < 7 || f > 90 || px < -300 || px > W + 300 || py < -100 || py > H + 100) continue;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot * D2R);
    ctx.font = 'italic ' + f + 'px "IM Fell English",Georgia,serif';
    ctx.globalAlpha = k > 9 && f > 60 ? 0.35 : 1;
    const tw = spaced(ctx, name, 0, 0, f * 0.34, false);
    ctx.restore();
    reserve(px, py, tw / 2, f * 0.6);
  }
  // Country names, biggest first.
  ctx.strokeStyle = 'rgba(238,226,184,.75)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  const order = Geo.a0.filter((f) => f._lab).sort((a, b) => b._lab!.width * b._lab!.major - a._lab!.width * a._lab!.major);
  for (const f of order) {
    const L = f._lab!;
    const px = sx(L.x);
    const py = sy(L.y);
    if (px < -margin || px > W + margin || py < -margin || py > H + margin) continue;
    const name = f.properties.n.toUpperCase();
    const n = name.length;
    let rot = 0;
    let avail = L.width;
    if (L.aspect > 2.2) {
      rot = clamp(L.angle, -1.05, 1.05);
      avail = L.major;
    }
    avail *= k * 0.9;
    // Not taller than the country itself (flat strips like Antarctica's edge).
    let fs = Math.min(avail / (n * 0.9), 36, rot ? 36 : (L.height ?? 1e9) * k * 0.7);
    if (fs < 7) continue;
    let sp = fs * 0.28;
    ctx.font = fs + 'px "IM Fell English SC","IM Fell English",Georgia,serif';
    let tw = textW(ctx, name, sp);
    if (tw > avail * 1.04) {
      fs = (fs * avail) / tw;
      if (fs < 7) continue;
      ctx.font = fs + 'px "IM Fell English SC","IM Fell English",Georgia,serif';
      sp *= 0.8;
      tw = textW(ctx, name, sp);
    }
    const hw = (Math.abs(Math.cos(rot)) * tw) / 2 + (Math.abs(Math.sin(rot)) * fs) / 2;
    const hh = (Math.abs(Math.sin(rot)) * tw) / 2 + (Math.abs(Math.cos(rot)) * fs) / 2;
    if (!free(px, py, hw, hh)) continue;
    reserve(px, py, hw, hh);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    const visited = (D.cty[f.properties.c]?.rank || 0) > 0;
    ctx.fillStyle = visited ? 'rgba(30,20,8,.95)' : 'rgba(38,26,14,.82)';
    spaced(ctx, name, 0, fs * 0.32, sp, true);
    ctx.restore();
  }
  // Region names up close.
  if (k >= 3.2) {
    ctx.fillStyle = 'rgba(60,42,24,.8)';
    ctx.textAlign = 'center';
    for (const f of Geo.a1) {
      if (!f._c || !f._bm) continue;
      if ((Geo.a1ByC.get(f.properties.c)?.length || 0) < 2) continue;
      const px = sx(f._c[0]);
      const py = sy(f._c[1]);
      if (px < -margin || px > W + margin || py < -margin || py > H + margin) continue;
      const avail = (f._bm[1][0] - f._bm[0][0]) * k * 0.8;
      const nm = f.properties.n;
      const fs = clamp(avail / (nm.length * 0.5), 0, 16);
      if (fs < 9) continue;
      ctx.font = 'italic ' + fs + 'px "IM Fell English",Georgia,serif';
      const tw = ctx.measureText(nm).width;
      if (tw > avail * 1.1 || !free(px, py, tw / 2, fs * 0.6)) continue;
      reserve(px, py, tw / 2, fs * 0.6);
      ctx.strokeText(nm, px, py);
      ctx.fillText(nm, px, py);
    }
  }
  // Capitals, then big cities as you zoom in.
  if (k >= 2.6) {
    const pts: [string, number, number, boolean][] = [];
    for (const c in Geo.atlas) {
      const cap = Geo.atlas[c].cap;
      if (cap) pts.push([cap[0], cap[1], cap[2], true]);
    }
    const minPop = k < 3 ? 3e6 : k < 4.5 ? 1.2e6 : k < 7 ? 5e5 : k < 11 ? 2e5 : 0;
    for (const c of Geo.cities) if (c[5] >= minPop) pts.push([c[0], c[3], c[4], false]);
    ctx.textAlign = 'left';
    const seen = new Set<string>();
    for (const [name, lon, lat, cap] of pts) {
      if (seen.has(name)) continue;
      seen.add(name);
      const q = M.proj!([lon, lat]);
      if (!q) continue;
      const cx = sx(q[0]);
      const cy = sy(q[1]);
      if (cx < -margin || cx > W + margin || cy < -margin || cy > H + margin) continue;
      const fs = cap ? 13 : 11.5;
      ctx.font = 'italic ' + fs + 'px "IM Fell English",Georgia,serif';
      const tw = ctx.measureText(name).width;
      if (!free(cx + tw / 2 + 6, cy, tw / 2 + 8, fs * 0.55)) continue;
      reserve(cx + tw / 2 + 6, cy, tw / 2 + 8, fs * 0.55);
      ctx.fillStyle = 'rgba(30,20,10,.95)';
      ctx.beginPath();
      ctx.arc(cx, cy, cap ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
      if (cap) {
        ctx.strokeStyle = 'rgba(30,20,10,.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(238,226,184,.75)';
        ctx.lineWidth = 3;
      }
      ctx.fillStyle = 'rgba(40,28,16,.92)';
      ctx.strokeText(name, cx + 7, cy + 3.5);
      ctx.fillText(name, cx + 7, cy + 3.5);
    }
  }
}

function drawNeatline(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, rx0: number, rx1: number, ry0: number, ry1: number, k: number) {
  const { W, H } = M;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  for (const [o, wd] of [[0, 1.8], [5, 0.7]]) {
    ctx.lineWidth = wd;
    ctx.strokeRect(rx0 - o, ry0 - o, rx1 - rx0 + o * 2, ry1 - ry0 + o * 2);
  }
  // Degree scale: alternating bars along the edges, labels at least ~48px apart.
  const step = k < 2 ? 5 : k < 6 ? 1 : 0.5;
  const pxPerDeg = (M.pk * k * Math.PI) / 180;
  const every = [1, 2, 5, 10, 15, 30, 60].find((d) => d * pxPerDeg >= 48) || 90;
  ctx.font = '11px "IM Fell English",Georgia,serif';
  ctx.textAlign = 'center';
  for (let lo = -180; lo < 180; lo += step) {
    const xa = sx(P(lo, 0)[0]);
    const xb = sx(P(lo + step, 0)[0]);
    if (xb < 0 || xa > W) continue;
    if (Math.round(lo / step) % 2 === 0) {
      ctx.fillRect(xa, ry0 - 5, xb - xa, 5);
      ctx.fillRect(xa, ry1, xb - xa, 5);
    }
    if (lo % every === 0 && ry0 - 12 > 4) ctx.fillText(degLabel(lo, 'lon'), xa, ry0 - 12);
  }
  for (let la = -72; la < 84; la += step) {
    const ya = sy(P(0, Math.min(84, la + step))[1]);
    const yb = sy(P(0, la)[1]);
    if (yb < 0 || ya > H) continue;
    if (Math.round(la / step) % 2 === 0) {
      ctx.fillRect(rx0 - 5, ya, 5, yb - ya);
      ctx.fillRect(rx1, ya, 5, yb - ya);
    }
    if (la % every === 0 && rx0 - 13 > 4) {
      ctx.save();
      ctx.translate(rx0 - 13, yb);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(degLabel(la, 'lat'), 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Rank of a tier name (for the fx layer's pins). */
export const tierRank = (t: string) => RANK[t] || 0;
