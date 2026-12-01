// The moving layer, redrawn ~30 times a second while the map is on screen: compass roses,
// ships, sea serpents, waving flags, hover and selection, place pins, and the frame.

import { RANK } from '../constants';
import { D, S } from '../state/state';
import { $ } from '../utils/dom';
import { rng } from './chart';
import { drawBanner, drawFrame, drawRose, drawSerpent, drawShip, flagImage, type Ship } from './decor';
import { Geo, type GFeature } from './geo';
import { M } from './mapState';
import { drawEmblems } from './parkLayer';
import { P, ROSES } from './render';

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

let ships: Ship[] = [];
let serpents: { x: number; y: number; ph: number; flip: number }[] = [];
let glints: { x: number; y: number; ph: number; sp: number }[] = [];
let hitCtx: CanvasRenderingContext2D | null = null;

/** Open sea at a projected (zoom 1) point: inside the chart and not on land. */
function isSea(x: number, y: number) {
  const n = M.neat;
  if (x < n.x0 + 4 || x > n.x1 - 4 || y < n.y0 + 4 || y > n.y1 - 4 || !M.paths.land) return false;
  if (!hitCtx) hitCtx = document.createElement('canvas').getContext('2d');
  hitCtx!.setTransform(1, 0, 0, 1, 0, 0);
  return !hitCtx!.isPointInPath(M.paths.land, x, y, 'evenodd');
}

/** Place ships, serpents and glints (after every resize: they live in projected coordinates). */
export function seedSea() {
  const r = rng(21);
  const randSea = (): [number, number] => {
    for (let i = 0; i < 400; i++) {
      const [x, y] = P(-178 + r() * 356, -52 + r() * 120);
      if (isSea(x, y)) return [x, y];
    }
    return P(-30, 0);
  };
  ships = [];
  for (let i = 0; i < 14; i++) {
    const [x, y] = randSea();
    ships.push({ x, y, a: r() * TAU, sp: 0.028 + r() * 0.014, wob: 0, wobT: 0, turn: r() < 0.5 ? 1 : -1, ph: r() * TAU, dir: 1, trail: [], tt: 0, red: r() < 0.5 });
  }
  serpents = [[-140, -36], [78, -40], [-30, 50], [-12, -34]].map(([lon, lat], i) => {
    let [x, y] = P(lon, lat);
    if (!isSea(x, y)) [x, y] = randSea();
    return { x, y, ph: i * 1.9, flip: i % 2 ? -1 : 1 };
  });
  glints = [];
  for (let i = 0; i < 220; i++) {
    const [x, y] = randSea();
    glints.push({ x, y, ph: r() * TAU, sp: 0.5 + r() * 0.9 });
  }
}

function stepShip(sh: Ship, dt: number) {
  const pk = M.pk;
  const sea = (d: number, a: number) => isSea(sh.x + Math.cos(a) * d * pk, sh.y + Math.sin(a) * d * pk);
  sh.wobT -= dt;
  if (sh.wobT <= 0) {
    sh.wob = (Math.random() - 0.5) * 0.5;
    sh.wobT = 2 + Math.random() * 4;
    if (Math.random() < 0.15) sh.turn *= -1;
  }
  if (!sea(0.04, sh.a)) {
    const l = sea(0.04, sh.a - 0.8);
    const rr = sea(0.04, sh.a + 0.8);
    if (l && !rr) sh.turn = -1;
    else if (rr && !l) sh.turn = 1;
    sh.a += sh.turn * 1.7 * dt;
  } else sh.a += sh.wob * dt;
  const step = sh.sp * dt * pk;
  const nx = sh.x + Math.cos(sh.a) * step;
  const ny = sh.y + Math.sin(sh.a) * step;
  if (isSea(nx, ny)) {
    sh.x = nx;
    sh.y = ny;
  } else sh.a += sh.turn * 2.4 * dt;
  const c = Math.cos(sh.a);
  if (Math.abs(c) > 0.2) sh.dir = c > 0 ? 1 : -1;
  sh.tt -= dt;
  if (sh.tt <= 0) {
    sh.trail.push([sh.x, sh.y]);
    if (sh.trail.length > 9) sh.trail.shift();
    sh.tt = 0.45;
  }
}

