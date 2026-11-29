import { html, nothing, render } from 'lit-html';
import { TLABEL } from '../constants';
import { cn } from '../map/geo';
import { searchAll, type Hit } from '../state/search';
import { S } from '../state/state';
import { $ } from '../utils/dom';
import { fmtDate } from '../utils/format';
import { expModal } from '../views/log';
import { openPlace } from '../views/place';
import { tripModal } from '../views/trips';
import { closeModal, modal } from './modal';

function open(h: Hit) {
  if (h.kind === 'place') {
    closeModal();
    openPlace(h.item.id);
  } else if (h.kind === 'exp') expModal(h.item);
  else tripModal(h.item);
}

function row(h: Hit) {
  let title = '';
  let sub = '';
  let pill: unknown = nothing;
  if (h.kind === 'place') {
    const p = h.item;
    title = p.name;
    sub = [p.regionName, cn(p.country)].filter(Boolean).join(', ');
    if (p.tier) pill = html`<span class="pill ${p.tier === 'want' ? 'want' : 't-' + p.tier}">${TLABEL[p.tier]}</span>`;
  } else if (h.kind === 'exp') {
    const x = h.item;
    const pl = S.places.find((p) => p.id === x.placeId);
    title = x.title;
    sub = [x.cat, pl?.name, x.date ? fmtDate(x.date) : ''].filter(Boolean).join(' · ');
  } else {
    const t = h.item;
    title = t.name;
    sub = t.start ? fmtDate(t.start) + (t.end ? ' – ' + fmtDate(t.end) : '') : '';
  }
  return html`<div class="vrow" @click=${() => open(h)}><div class="grow"><div>${title}</div>${sub ? html`<div class="s">${sub}</div>` : nothing}</div>${pill}</div>`;
}

/** One search box over places, experiences and trips. Opens with the header button or "/". */
export function openSearch() {
  let first: Hit | null = null;
  modal(
    html`<h2>Search</h2><input type="search" id="gq" placeholder="Places, experiences, trips, notes, tags…" autocomplete="off"><div id="gres" style="margin-top:10px"></div>`,
    (box) => {
      const inp = $<HTMLInputElement>('#gq', box);
      const out = $('#gres', box);
      const draw = () => {
        const q = inp.value;
        const r = searchAll(S, q, cn);
        first = r.places[0] || r.exps[0] || r.trips[0] || null;
        const group = (label: string, hits: Hit[]) => (hits.length ? html`<div class="lbl">${label}</div>${hits.map(row)}` : nothing);
        render(
          q.trim()
            ? first
              ? html`${group('Places', r.places)}${group('Experiences', r.exps)}${group('Trips', r.trips)}`
              : html`<div class="s" style="color:var(--muted)">Nothing found for “${q.trim()}”.</div>`
            : html`<div class="s" style="color:var(--muted)">Searches names, notes, tags, journals and words picked up. Press Enter to open the top result.</div>`,
          out,
        );
      };
      inp.addEventListener('input', draw);
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && first) {
          e.preventDefault();
          open(first);
        }
      });
      draw();
      inp.focus();
    },
  );
}

export function initSearchAll() {
  $('#gsearch').addEventListener('click', openSearch);
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable]') || $('#modal').classList.contains('on')) return;
    if (document.body.classList.contains('signed-out')) return;
    e.preventDefault();
    openSearch();
  });
}
