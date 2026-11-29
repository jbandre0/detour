import { html, render, svg } from 'lit-html';
import { TLABEL, VIEW_KEY, VIEW_TIERS } from '../constants';
import { D, S } from '../state/state';
import type { Status } from '../types';
import { $ } from '../utils/dom';
import { Geo } from './geo';
import { M, type ColorMode, type ViewMode } from './mapState';
import { draw } from './render';

const VIEWS: [ViewMode, string][] = [['regions', 'Regions'], ['countries', 'Countries']];
const COLORS: [ColorMode, string, string][] = [
  ['atlas', 'Atlas', 'Every country painted; flags and gilt edges mark where you have been'],
  ['travels', 'My travels', 'Only where you have been, shaded by how long you stayed'],
];

export function loadView() {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
    if (v && (v.mode === 'regions' || v.mode === 'countries') && Array.isArray(v.tiers)) {
      M.view.mode = v.mode;
      M.view.tiers = new Set(v.tiers);
      if (v.color === 'atlas' || v.color === 'travels') M.view.color = v.color;
    }
  } catch {
    /* ignore */
  }
}

function counts() {
  const nC = Object.keys(D.cty).filter((c) => D.cty[c].rank > 0 && Geo.a0ByC.get(c)?.properties.s).length;
  const nAll = Object.keys(D.cty).filter((c) => D.cty[c].rank > 0).length;
  const nR = Object.keys(D.reg).filter((k) => D.reg[k].rank > 0).length;
  return { nC, nT: nAll - nC, nR, nP: S.places.length };
}

/** Brass dial: the number of countries you have been to, on a ticked bezel. */
function dial(n: number) {
  const ticks = [];
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30;
    const r1 = i % 5 === 0 ? 62 : 66;
    ticks.push(svg`<line x1=${80 + Math.sin(a) * r1} y1=${80 - Math.cos(a) * r1} x2=${80 + Math.sin(a) * 70} y2=${80 - Math.cos(a) * 70} stroke="#4a3513" stroke-width=${i % 5 === 0 ? 1.4 : 0.7}/>`);
  }
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const L = i % 2 ? 30 : 44;
    const b = i % 2 ? 6 : 8;
    const tip = [80 + Math.sin(a) * L, 80 - Math.cos(a) * L];
    const l = [80 + Math.sin(a - 1.4) * b, 80 - Math.cos(a - 1.4) * b];
    const r = [80 + Math.sin(a + 1.4) * b, 80 - Math.cos(a + 1.4) * b];
    pts.push(svg`<path d="M${tip} L${l} L80,80 Z" fill="#7c5d27"/><path d="M${tip} L${r} L80,80 Z" fill="#efd88e" stroke="#4a3513" stroke-width=".6"/>`);
  }
  return svg`<svg viewBox="0 0 160 160" aria-hidden="true">
    <defs>
      <radialGradient id="gBrass" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#f7e8b4"/><stop offset=".55" stop-color="#c9a24d"/><stop offset="1" stop-color="#7c5d27"/></radialGradient>
      <radialGradient id="gFace" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#f4e6bd"/><stop offset="1" stop-color="#d6bb82"/></radialGradient>
    </defs>
    <circle cx="80" cy="80" r="77" fill="url(#gBrass)" stroke="#4a3513" stroke-width="1.5"/>
    <circle cx="80" cy="80" r="70" fill="none" stroke="#5b4120" stroke-width=".8"/>
    ${ticks}
    <circle cx="80" cy="80" r="56" fill="url(#gFace)" stroke="#5b4120" stroke-width="1.2"/>
    ${pts}
    <circle cx="80" cy="80" r="21" fill="url(#gBrass)" stroke="#4a3513" stroke-width="1"/>
    <text x="80" y="87" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="19" fill="#2b1d0c">${n}</text>
    <path d="M80 2 L86 15 L80 11 L74 15 Z" fill="#8e2d24" stroke="#3a1008" stroke-width=".8"/>
  </svg>`;
}

/** The wordmark with its cream background knocked out, so only the ink sits on the cartouche. */
let wordmark = '';
function loadWordmark() {
  if (wordmark) return;
  wordmark = import.meta.env.BASE_URL + 'img/wordmark.png';
  const im = new Image();
  im.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height);
      const px = d.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
        const a = Math.max(0, Math.min(1, (225 - lum) / 150));
        px[i] = 24;
        px[i + 1] = 38;
        px[i + 2] = 64;
        px[i + 3] = Math.round(a * 255);
      }
      g.putImageData(d, 0, 0);
      wordmark = c.toDataURL('image/png');
      renderView();
    } catch {
      /* keep the original image */
    }
  };
  im.src = wordmark;
}

let plaqueOpen = (() => {
  try {
    const v = localStorage.getItem('detour.plaque');
    // Phones start with the plaque folded away, to leave room for the chart.
    return v ? v !== '0' : !matchMedia('(max-width:720px)').matches;
  } catch {
    return true;
  }
})();

/** Title cartouche (your wordmark), the dial, and the plaque with the view switches. */
export function renderView() {
  const V = M.view;
  loadWordmark();
  const c = counts();
  const update = () => {
    renderView();
    draw();
  };
  render(
    html`<div class="a">A Chart of the World</div><img class="wm" src=${wordmark} alt="Detour"><div class="b">${c.nC} of ${Geo.sov} countries · ${c.nR} ${c.nR === 1 ? 'province' : 'provinces'}</div>`,
    $('#cartouche'),
  );
  render(
    html`<button class="dialbtn" title=${plaqueOpen ? 'Fold the plaque away' : 'Show the view controls'} aria-expanded=${plaqueOpen} @click=${() => {
      plaqueOpen = !plaqueOpen;
      try {
        localStorage.setItem('detour.plaque', plaqueOpen ? '1' : '0');
      } catch {
        /* ignore */
      }
      renderView();
    }}>${dial(c.nC)}</button><div id="plaque" ?hidden=${!plaqueOpen}>
      <div id="date">${V.color === 'atlas' ? 'The Atlas' : 'My Travels'}<small>${c.nC} countries${c.nT ? ' (+' + c.nT + ' territories)' : ''} · ${c.nR} ${c.nR === 1 ? 'province' : 'provinces'} · ${c.nP} ${c.nP === 1 ? 'place' : 'places'}</small></div>
      <div class="pills" role="group" aria-label="Colouring">${COLORS.map(
        ([m, label, title]) => html`<button title=${title} aria-pressed=${V.color === m} @click=${() => { V.color = m; update(); }}>${label}</button>`,
      )}</div>
      <div class="pills sm" role="group" aria-label="Detail">${VIEWS.map(
        ([m, label]) => html`<button aria-pressed=${V.mode === m} @click=${() => { V.mode = m; update(); }}>${label}</button>`,
      )}<span class="sep"></span>${VIEW_TIERS.map(
        (t: Status) => html`<button class="tier t-${t}" aria-pressed=${V.tiers.has(t)} @click=${() => { if (V.tiers.has(t)) V.tiers.delete(t); else V.tiers.add(t); update(); }}><i></i>${TLABEL[t]}</button>`,
      )}</div>
    </div>`,
    $('#dial'),
  );
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify({ mode: V.mode, tiers: Array.from(V.tiers), color: V.color }));
  } catch {
    /* ignore */
  }
}
