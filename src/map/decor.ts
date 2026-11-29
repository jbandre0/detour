// Chart ornaments, ported from the Alamasim map (same author): parchment, vignette, corner
// flourishes, compass roses, ships, sea serpents and waving flags.

import { hash, rng } from './chart';

const TAU = Math.PI * 2;
export const INK = '#2e2217';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ---- paper -------------------------------------------------------------------------------------

const imgParch = new Image();
let parchReady = false;
export const paper = {
  cv: document.createElement('canvas'),
  vig: document.createElement('canvas'),
  corner: null as HTMLCanvasElement | null,
  grain: null as HTMLCanvasElement | null,
};

/** Load the parchment photo; `onReady` redraws once it is in. */
export function loadParchment(onReady: () => void) {
  imgParch.onload = () => {
    parchReady = true;
    try {
      buildCorner();
    } catch {
      /* the corner flourish is optional */
    }
    onReady();
  };
  imgParch.src = import.meta.env.BASE_URL + 'img/parchment.jpg';
}

function buildGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const d = g.createImageData(256, 256);
  const r = rng(7);
  for (let i = 0; i < 256 * 256; i++) {
    const v = 205 + Math.floor(r() * 50);
    d.data[i * 4] = v;
    d.data[i * 4 + 1] = v - 6;
    d.data[i * 4 + 2] = v - 18;
    d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  paper.grain = c;
}

/** The ornament in the photo's corner, turned into an ink-only stamp. */
function buildCorner() {
  const sz = 232;
  const c = document.createElement('canvas');
  c.width = c.height = sz;
  const g = c.getContext('2d')!;
  g.drawImage(imgParch, 22, 22, sz, sz, 0, 0, sz, sz);
  const d = g.getImageData(0, 0, sz, sz);
  const px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
    const a = clamp((128 - lum) / 55, 0, 1);
    px[i] = 46;
    px[i + 1] = 34;
    px[i + 2] = 23;
    px[i + 3] = Math.round(a * 235);
  }
  g.putImageData(d, 0, 0);
  paper.corner = c;
}

/** Paper (photo + grain + fox spots + fibres) and the vignette, sized to the screen. */
export function buildPaper(w: number, h: number, dpr: number) {
  if (!paper.grain) buildGrain();
  const cv = paper.cv;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext('2d')!;
  g.fillStyle = '#e6d29c';
  g.fillRect(0, 0, cv.width, cv.height);
  if (parchReady) {
    let sw = 600;
    let sh = (sw * h) / w;
    if (sh > 540) {
      sh = 540;
      sw = (sh * w) / h;
    }
    g.drawImage(imgParch, 368 - sw / 2, 545 - sh / 2, sw, sh, 0, 0, cv.width, cv.height);
  }
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.55;
  g.fillStyle = g.createPattern(paper.grain!, 'repeat')!;
  g.fillRect(0, 0, cv.width, cv.height);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  const r = rng(11);
  for (let i = 0; i < 46; i++) {
    const x = r() * cv.width;
    const y = r() * cv.height;
    const rad = (10 + r() * 50) * dpr;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(150,100,40,' + (0.05 + r() * 0.07) + ')');
    gr.addColorStop(1, 'rgba(150,100,40,0)');
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.strokeStyle = 'rgba(110,80,40,.07)';
  g.lineWidth = dpr * 0.7;
  for (let i = 0; i < 160; i++) {
    const x = r() * cv.width;
    const y = r() * cv.height;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (r() - 0.5) * 30 * dpr, y + (r() - 0.5) * 30 * dpr, x + (r() - 0.5) * 40 * dpr, y + (r() - 0.5) * 40 * dpr);
    g.stroke();
  }
  const v = paper.vig;
  v.width = cv.width;
  v.height = cv.height;
  const vg = v.getContext('2d')!;
  const gr2 = vg.createRadialGradient(v.width / 2, v.height / 2, Math.min(v.width, v.height) * 0.45, v.width / 2, v.height / 2, Math.hypot(v.width, v.height) * 0.58);
  gr2.addColorStop(0, 'rgba(90,55,20,0)');
  gr2.addColorStop(1, 'rgba(70,40,12,.55)');
  vg.fillStyle = gr2;
  vg.fillRect(0, 0, v.width, v.height);
}

