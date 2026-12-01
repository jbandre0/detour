#!/usr/bin/env node
// Turns the park emblem originals into the small transparent PNGs the map uses (public/img/parks/<code>.png).
//
//   node scripts/build-park-emblems.mjs [--in "National Parks/Logo Emblems"] [--out public/img/parks]
//                                       [--skip acadia,american-samoa] [--only yosemite] [--size 160] [--dry]
//
// For each image: decode (macOS `sips` converts jpg/webp/avif/... to PNG, so this needs a Mac and adds no dependency),
// remove the plain background (flood fill inward from the edges, stopping at the emblem's own outline), trim to the
// emblem, shrink to --size px on the long side, write a PNG. Images that already have a transparent background keep it.
// Files are matched to parks by name (yosemite.jpg, "Yosemite National Park.png", a unique prefix like bryce.avif, or the
// NPS code). Anything that cannot be matched, or matches two parks, is listed and left alone. Originals are never changed.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { PARKS } from '../src/data/parks.ts';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const IN = opt('in', 'National Parks/Logo Emblems');
const OUT = opt('out', 'public/img/parks');
const SIZE = Number(opt('size', '160'));
const SKIP = new Set((opt('skip', '') || '').split(',').filter(Boolean).map(norm));
const ONLY = new Set((opt('only', '') || '').split(',').filter(Boolean).map(norm));
const DRY = args.includes('--dry');

function norm(s) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[ʻ’']/g, '')
    .replace(/\bnational park\b|\bnp\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ---- matching files to parks -------------------------------------------------------------------------------
function matchPark(file) {
  const n = norm(basename(file, extname(file)));
  const exact = PARKS.filter((p) => norm(p.name) === n || p.code === n);
  if (exact.length === 1) return { park: exact[0] };
  const pre = PARKS.filter((p) => norm(p.name).startsWith(n + ' '));
  if (n && pre.length === 1) return { park: pre[0] };
  if (pre.length > 1) return { error: 'ambiguous: ' + pre.map((p) => p.name).join(', ') };
  return { error: 'no park by that name' };
}

// ---- PNG decode / encode (8-bit only, which is what sips writes) ------------------------------------------
function decodePng(buf) {
  let pos = 8;
  let w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
  let plte = null, trns = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      depth = data[8];
      ctype = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error(`unsupported PNG (depth ${depth}, interlace ${interlace})`);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!ch) throw new Error('unsupported PNG colour type ' + ctype);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? px[y * stride + i - ch] : 0;
      const b = y ? px[(y - 1) * stride + i] : 0;
      const c = i >= ch && y ? px[(y - 1) * stride + i - ch] : 0;
      let v = raw[src + i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + i] = v & 255;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    let r, g, b, a = 255;
    if (ctype === 6) [r, g, b, a] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]];
    else if (ctype === 2) [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
    else if (ctype === 0) r = g = b = px[i];
    else if (ctype === 4) { r = g = b = px[i * 2]; a = px[i * 2 + 1]; }
    else { const k = px[i]; [r, g, b] = [plte[k * 3], plte[k * 3 + 1], plte[k * 3 + 2]]; if (trns && k < trns.length) a = trns[k]; }
    rgba.set([r, g, b, a], i * 4);
  }
  return { w, h, rgba };
}

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function encodePng(w, h, rgba) {
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- background removal -----------------------------------------------------------------------------------
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

/** Flood fill from the edges over pixels that look like the background; returns how much was removed. */
function removeBackground({ w, h, rgba }) {
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);
  const transparentEdge = edge.filter((i) => rgba[i * 4 + 3] < 40).length / edge.length;
  if (transparentEdge > 0.5) return { removed: 0, note: 'already transparent' };
  const bg = [0, 1, 2].map((c) => median(edge.map((i) => rgba[i * 4 + c])));
  const dist = (i, ref) => Math.max(Math.abs(rgba[i * 4] - ref[0]), Math.abs(rgba[i * 4 + 1] - ref[1]), Math.abs(rgba[i * 4 + 2] - ref[2]));
  const seen = new Uint8Array(w * h);
  const near = (i, j) => Math.max(Math.abs(rgba[i * 4] - rgba[j * 4]), Math.abs(rgba[i * 4 + 1] - rgba[j * 4 + 1]), Math.abs(rgba[i * 4 + 2] - rgba[j * 4 + 2])) <= 7;
  const around = (i) => { const x = i % w, y = (i / w) | 0; return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < w && ny < h).map(([nx, ny]) => ny * w + nx); };
  // Spread from the seeds to neighbours that are near the background colour AND close to the pixel we came from
  // (so smooth gradients and soft shadows are followed, but a hard outline stops it).
  const flood = (seeds, ref, tol) => {
    const stack = [];
    for (const i of seeds) if (!seen[i] && dist(i, ref) <= tol) { seen[i] = 1; stack.push(i); }
    while (stack.length) {
      const i = stack.pop();
      for (const j of around(i)) if (!seen[j] && dist(j, ref) <= tol && near(i, j)) { seen[j] = 1; stack.push(j); }
    }
  };
  flood(edge, bg, 40);
  // Some images are a die-cut sticker on a flat grey rectangle inside a white margin: the first pass stops at the
  // rectangle's hard edge. Look at what now touches the removed area; if it is a flat, light, neutral colour, it is
  // background too (a dark outline or coloured art is not neutral and light, so it stops there).
  for (let pass = 0; pass < 2; pass++) {
    const adj = [];
    for (let i = 0; i < w * h; i++) if (!seen[i] && around(i).some((j) => seen[j])) adj.push(i);
    if (adj.length < 50) break;
    const ref = [0, 1, 2].map((c) => median(adj.map((i) => rgba[i * 4 + c])));
    const neutral = Math.max(...ref) - Math.min(...ref) <= 16 && Math.min(...ref) >= 150;
    if (!neutral) break;
    const before = seen.reduce((n, v) => n + v, 0);
    flood(adj, ref, 14);
    if (seen.reduce((n, v) => n + v, 0) === before) break;
  }
  // Soften: a light fringe pixel touching the removed area goes too (halos from shadows and resampling).
  const fringe = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue;
    const x = i % w, y = (i / w) | 0;
    const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < w && ny < h && seen[ny * w + nx]; });
    if (touches && dist(i, bg) <= 70) fringe.push(i);
  }
  for (const i of fringe) seen[i] = 1;
  let removed = 0;
  for (let i = 0; i < w * h; i++) if (seen[i]) { rgba[i * 4 + 3] = 0; removed++; }
  return { removed: removed / (w * h), note: 'bg ' + bg.join(',') };
}

