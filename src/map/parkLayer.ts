// National Parks on the chart: a territory per park (the land nearest to it) that fills in when you have been, and
// the park's emblem on top, always. Territories are drawn on the static chart (render.ts), emblems on the moving
// layer (fx.ts) so they stay sharp while you zoom. The 63 parks are static data; "been" comes from your places.

import * as d3 from 'd3';
import { PARKS } from '../data/parks';
import { parkStatuses } from '../state/parks';
import { S } from '../state/state';
import { stampLines } from '../ui/stamp';
import { $ } from '../utils/dom';
import { maxZoom } from './chart';
import { layoutEmblems, nearestDistances, type EmblemOut } from './emblems';
import { Geo } from './geo';
import { M } from './mapState';
import { territoryCells, type Pt } from './territory';

/** Set by views/parks.ts (the map must not import views): what to do when an emblem is clicked. */
export const parkHooks = { pick: (_code: string) => {} };

/** Territories only cover U.S. land (the states and the two territories that have a park). */
const LAND = ['USA', 'ASM', 'VIR'];
const GREEN: [string, string] = ['#86c0aa', '#2f8068'];

const layer = { cells: [] as Path2D[], land: null as Path2D | null, nn: [] as number[] };

/** Rebuild after every resize (everything lives in zoom-1 projected coordinates). */
export function buildTerritories() {
  if (!M.proj) return;
  const pts = PARKS.map((p) => (M.proj!([p.lon, p.lat]) ?? [0, 0]) as Pt);
  const n = M.neat;
  const polys = territoryCells(pts, [n.x0, n.y0, n.x1, n.y1], { width: 2 * Math.PI * M.pk, ghost: PARKS.map((p) => p.lon < -128) });
  layer.cells = polys.map((list) => {
    const path = new Path2D();
    for (const poly of list) {
      poly.forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
      path.closePath();
    }
    return path;
  });
  const land = new Path2D();
  for (const c of LAND) {
    const p = Geo.a0ByC.get(c)?._p;
    if (p) land.addPath(p);
  }
  layer.land = land;
  layer.nn = nearestDistances(pts);
}

/** Territories on the static chart: visited ones washed in green, every border dotted so you can see what is left. */
export function drawTerritories(ctx: CanvasRenderingContext2D, k: number, world: () => void) {
  if (!M.view.parks || !layer.land || !layer.cells.length) return;
  const st = parkStatuses(S.places);
  const idx = new Map(PARKS.map((p, i) => [p.code, i]));
  ctx.save();
  world();
  ctx.clip(layer.land, 'evenodd');
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = GREEN[0];
  ctx.globalAlpha = 0.82;
  for (const s of st) if (s.been) ctx.fill(layer.cells[idx.get(s.park.code)!]);
  // Pigment pooled along each painted edge, as on the countries.
  ctx.strokeStyle = GREEN[1];
  for (const s of st) {
    if (!s.been) continue;
    const cell = layer.cells[idx.get(s.park.code)!];
    ctx.save();
    ctx.clip(cell);
    for (const [a, wd] of [[0.2, 18], [0.28, 9], [0.4, 3.2]]) {
      ctx.globalAlpha = a;
      ctx.lineWidth = wd / k;
      ctx.stroke(cell);
    }
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = '#5b4630';
  ctx.lineWidth = 1.3 / k;
  ctx.setLineDash([5 / k, 3 / k]);
  for (const c of layer.cells) ctx.stroke(c);
  ctx.restore();
}

// ---- emblems --------------------------------------------------------------------------------------------

const imgs = new Map<string, HTMLImageElement | 'none' | 'loading'>();
/** The park's emblem once it has loaded (public/img/parks/<code>.png), else null (the badge is drawn instead). */
function emblemImage(code: string): HTMLImageElement | null {
  const v = imgs.get(code);
  if (v === undefined) {
    imgs.set(code, 'loading');
    const im = new Image();
    im.onload = () => imgs.set(code, im);
    im.onerror = () => imgs.set(code, 'none');
    im.src = import.meta.env.BASE_URL + 'img/parks/' + code + '.png';
    return null;
  }
  return typeof v === 'string' ? null : v;
}

let drawn: (EmblemOut & { code: string })[] = [];

/** A plain badge for a park whose emblem file is not there (yet). */
function badge(g: CanvasRenderingContext2D, x: number, y: number, size: number, name: string) {
  const r = size / 2;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = 'rgba(243,231,196,.96)';
  g.fill();
  g.lineWidth = 1.6;
  g.strokeStyle = '#3b2a1a';
  g.stroke();
  g.beginPath();
  g.arc(x, y, r - 3, 0, Math.PI * 2);
  g.lineWidth = 0.7;
  g.stroke();
  if (size < 30) return;
  const lines = stampLines(name, 10);
  const fs = Math.max(6, Math.min(r * 0.3, 13));
  g.font = fs + 'px "IM Fell English SC",Georgia,serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#3b2a1a';
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * fs * 1.15));
}

