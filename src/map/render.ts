import * as d3 from 'd3';
import { RANK, TIERS } from '../constants';
import { D, S } from '../state/state';
import { $ } from '../utils/dom';
import { Geo, type GFeature } from './geo';
import { M, type Colors } from './mapState';

export function readColors() {
  const cs = getComputedStyle(document.documentElement);
  const g = (n: string) => cs.getPropertyValue(n).trim();
  M.C = {
    ocean: g('--ocean'), land: g('--land'), partial: g('--partial'), border: g('--border'),
    want: g('--want'), wantline: g('--wantline'), accent: g('--accent'), ink: g('--ink'),
    muted: g('--muted'), panel: g('--panel'),
    tier: [null, g('--r1'), g('--r2'), g('--r3'), g('--r4')],
  } satisfies Colors;
}

export function resize() {
  if (!Geo.ready) return;
  const box = $('#mapbox');
  const W = box.clientWidth, H = box.clientHeight;
  if (W < 50 || H < 50) return;
  M.W = W;
  M.H = H;
  M.dpr = window.devicePixelRatio || 1;
  const cv = $<HTMLCanvasElement>('#map');
  cv.width = Math.round(W * M.dpr);
  cv.height = Math.round(H * M.dpr);
  // Fit the world below the floating search/view bars so the north isn't crowded by them.
  const top = box.getBoundingClientRect().top;
  const barsBottom = Math.max(
    0,
    ...['#msearch', '#vbar'].map((s) => {
      const el = document.querySelector(s);
      return el ? el.getBoundingClientRect().bottom - top : 0;
    }),
  );
  const padTop = Math.min(Math.max(8, barsBottom + 8), H * 0.35);
  M.proj = d3.geoNaturalEarth1().fitExtent([[8, padTop], [W - 8, H - 8]], { type: 'Sphere' });
  const gp = d3.geoPath(M.proj);
  // Path2D objects are built once per resize in projected coordinates.
  [...Geo.a0, ...Geo.a1].forEach((f) => {
    const p = new Path2D();
    d3.geoPath(M.proj, p as unknown as CanvasRenderingContext2D)(f);
    f._p = p;
    f._b = gp.bounds(f);
    if (f._main) {
      f._bm = gp.bounds(f._main);
      f._c = gp.centroid(f._main);
    }
  });
  M.zoom!.extent([[0, 0], [W, H]]).translateExtent([[0, 0], [W, H]]);
  draw();
}

export function sched() {
  if (M.raf) return;
  M.raf = requestAnimationFrame(() => {
    M.raf = 0;
    draw();
  });
}