/** Vignette, double rule and corner flourishes around the whole view (drawn every frame). */
export function drawFrame(g: CanvasRenderingContext2D, w: number, h: number, T: number) {
  const pulse = 0.5 + 0.5 * Math.sin(T * 0.45);
  g.globalAlpha = 0.9 + pulse * 0.1;
  g.drawImage(paper.vig, 0, 0, w, h);
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(46,34,23,.85)';
  g.lineWidth = 2;
  g.strokeRect(10.5, 10.5, w - 21, h - 21);
  g.lineWidth = 0.8;
  g.strokeRect(15.5, 15.5, w - 31, h - 31);
  if (paper.corner) {
    const c = clamp(Math.min(w, h) * 0.17, 64, 140);
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
      g.save();
      g.translate(x, y);
      g.scale(sx, sy);
      g.drawImage(paper.corner, 0, 0, c, c);
      g.restore();
    }
  }
}

// ---- compass rose, ship, serpent ---------------------------------------------------------------

export function drawRose(g: CanvasRenderingContext2D, x: number, y: number, R: number, alpha: number, ph: number, T: number) {
  g.save();
  g.translate(x, y);
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.8, R * 0.012);
  for (const rr of [R, R * 0.9, R * 0.62]) {
    g.beginPath();
    g.arc(0, 0, rr, 0, TAU);
    g.stroke();
  }
  g.lineWidth = Math.max(0.5, R * 0.007);
  g.beginPath();
  for (let i = 0; i < 64; i++) {
    const a = (i * TAU) / 64;
    const r1 = i % 4 === 0 ? R * 0.9 : R * 0.95;
    g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
  }
  g.stroke();
  const sway = Math.sin(T * 0.35 + ph) * 0.035;
  g.rotate(sway);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16 - Math.PI / 2;
    const L = i % 4 === 0 ? R * 0.97 : i % 2 === 0 ? R * 0.7 : R * 0.5;
    const d = L > R * 0.9 ? 0.13 : L > R * 0.6 ? 0.1 : 0.075;
    const b = L * 0.2;
    const tx = Math.cos(a) * L;
    const ty = Math.sin(a) * L;
    const lx = Math.cos(a - d * 2.2) * b * 2.4;
    const ly = Math.sin(a - d * 2.2) * b * 2.4;
    const rx = Math.cos(a + d * 2.2) * b * 2.4;
    const ry = Math.sin(a + d * 2.2) * b * 2.4;
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(0, 0);
    g.lineTo(lx, ly);
    g.closePath();
    g.fillStyle = 'rgba(46,34,23,.78)';
    g.fill();
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(0, 0);
    g.lineTo(rx, ry);
    g.closePath();
    g.fillStyle = 'rgba(244,232,196,.9)';
    g.fill();
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(lx, ly);
    g.lineTo(0, 0);
    g.lineTo(rx, ry);
    g.closePath();
    g.lineWidth = Math.max(0.5, R * 0.007);
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, R * 0.07, 0, TAU);
  g.fillStyle = '#8e2d24';
  g.fill();
  g.stroke();
  g.rotate(-sway);
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.font = Math.round(R * 0.3) + 'px "IM Fell English SC",Georgia,serif';
  g.fillText('N', 0, -R * 1.07);
  g.restore();
}

export interface Ship {
  x: number;
  y: number;
  a: number;
  sp: number;
  wob: number;
  wobT: number;
  turn: number;
  ph: number;
  dir: number;
  trail: [number, number][];
  tt: number;
  red: boolean;
}