/** All 63 emblems on the moving layer, shrunk or turned into dots where parks crowd. */
export function drawEmblems(g: CanvasRenderingContext2D, k: number, sx: (x: number) => number, sy: (y: number) => number) {
  drawn = [];
  if (!M.view.parks || !M.proj) return;
  const st = parkStatuses(S.places);
  const order = PARKS.map((p, i) => i).sort((a, b) => Number(st[b].been) - Number(st[a].been) || a - b);
  const items = order
    .map((i) => {
      const q = M.proj!([PARKS[i].lon, PARKS[i].lat]);
      return q ? { i, id: PARKS[i].code, x: sx(q[0]), y: sy(q[1]), nn: layer.nn[i] * k } : null;
    })
    .filter((it): it is { i: number; id: string; x: number; y: number; nn: number } => !!it && it.x > -40 && it.x < M.W + 40 && it.y > -40 && it.y < M.H + 40);
  for (const o of layoutEmblems(items, k)) {
    const it = items.find((q) => q.id === o.id)!;
    drawn.push({ ...o, code: o.id });
    if (o.dot) {
      g.beginPath();
      g.arc(o.x, o.y, o.size / 2, 0, Math.PI * 2);
      g.fillStyle = st[it.i].been ? '#2f8068' : '#f1e4bd';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#3b2a1a';
      g.stroke();
      continue;
    }
    const img = emblemImage(o.id);
    g.save();
    g.shadowColor = 'rgba(40,25,5,.45)';
    g.shadowBlur = 4;
    g.shadowOffsetY = 1.5;
    if (img) {
      const sc = o.size / Math.max(img.naturalWidth, img.naturalHeight);
      g.drawImage(img, o.x - (img.naturalWidth * sc) / 2, o.y - (img.naturalHeight * sc) / 2, img.naturalWidth * sc, img.naturalHeight * sc);
    } else badge(g, o.x, o.y, o.size, PARKS[it.i].name);
    g.restore();
  }
}

/** Name, states and whether you have been, for a park code (tooltip). */
export function parkInfo(code: string) {
  const s = parkStatuses(S.places).find((x) => x.park.code === code);
  return s ? { name: s.park.name, states: s.park.states.join(', '), been: s.been, added: !!s.place } : null;
}

/** The park emblem under a screen point, if any. */
export function parkAt(px: number, py: number): string | null {
  let best: string | null = null;
  let bd = Infinity;
  for (const d of drawn) {
    const r = Math.max(d.size / 2, 8) + 3;
    const dist = Math.hypot(px - d.x, py - d.y);
    if (dist <= r && dist < bd) {
      bd = dist;
      best = d.code;
    }
  }
  return best;
}

// ---- jumps ------------------------------------------------------------------------------------------------

/** Where to zoom for each part of the country: lon0, lat0, lon1, lat1. */
export const PARK_JUMPS: [string, [number, number, number, number]][] = [
  ['Lower 48', [-125, 24.3, -66.5, 49.6]],
  ['Alaska', [-168, 54, -129, 71.6]],
  ['Hawaii', [-161, 18.7, -154.6, 22.4]],
  ['Samoa', [-171.2, -14.6, -169.2, -14.0]],
  ['Virgin Is.', [-65.2, 17.65, -64.5, 18.45]],
];

/** Zoom to a lon/lat box. */
export function zoomToBox(box: [number, number, number, number]) {
  if (!M.proj || !M.zoom) return;
  const a = M.proj([box[0], box[3]]);
  const b = M.proj([box[2], box[1]]);
  if (!a || !b) return;
  const [x0, y0, x1, y1] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  const k = Math.max(1, Math.min(maxZoom(M.pk), 0.84 / Math.max((x1 - x0) / M.W, (y1 - y0) / M.H)));
  const tr = d3.zoomIdentity.translate(M.W / 2 - (k * (x0 + x1)) / 2, M.H / 2 - (k * (y0 + y1)) / 2).scale(k);
  M.moved = true;
  d3.select($('#mapbox') as unknown as HTMLCanvasElement).transition().duration(900).call(M.zoom.transform, tr);
}
