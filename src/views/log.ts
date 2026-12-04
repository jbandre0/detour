import { html, nothing, render, type TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { CATS } from '../constants';
import { placeById, removeItem, S, upsert } from '../state/state';
import type { Experience } from '../types';
import { closeModal, modal, tapAgain } from '../ui/modal';
import { tagPicker } from '../ui/tagPicker';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { fmtDate, splitTags, uid } from '../utils/format';
import { tagChips } from '../ui/tagFilter';
import { hasAllTags } from '../state/search';

export const ef = { cat: '', q: '', tags: new Set<string>(), allTags: false };

export function renderLog() {
  let list = S.exps.slice();
  if (ef.cat) list = list.filter((x) => x.cat === ef.cat);
  if (ef.q) {
    const q = ef.q.toLowerCase();
    list = list.filter((x) => (x.title + ' ' + (x.notes || '') + ' ' + (x.tags || []).join(' ')).toLowerCase().includes(q));
  }
  list = hasAllTags(list, ef.tags);
  list.sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')));
  const rows: TemplateResult[] = [];
  let last = '';
  list.forEach((x) => {
    const g = x.date ? new Date(x.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'No date';
    if (g !== last) {
      rows.push(html`<div class="grp">${g}</div>`);
      last = g;
    }
    const pl = placeById(x.placeId);
    const sub = x.cat + (pl ? ' · ' + pl.name : '') + (x.date ? ' · ' + fmtDate(x.date) : '') + (x.time ? ' ' + x.time : '') + (x.score ? ' · ' + x.score : '');
    rows.push(html`<div class="card" @click=${() => expModal(S.exps.find((e) => e.id === x.id))}><div class="grow"><div class="t">${x.title}</div><div class="s">${sub}</div></div><div class="score mono">${x.rating ? x.rating : '–'}</div></div>`);
  });
  render(
    html`<div class="bar"><h2>Experience log</h2><input type="search" id="eq" placeholder="Search" style="width:180px" .value=${live(ef.q)} @input=${(e: Event) => {
      ef.q = (e.target as HTMLInputElement).value;
      renderLog();
    }}><button class="btn accent" data-tour="add-exp" @click=${() => expModal()}>+ Log experience</button></div><div class="chips" style="margin-bottom:14px"><button class="chip${ef.cat === '' ? ' on' : ''}" @click=${() => { ef.cat = ''; renderLog(); }}>All</button>${CATS.map(
      (c) => html`<button class="chip${ef.cat === c ? ' on' : ''}" @click=${() => { ef.cat = c; renderLog(); }}>${c}</button>`,
    )}</div>${tagChips(S.exps, ef, renderLog)}${
      list.length ? nothing : S.exps.length ? html`<div class="empty">Nothing matches these filters.</div>` : html`<div class="empty">Nothing logged yet. Meals, hikes, rounds of disc golf, strangers who changed your day, all of it goes here.</div>`
    }${rows}`,
    $('#c-log'),
  );
}

export function expModal(existing?: Experience | null, prefill?: Partial<Experience>) {
  const isNew = !existing;
  const x: Experience = JSON.parse(
    JSON.stringify(
      existing ||
        Object.assign(
          { id: uid(), type: 'exp', title: '', cat: 'Food', placeId: '', date: new Date().toISOString().slice(0, 10), time: '', rating: 0, score: '', notes: '', tags: [] },
          prefill || {},
        ),
    ),
  );
  const ps = S.places.slice().sort((a, b) => a.name.localeCompare(b.name));
  modal(
    html`<h2>${isNew ? 'Log an experience' : 'Edit experience'}</h2><div class="f"><label>What happened</label><input type="text" id="xt" .value=${x.title} placeholder="Best shawarma of my life"></div><div class="two"><div class="f"><label>Type</label><select id="xc">${CATS.map((c) => html`<option>${c}</option>`)}</select></div><div class="f"><label>Place</label><select id="xp"><option value="">None</option>${ps.map((p) => html`<option value=${p.id}>${p.name}</option>`)}</select></div></div><div class="two"><div class="f"><label>Date</label><input type="date" id="xd" .value=${x.date}></div><div class="f"><label>Time</label><input type="time" id="xtm" .value=${x.time}></div></div><div class="f"><label>Rating</label><div class="ax" style="grid-template-columns:1fr 28px"><input type="range" min="0" max="10" step="1" id="xr" .value=${String(x.rating || 0)}><b id="xrv">${x.rating || '–'}</b></div></div><div class="f"><label id="xdl">Details</label><input type="text" id="xs" .value=${x.score} placeholder="Score, distance, price, anything short"></div><div class="f"><label>Notes</label><textarea id="xn" .value=${x.notes ?? ''}></textarea></div><div class="f"><label>Tags (comma separated)</label><input type="text" id="xtg" .value=${(x.tags || []).join(', ')}></div><div class="acts">${
      isNew ? nothing : html`<button class="btn danger" id="xdel">Delete</button>`
    }<span class="sp"></span><button class="btn ghost" id="xcancel">Cancel</button><button class="btn accent" id="xsave">Save</button></div>`,
    (box) => {
      const g = <T extends HTMLElement = HTMLInputElement>(id: string) => $<T>('#' + id, box);
      g<HTMLSelectElement>('xc').value = x.cat;
      g<HTMLSelectElement>('xp').value = x.placeId || '';
      const lab = () => {
        g('xdl').textContent = g<HTMLSelectElement>('xc').value === 'Disc golf' ? 'Score (e.g. -4 or 54)' : 'Details';
      };
      lab();
      g('xc').onchange = lab;
      g('xr').oninput = () => {
        g('xrv').textContent = +g('xr').value > 0 ? g('xr').value : '–';
      };
      g('xcancel').onclick = closeModal;
      tagPicker(g('xtg'));
      if (!isNew) {
        const del = g('xdel');
        del.onclick = () =>
          tapAgain(del, () => {
            removeItem('exps', x.id);
            closeModal();
          });
      }
      g('xsave').onclick = () => {
        const t = g('xt').value.trim();
        if (!t) { toast('Give it a title'); return; }
        x.title = t;
        x.cat = g<HTMLSelectElement>('xc').value;
        x.placeId = g<HTMLSelectElement>('xp').value;
        x.date = g('xd').value;
        x.time = g('xtm').value;
        x.rating = +g('xr').value;
        x.score = g('xs').value.trim();
        x.notes = g<HTMLTextAreaElement>('xn').value;
        x.tags = splitTags(g('xtg').value);
        upsert('exps', x);
        closeModal();
        toast('Logged');
      };
    },
  );
}