export function drawShip(g: CanvasRenderingContext2D, sx: number, sy: number, u: number, sh: Ship, T: number) {
  g.save();
  g.translate(sx, sy + (Math.sin(T * 1.6 + sh.ph) * 1.3 * u) / 20);
  g.rotate(Math.sin(T * 1.1 + sh.ph) * 0.05);
  g.scale((sh.dir * u) / 20, u / 20);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = 1.1;
  g.strokeStyle = '#2a1c0e';
  const bulge = Math.sin(T * 1.3 + sh.ph) * 0.6;
  const sail = (x: number, top: number, bot: number, wd: number) => {
    g.beginPath();
    g.moveTo(x - wd, top);
    g.quadraticCurveTo(x - wd - 1.5 + bulge, (top + bot) / 2, x - wd, bot);
    g.lineTo(x + wd, bot);
    g.quadraticCurveTo(x + wd + 2.4 + bulge, (top + bot) / 2, x + wd, top);
    g.closePath();
    g.fillStyle = '#f3e8c8';
    g.fill();
    g.stroke();
  };
  g.beginPath();
  g.moveTo(-3, 4);
  g.lineTo(-3, -15);
  g.moveTo(4.5, 4);
  g.lineTo(4.5, -12);
  g.stroke();
  sail(-3, -14, -5, 3.6);
  sail(-3, -5, 2.6, 4.2);
  sail(4.5, -11, -4.6, 3);
  sail(4.5, -4.2, 2.6, 3.4);
  if (sh.red) {
    g.strokeStyle = '#8e2d24';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-3, -12);
    g.lineTo(-3, -7);
    g.moveTo(-5.3, -9.5);
    g.lineTo(-0.7, -9.5);
    g.stroke();
    g.strokeStyle = '#2a1c0e';
    g.lineWidth = 1.1;
  }
  g.beginPath();
  g.moveTo(-3, -15);
  g.quadraticCurveTo(-7, -15.6 + Math.sin(T * 6 + sh.ph) * 1.2, -10.5, -14.2 + Math.sin(T * 6 + sh.ph + 1) * 1.5);
  g.stroke();
  g.beginPath();
  g.moveTo(-11, 1.5);
  g.quadraticCurveTo(-10, 6.5, -4, 6.8);
  g.lineTo(7, 6.8);
  g.quadraticCurveTo(12, 5, 13.6, -0.8);
  g.lineTo(9, 0.2);
  g.lineTo(-7, 0.4);
  g.lineTo(-11, -1.5);
  g.closePath();
  g.fillStyle = '#6b4a2a';
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-8, 3);
  g.lineTo(11, 2.8);
  g.strokeStyle = 'rgba(240,225,180,.55)';
  g.lineWidth = 0.8;
  g.stroke();
  g.restore();
}

export function drawSerpent(g: CanvasRenderingContext2D, sx: number, sy: number, sc: number, flip: number, ph: number, T: number) {
  g.save();
  g.translate(sx, sy);
  g.scale(flip * sc, sc);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const t = T * 1.1 + ph;
  g.strokeStyle = 'rgba(60,90,98,.55)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-34, 3);
  g.bezierCurveTo(-20, 1, -12, 5, 0, 3);
  g.bezierCurveTo(14, 1, 26, 5, 40, 3);
  g.stroke();
  g.strokeStyle = '#2a1c0e';
  g.lineWidth = 1.2;
  const hump = (cx: number, wd: number, ht: number, col: string) => {
    g.beginPath();
    g.moveTo(cx - wd, 3);
    g.quadraticCurveTo(cx - wd * 0.6, 3 - ht * 1.25, cx, 3 - ht);
    g.quadraticCurveTo(cx + wd * 0.6, 3 - ht * 1.25, cx + wd, 3);
    g.closePath();
    g.fillStyle = col;
    g.fill();
    g.stroke();
    g.beginPath();
    for (let k = -1; k <= 1; k++) {
      g.moveTo(cx + k * wd * 0.35, 3 - ht * 0.78 + Math.abs(k) * ht * 0.2);
      g.lineTo(cx + k * wd * 0.35 + 1.5, 3 - ht * 0.5 + Math.abs(k) * ht * 0.1);
    }
    g.strokeStyle = 'rgba(42,28,14,.7)';
    g.stroke();
    g.strokeStyle = '#2a1c0e';
  };
  hump(-24, 5.5, 6 + Math.sin(t + 3.1) * 3, '#7d9a8a');
  hump(-9, 6, 8 + Math.sin(t + 1.6) * 3.4, '#86a392');
  hump(6, 6, 7 + Math.sin(t) * 3.2, '#8fae9a');
  const nk = 15 + Math.sin(t * 0.8) * 2;
  const hx = 20;
  const hy = 3 - nk;
  g.beginPath();
  g.moveTo(15, 3);
  g.bezierCurveTo(16, 3 - nk * 0.5, 21, 3 - nk * 0.9, hx, hy);
  g.lineTo(hx + 5, hy + 1.3);
  g.bezierCurveTo(hx + 3, hy + nk * 0.55, hx + 4, 1, hx + 8, 3);
  g.closePath();
  g.fillStyle = '#8fae9a';
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(hx - 1, hy);
  g.quadraticCurveTo(hx + 4, hy - 4.2, hx + 10, hy - 1);
  g.quadraticCurveTo(hx + 11.5, hy + 0.8, hx + 9, hy + 2.4);
  g.lineTo(hx + 1, hy + 1.8);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#2a1c0e';
  g.beginPath();
  g.arc(hx + 5.2, hy - 0.6, 0.8, 0, TAU);
  g.fill();
  const tongue = hy + 0.4 + Math.sin(T * 7) * 0.8;
  g.strokeStyle = '#8e2d24';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(hx + 10.6, hy + 0.9);
  g.lineTo(hx + 14, tongue);
  g.lineTo(hx + 15.5, hy - 0.6);
  g.moveTo(hx + 14, tongue);
  g.lineTo(hx + 15.5, hy + 1.6);
  g.stroke();
  g.strokeStyle = '#2a1c0e';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(-30, 3);
  g.quadraticCurveTo(-36, -4 + Math.sin(t * 1.3) * 3, -41, -1 + Math.sin(t * 1.3) * 4);
  g.stroke();
  g.restore();
}

