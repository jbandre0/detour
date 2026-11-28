import { html, render } from 'lit-html';
import { RANK, TLABEL, VIEW_KEY, VIEW_TIERS } from '../constants';
import type { Status } from '../types';
import { $ } from '../utils/dom';
import { M, type ViewMode } from './mapState';
import { draw } from './render';

const MODES: [ViewMode, string][] = [['regions', 'Regions'], ['countries', 'Countries']];

export function loadView() {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null');
    if (v && (v.mode === 'regions' || v.mode === 'countries') && Array.isArray(v.tiers)) {
      M.view.mode = v.mode;
      M.view.tiers = new Set(v.tiers);
    }
  } catch {
    /* ignore */
  }
}

/** Regions / Countries toggle and tier chips. The choice is saved in localStorage detour.view. */
export function renderView() {
  const V = M.view;
  const update = () => {
    renderView();
    draw();
  };
  render(
    html`<div class="seg2">${MODES.map(
      ([m, label]) => html`<button class=${V.mode === m ? 'on' : ''} @click=${() => { V.mode = m; update(); }}>${label}</button>`,
    )}</div><div class="vchips">${VIEW_TIERS.map(
      (t: Status) =>
        html`<button class="chip${V.tiers.has(t) ? ' on' : ''}" @click=${() => { if (V.tiers.has(t)) V.tiers.delete(t); else V.tiers.add(t); update(); }}><i class="sw" style="background:${t === 'want' ? 'var(--want)' : 'var(--r' + RANK[t] + ')'}"></i>${TLABEL[t]}</button>`,
    )}<button class="chip" @click=${() => { VIEW_TIERS.forEach((t) => V.tiers.add(t)); update(); }}>All</button></div>`,
    $('#vbar'),
  );
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify({ mode: V.mode, tiers: Array.from(V.tiers) }));
  } catch {
    /* ignore */
  }
}