/** Trim to the opaque pixels, with a small margin. */
function trim({ w, h, rgba }) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error('nothing left after removing the background');
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const nw = x1 - x0 + 1, nh = y1 - y0 + 1;
  const out = Buffer.alloc(nw * nh * 4);
  for (let y = 0; y < nh; y++) rgba.copy(out, y * nw * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x1 + 1) * 4);
  return { w: nw, h: nh, rgba: out };
}

/** Area-average shrink (premultiplied alpha, so edges stay clean). Never enlarges. */
function shrink({ w, h, rgba }, max) {
  const s = Math.min(1, max / Math.max(w, h));
  if (s === 1) return { w, h, rgba };
  const nw = Math.max(1, Math.round(w * s)), nh = Math.max(1, Math.round(h * s));
  const out = Buffer.alloc(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const ya = (y * h) / nh, yb = ((y + 1) * h) / nh;
    for (let x = 0; x < nw; x++) {
      const xa = (x * w) / nw, xb = ((x + 1) * w) / nw;
      let r = 0, g = 0, b = 0, a = 0, wt = 0;
      for (let yy = Math.floor(ya); yy < Math.ceil(yb); yy++) {
        const wy = Math.min(yy + 1, yb) - Math.max(yy, ya);
        for (let xx = Math.floor(xa); xx < Math.ceil(xb); xx++) {
          const wx = Math.min(xx + 1, xb) - Math.max(xx, xa);
          const k = wx * wy, i = (yy * w + xx) * 4, al = rgba[i + 3] / 255;
          r += rgba[i] * al * k; g += rgba[i + 1] * al * k; b += rgba[i + 2] * al * k; a += al * k; wt += k;
        }
      }
      const o = (y * nw + x) * 4;
      if (a > 0) { out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); }
      out[o + 3] = Math.round((a / wt) * 255);
    }
  }
  return { w: nw, h: nh, rgba: out };
}

// ---- run ----------------------------------------------------------------------------------------------------
const files = readdirSync(IN).filter((f) => /\.(png|jpe?g|webp|avif|jxl|gif|tiff?|bmp|heic)$/i.test(f)).sort();
const tmp = mkdtempSync(join(tmpdir(), 'park-emblems-'));
if (!DRY) mkdirSync(OUT, { recursive: true });
const done = new Map();
const problems = [];
for (const f of files) {
  const key = norm(basename(f, extname(f)));
  if (SKIP.has(key) || (ONLY.size && !ONLY.has(key))) { console.log(`skip   ${f}`); continue; }
  const m = matchPark(f);
  if (!m.park) { problems.push(`${f}: ${m.error}`); continue; }
  if (done.has(m.park.code)) { problems.push(`${f}: same park as ${done.get(m.park.code)} (kept the first)`); continue; }
  try {
    const png = join(tmp, m.park.code + '.png');
    execFileSync('sips', ['-s', 'format', 'png', join(IN, f), '--out', png], { stdio: 'ignore' });
    const img = decodePng(readFileSync(png));
    const r = removeBackground(img);
    const out = shrink(trim(img), SIZE);
    if (!DRY) writeFileSync(join(OUT, m.park.code + '.png'), encodePng(out.w, out.h, out.rgba));
    done.set(m.park.code, f);
    console.log(`ok     ${f} -> ${m.park.code}.png  ${out.w}x${out.h}  (${r.note}${r.removed ? ', removed ' + Math.round(r.removed * 100) + '%' : ''})`);
  } catch (e) {
    problems.push(`${f}: ${e.message}`);
  }
}
rmSync(tmp, { recursive: true, force: true });
const missing = PARKS.filter((p) => !done.has(p.code)).length;
console.log(`\n${done.size} emblems written${DRY ? ' (dry run)' : ''}, ${missing} parks still without one.`);
if (problems.length) console.log('\nNeeds a look:\n  ' + problems.join('\n  '));