// ---- flags -------------------------------------------------------------------------------------

const flagImg = new Map<string, HTMLImageElement>();
/** Flag image for an ISO-2 code; null until it has loaded (then `onLoad` asks for a redraw). */
export function flagImage(iso: string, onLoad?: () => void): HTMLImageElement | null {
  let im = flagImg.get(iso);
  if (!im) {
    im = new Image();
    im.decoding = 'async';
    if (onLoad) im.onload = onLoad;
    im.src = import.meta.env.BASE_URL + 'flags/' + iso + '.png';
    flagImg.set(iso, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}
export const flagUrl = (iso: string) => import.meta.env.BASE_URL + 'flags/' + iso + '.png';

/** A flag on a pole, waving: drawn in 12 vertical strips with a travelling sine. */
export function drawBanner(g: CanvasRenderingContext2D, px: number, py: number, img: HTMLImageElement, seed: string, zf: number, T: number) {
  const sc = clamp(0.6 + 0.12 * zf, 0.7, 1.5);
  const pole = 24 * sc;
  const fw = 30 * sc;
  const fh = 20 * sc;
  const ph = hash(seed) % 7;
  g.save();
  g.translate(px, py);
  g.strokeStyle = '#2a1c0e';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -pole - 3 * sc);
  g.stroke();
  g.fillStyle = '#c9a24d';
  g.beginPath();
  g.arc(0, -pole - 4 * sc, 2 * sc, 0, TAU);
  g.fill();
  g.stroke();
  const n = 12;
  const sw = fw / n;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  for (let i = 0; i < n; i++) {
    const amp = (i / n) * 3.4 * sc;
    const off = Math.sin(T * 4 - i * 0.62 + ph) * amp;
    g.drawImage(img, (i * iw) / n, 0, iw / n + 0.6, ih, 1 + i * sw, -pole + off, sw + 0.7, fh);
    g.fillStyle = 'rgba(30,18,5,' + (0.12 + 0.12 * Math.cos(T * 4 - i * 0.62)) + ')';
    g.fillRect(1 + i * sw, -pole + off, sw + 0.7, fh);
  }
  g.strokeStyle = 'rgba(30,18,5,.55)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(1, -pole);
  for (let i = 1; i <= n; i++) g.lineTo(1 + i * sw, -pole + Math.sin(T * 4 - i * 0.62 + ph) * (i / n) * 3.4 * sc);
  g.stroke();
  g.restore();
}
