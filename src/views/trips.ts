import { html, nothing, render } from 'lit-html';
import { cn } from '../map/geo';
import { placeById, removeItem, S, upsert } from '../state/state';
import type { Trip } from '../types';
import { closeModal, modal, tapAgain } from '../ui/modal';
import { toast } from '../ui/toast';
import { $, $$ } from '../utils/dom';
import { days, fmtDate, splitTags, uid } from '../utils/format';

export function renderTrips() {
  const list = S.trips.slice().sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  render(
    html`<div class="bar"><h2>Trips</h2><button class="btn accent" @click=${() => tripModal()}>+ New trip</button></div>${
      list.length ? nothing : html`<div class="empty">No trips yet. A trip groups places, dates, spending, languages used and a journal.</div>`
    }${list.map((t) => {
      const d = days(t.start, t.end);
      const names = (t.placeIds || []).map((id) => placeById(id)?.name).filter(Boolean) as string[];
      const sub =
        fmtDate(t.start) + (t.end ? ' to ' + fmtDate(t.end) : '') + (d ? ' · ' + d + ' day' + (d > 1 ? 's' : '') : '') +
        (names.length ? ' · ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '') : '');
      return html`<div class="card" @click=${() => tripModal(S.trips.find((x) => x.id === t.id))}><div class="grow"><div class="t">${t.name}</div><div class="s">${sub}</div></div>${
        t.cost ? html`<div class="s mono">${(t.currency || '') + ' ' + Number(t.cost).toLocaleString()}</div>` : nothing
      }</div>`;
    })}`,
    $('#c-trips'),
  );
}

export function tripModal(existing?: Trip | null) {
  const isNew = !existing;
  const t: Trip = JSON.parse(
    JSON.stringify(
      existing || { id: uid(), type: 'trip', name: '', start: '', end: '', placeIds: [], transport: '', cost: '', currency: S.cfg.currency, languages: [], words: '', notes: '' },
    ),
  );
  const ps = S.places.slice().sort((a, b) => a.name.localeCompare(b.name));
  modal(
    html`<h2>${isNew ? 'New trip' : 'Edit trip'}</h2><div class="f"><label>Name</label><input type="text" id="tn" .value=${t.name} placeholder="Morocco, summer 2027"></div><div class="two"><div class="f"><label>Start</label><input type="date" id="ts" .value=${t.start}></div><div class="f"><label>End</label><input type="date" id="te" .value=${t.end}></div></div><div class="f"><label>Places on this trip</label>${
      ps.length
        ? html`<div class="checks" id="tp">${ps.map(
            (p) => html`<label><input type="checkbox" value=${p.id} ?checked=${(t.placeIds || []).includes(p.id)}>${p.name} <small style="color:var(--muted)">${cn(p.country)}</small></label>`,
          )}</div>`
        : html`<div class="s" style="color:var(--muted)">Add places first, then link them here.</div>`
    }</div><div class="two"><div class="f"><label>Total cost</label><input type="number" id="tc" min="0" step="any" .value=${String(t.cost ?? '')}></div><div class="f"><label>Currency</label><input type="text" id="tcur" .value=${t.currency ?? ''}></div></div><div class="f"><label>Transport</label><input type="text" id="tt" .value=${t.transport ?? ''} placeholder="Flights, trains, rental car…"></div><div class="f"><label>Languages used (comma separated)</label><input type="text" id="tl" .value=${(t.languages || []).join(', ')}></div><div class="f"><label>Words and phrases picked up</label><textarea id="tw" .value=${t.words ?? ''}></textarea></div><div class="f"><label>Journal</label><textarea id="tj" style="min-height:120px" .value=${t.notes ?? ''}></textarea></div><div id="tx"></div><div class="acts">${
      isNew ? nothing : html`<button class="btn danger" id="tdel">Delete</button>`
    }<span class="sp"></span><button class="btn ghost" id="tcancel">Cancel</button><button class="btn accent" id="tsave">Save</button></div>`,
    (box) => {
      const g = <T extends HTMLElement = HTMLInputElement>(id: string) => $<T>('#' + id, box);
      const during = () => {
        const a = g('ts').value, b = g('te').value;
        if (!a || !b) {
          render(nothing, g('tx'));
          return;
        }
        const l = S.exps.filter((x) => x.date >= a && x.date <= b).sort((p, q) => p.date.localeCompare(q.date));
        render(
          l.length
            ? html`<div class="lbl">Logged during these dates</div>${l.map((x) => html`<div style="font-size:14px;margin:3px 0">${fmtDate(x.date) + ' · ' + x.title + (x.rating ? ' (' + x.rating + ')' : '')}</div>`)}`
            : nothing,
          g('tx'),
        );
      };
      during();
      g('ts').onchange = during;
      g('te').onchange = during;
      g('tcancel').onclick = closeModal;
      if (!isNew) {
        const del = g('tdel');
        del.onclick = () =>
          tapAgain(del, () => {
            removeItem('trips', t.id);
            closeModal();
          });
      }
      g('tsave').onclick = () => {
        const n = g('tn').value.trim();
        if (!n) { toast('Name the trip'); return; }
        t.name = n;
        t.start = g('ts').value;
        t.end = g('te').value;
        const tp = box.querySelector<HTMLElement>('#tp');
        t.placeIds = tp ? $$<HTMLInputElement>('input:checked', tp).map((i) => i.value) : [];
        t.cost = g('tc').value;
        t.currency = g('tcur').value.trim();
        t.transport = g('tt').value;
        t.languages = splitTags(g('tl').value);
        t.words = g<HTMLTextAreaElement>('tw').value;
        t.notes = g<HTMLTextAreaElement>('tj').value;
        upsert('trips', t);
        closeModal();
        toast('Saved ' + n);
      };
    },
  );
}