export function draw() {
  if (!M.proj || !Geo.ready) return;
  const ctx = M.ctx!;
  const { W, H, dpr, t, C } = M;
  const k = t.k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = C.ocean;
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * t.x, dpr * t.y);
  const vx0 = -t.x / k, vy0 = -t.y / k, vx1 = (W - t.x) / k, vy1 = (H - t.y) / k;
  const vis = (f: GFeature) => {
    const b = f._b!;
    return b[1][0] >= vx0 && b[0][0] <= vx1 && b[1][1] >= vy0 && b[0][1] <= vy1;
  };
  ctx.lineJoin = 'round';
  // countries
  const V = M.view;
  const showReg = V.mode === 'regions';
  ctx.lineWidth = 0.6 / k;
  ctx.strokeStyle = C.border;
  for (const f of Geo.a0) {
    if (!vis(f)) continue;
    const c = f.properties.c;
    const st = D.cty[c];
    let fill = C.land;
    if (st) {
      if (showReg) {
        // A country with any visit only gets the faint partial tint in Regions view.
        if (st.rank > 0) fill = C.partial;
        else if (st.want && V.tiers.has('want')) fill = C.want;
      } else if (st.rank > 0) {
        if (V.tiers.has(TIERS[st.rank - 1].id)) fill = C.tier[st.rank]!;
      } else if (st.want && V.tiers.has('want')) fill = C.want;
    }
    ctx.fillStyle = fill;
    ctx.fill(f._p!);
    ctx.stroke(f._p!);
  }
  // regions
  const regFill = (st: { rank: number; want: boolean } | undefined) => {
    if (!st) return null;
    if (st.rank > 0) return V.tiers.has(TIERS[st.rank - 1].id) ? C.tier[st.rank] : null;
    return st.want && V.tiers.has('want') ? C.want : null;
  };
  const showAll = k >= 2.6;
  if (showAll) {
    ctx.lineWidth = 0.4 / k;
    ctx.strokeStyle = C.border;
    for (const f of Geo.a1) {
      if (!vis(f)) continue;
      const col = showReg ? regFill(D.reg[f.properties.k!]) : null;
      if (col) {
        ctx.fillStyle = col;
        ctx.fill(f._p!);
      }
      ctx.stroke(f._p!);
    }
  } else if (showReg) {
    for (const key in D.reg) {
      const col = regFill(D.reg[key]);
      if (!col) continue;
      const f = Geo.a1ByK.get(key);
      if (!f || !f._p || !vis(f)) continue;
      ctx.fillStyle = col;
      for (const g of Geo.a1ByC.get(f.properties.c) || []) {
        if (g.properties.k === key && g._p && vis(g)) ctx.fill(g._p);
      }
    }
  }
  // country borders above
  ctx.lineWidth = 0.9 / k;
  ctx.strokeStyle = C.border;
  ctx.globalAlpha = 0.9;
  for (const f of Geo.a0) {
    if (vis(f)) ctx.stroke(f._p!);
  }
  ctx.globalAlpha = 1;
  // selection + hover
  const outline = (f: GFeature | null, w: number, col: string) => {
    if (!f || !f._p) return;
    ctx.lineWidth = w / k;
    ctx.strokeStyle = col;
    ctx.stroke(f._p);
  };
  if (M.sel.r) outline(M.sel.r, 2.2, C.accent);
  else if (M.sel.c) outline(M.sel.c, 2.2, C.accent);
  if (M.hover && M.hover !== M.sel.r && M.hover !== M.sel.c) outline(M.hover, 1.4, C.ink);
  // screen-space overlays
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (f: GFeature, txt: string, minW: number, size: number, alpha: number) => {
    if (!f._bm || !f._c || !vis(f)) return;
    const w = (f._bm[1][0] - f._bm[0][0]) * k;
    if (w < minW) return;
    const x = t.x + f._c[0] * k, y = t.y + f._c[1] * k;
    if (x < 0 || y < 0 || x > W || y > H) return;
    ctx.font = '500 ' + size + 'px "DM Sans",sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = C.panel;
    ctx.globalAlpha = alpha;
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = C.ink;
    ctx.fillText(txt, x, y);
    ctx.globalAlpha = 1;
  };
  if (k < 3.2) for (const f of Geo.a0) label(f, f.properties.n, k < 1.6 ? 70 : 56, 11, 0.75);
  if (k >= 3.2) for (const f of Geo.a1) label(f, f.properties.n, 64, 11, 0.8);
  // place pins
  for (const p of S.places) {
    if (p.lon == null || p.lat == null) continue;
    if (p.tier && !M.view.tiers.has(p.tier)) continue;
    const q = M.proj([p.lon, p.lat]);
    if (!q) continue;
    const x = t.x + q[0] * k, y = t.y + q[1] * k;
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    const want = p.tier === 'want';
    ctx.beginPath();
    ctx.arc(x, y, want ? 4 : 4.5, 0, 6.283);
    ctx.fillStyle = want ? C.want : C.tier[RANK[p.tier]] || C.accent;
    ctx.fill();
    ctx.lineWidth = want ? 2 : 1.6;
    ctx.strokeStyle = want ? C.wantline : C.ink;
    ctx.stroke();
    if (k >= 5) {
      ctx.textAlign = 'left';
      ctx.font = '700 12px "DM Sans",sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.panel;
      ctx.strokeText(p.name, x + 8, y);
      ctx.fillStyle = C.ink;
      ctx.fillText(p.name, x + 8, y);
      ctx.textAlign = 'center';
    }
  }
  if (M.sel.pt) {
    const q = M.proj(M.sel.pt);
    if (q) {
      const x = t.x + q[0] * k, y = t.y + q[1] * k;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 6.283);
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.accent;
      ctx.stroke();
    }
  }
}