let last = performance.now();
let running = false;

/** Start the animation loop (it idles while the map tab is hidden). */
export function startFx() {
  if (running) return;
  running = true;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (document.hidden || !$('#v-map').classList.contains('on')) {
      last = now;
      return;
    }
    if (now - last < 30) return; // ~30 fps is plenty for drifting ships and flags
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    M.T += dt;
    drawFx(dt);
  };
  requestAnimationFrame(loop);
}

const flagRedraw = () => {};

function drawFx(dt: number) {
  const g = M.fctx;
  if (!g || !M.proj || !M.W) return;
  const { W, H, dpr, T } = M;
  const t = M.t;
  const k = t.k;
  const s = M.pk * k;
  const sx = (x: number) => t.x + x * k;
  const sy = (y: number) => t.y + y * k;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const onScreen = (x: number, y: number, m = 40) => x > -m && x < W + m && y > -m && y < H + m;

  // Water glints.
  if (k < 8) {
    g.strokeStyle = '#4a6f78';
    g.lineWidth = 1;
    g.lineCap = 'round';
    for (const q of glints) {
      const a = Math.sin(T * q.sp + q.ph);
      if (a < 0.15) continue;
      const px = sx(q.x);
      const py = sy(q.y);
      if (!onScreen(px, py)) continue;
      g.globalAlpha = a * 0.38;
      g.beginPath();
      g.moveTo(px - 7, py);
      g.quadraticCurveTo(px - 3.5, py - 3, px, py);
      g.quadraticCurveTo(px + 3.5, py + 3, px + 7, py);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  // Compass roses.
  ROSES.forEach(([lon, lat], i) => {
    const [qx, qy] = P(lon, lat);
    const R = 0.2 * s;
    const px = sx(qx);
    const py = sy(qy);
    if (R < 14 || !onScreen(px, py, R * 2)) return;
    drawRose(g, px, py, R, R > 420 ? clamp(1 - (R - 420) / 300, 0, 1) : 1, i * 2, T);
  });
  // Sea serpents.
  for (const sp of serpents) {
    const px = sx(sp.x);
    const py = sy(sp.y);
    if (onScreen(px, py, 80)) drawSerpent(g, px, py, clamp((0.7 * s) / 230, 0.5, 6), sp.flip, sp.ph, T);
  }
  // Ships and their wakes.
  const u = clamp(12 + 4.5 * Math.sqrt(k), 12, 34);
  for (const sh of ships) {
    stepShip(sh, dt);
    const px = sx(sh.x);
    const py = sy(sh.y);
    if (!onScreen(px, py)) continue;
    g.strokeStyle = '#4a6f78';
    g.lineWidth = 1;
    g.lineCap = 'round';
    sh.trail.forEach((q, i) => {
      g.globalAlpha = ((i + 1) / sh.trail.length) * 0.35;
      const qx = sx(q[0]);
      const qy = sy(q[1]) + u * 0.3;
      g.beginPath();
      g.moveTo(qx - u * 0.22, qy);
      g.quadraticCurveTo(qx, qy - 2.2, qx + u * 0.22, qy);
      g.stroke();
    });
    g.globalAlpha = 1;
    drawShip(g, px, py, u, sh, T);
  }

  // Hover and selection (in chart coordinates).
  g.save();
  g.setTransform(dpr * k, 0, 0, dpr * k, dpr * t.x, dpr * t.y);
  g.lineJoin = 'round';
  const pulse = 0.5 + 0.5 * Math.sin(T * 2.2);
  const selC = M.sel.c || (M.sel.r ? Geo.a0ByC.get(M.sel.r.properties.c) || null : null);
  if (selC?._p) {
    g.save();
    g.clip(selC._p, 'evenodd');
    g.strokeStyle = 'rgba(255,236,170,' + (0.35 + 0.2 * pulse) + ')';
    g.lineWidth = 16 / k;
    g.stroke(selC._p);
    g.restore();
    g.strokeStyle = '#2e2217';
    g.lineWidth = 2.2 / k;
    g.setLineDash([9 / k, 4 / k]);
    g.lineDashOffset = (-T * 14) / k;
    g.stroke(selC._p);
    g.setLineDash([]);
  }
  if (M.sel.r?._p) {
    g.fillStyle = 'rgba(255,248,214,' + (0.22 + 0.1 * pulse) + ')';
    g.fill(M.sel.r._p, 'evenodd');
    g.strokeStyle = '#8e2d24';
    g.lineWidth = 1.8 / k;
    g.stroke(M.sel.r._p);
  }
  const hv: GFeature | null = M.hover;
  if (hv?._p && hv !== M.sel.r && hv !== M.sel.c) {
    g.fillStyle = 'rgba(255,246,214,.30)';
    g.fill(hv._p, 'evenodd');
    g.strokeStyle = 'rgba(46,34,23,.8)';
    g.lineWidth = 1.5 / k;
    g.stroke(hv._p);
  }
  g.restore();

  // Flags at capitals. Your countries always; in the atlas every country once you zoom in.
  const travels = M.view.color === 'travels';
  const taken: [number, number][] = [];
  const flagged = Geo.a0
    .filter((f) => {
      const visited = (D.cty[f.properties.c]?.rank || 0) > 0;
      return visited || (!travels && k >= 1.6);
    })
    .sort((a, b) => ((D.cty[b.properties.c]?.rank || 0) > 0 ? 1 : 0) - ((D.cty[a.properties.c]?.rank || 0) > 0 ? 1 : 0) || (b._lab?.width || 0) - (a._lab?.width || 0));
  for (const f of flagged) {
    const at = Geo.atlas[f.properties.c];
    if (!at?.f || !f._lab) continue;
    const visited = (D.cty[f.properties.c]?.rank || 0) > 0;
    if (!visited && f._lab.width * k < (k > 8 ? 36 : 90)) continue;
    const q = at.cap ? M.proj!([at.cap[1], at.cap[2]]) : [f._lab.x, f._lab.y];
    if (!q) continue;
    const px = sx(q[0]);
    const py = sy(q[1]);
    if (!onScreen(px, py, 60)) continue;
    if (taken.some(([x, y]) => Math.abs(px - x) < 46 && Math.abs(py - y) < 34)) continue;
    const img = flagImage(at.f, flagRedraw);
    if (!img) continue;
    taken.push([px, py]);
    drawBanner(g, px, py, img, f.properties.c, k, T);
  }

  // National Parks mode: every park's emblem.
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawEmblems(g, k, sx, sy);

  // Your places as pins.
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const p of S.places) {
    if (p.lon == null || p.lat == null) continue;
    if (M.view.parks && p.parkCode) continue; // the park's emblem stands for it
    if (p.tier && !M.view.tiers.has(p.tier)) continue;
    const q = M.proj!([p.lon, p.lat]);
    if (!q) continue;
    const x = sx(q[0]);
    const y = sy(q[1]);
    if (!onScreen(x, y, 10)) continue;
    const want = p.tier === 'want';
    g.beginPath();
    g.arc(x, y, want ? 4 : 4.5, 0, TAU);
    g.fillStyle = want ? '#f5dd7e' : (['', '#d3e6d6', '#b2d9c4', '#5fa88f', '#2c6f5f'][RANK[p.tier] || 0] || '#c9a24d');
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = want ? '#c9a02f' : '#2e2217';
    g.stroke();
    if (k >= 5) {
      g.textAlign = 'left';
      g.font = 'italic 13px "IM Fell English",Georgia,serif';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(238,226,184,.85)';
      g.strokeText(p.name, x + 8, y + 4);
      g.fillStyle = '#2e2217';
      g.fillText(p.name, x + 8, y + 4);
    }
  }
  if (M.sel.pt) {
    const q = M.proj!(M.sel.pt);
    if (q) {
      const x = sx(q[0]);
      const y = sy(q[1]);
      const rr = 9 + 2.5 * Math.sin(T * 3);
      g.strokeStyle = '#8e2d24';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, rr, 0, TAU);
      g.stroke();
    }
  }
  drawFrame(g, W, H, T);
}
