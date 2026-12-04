import { html, nothing, render } from 'lit-html';
import { repeat } from 'lit-html/directives/repeat.js';
import { TIERS } from '../constants';
import { cn } from '../map/geo';
import { fold, moveItem } from '../state/search';
import { placeById, removeItem, S, upsert } from '../state/state';
import type { Tier, Trip, Visit } from '../types';
import { newVisit, openPlace, saveVisit } from './place';
import { closeModal, modal, tapAgain } from '../ui/modal';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { days, fmtDate, splitTags, uid } from '../utils/format';
import { ICONS } from '../ui/icons';
import { cleanLink, LINK_ERROR, linkLabel, safeHref } from '../utils/links';
import { money, tripCosts } from '../state/costs';
import { costsEditor } from './costs';

export function renderTrips() {
  const list = S.trips.slice().sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  render(
    html`<div class="bar"><h2>Trips</h2><button class="btn accent" data-tour="add-trip" @click=${() => tripModal()}>+ New trip</button></div>${
      list.length ? nothing : html`<div class="empty">No trips yet. A trip groups places, dates, spending, languages used and a journal.</div>`
    }${list.map((t) => {
      const d = days(t.start, t.end);
      const names = (t.placeIds || []).map((id) => placeById(id)?.name).filter(Boolean) as string[];
      const when = fmtDate(t.start) + (t.end ? ' to ' + fmtDate(t.end) : '') + (d ? ' · ' + d + ' day' + (d > 1 ? 's' : '') : '');
      const album = safeHref(t.photoUrl);
      const c = tripCosts(t);
      const route = names.length ? names.slice(0, 4).join(' → ') + (names.length > 4 ? ' +' + (names.length - 4) : '') : '';
      return html`<div class="card" @click=${() => tripModal(S.trips.find((x) => x.id === t.id))}><div class="grow"><div class="t">${t.name}</div><div class="s">${when}</div>${route ? html`<div class="s route">${route}</div>` : nothing}${
        album ? html`<a class="albumlink" href=${album} target="_blank" rel="noopener noreferrer" @click=${(e: Event) => e.stopPropagation()}>${ICONS.photos}${linkLabel(album)}</a>` : nothing
      }</div>${
        c.actual
          ? html`<div class="s mono" style="text-align:right"><div class=${c.budget && c.actual > c.budget ? 'over' : ''}>${money(c.actual, c.currency)}</div>${c.budget ? html`<div>of ${money(c.budget, c.currency)}</div>` : nothing}${c.perDay ? html`<div>${money(c.perDay, c.currency)}/day</div>` : nothing}</div>`
          : nothing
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
    html`<h2>${isNew ? 'New trip' : 'Edit trip'}</h2><div class="f"><label>Name</label><input type="text" id="tn" .value=${t.name} placeholder="Morocco, summer 2027"></div><div class="two"><div class="f"><label>Start</label><input type="date" id="ts" .value=${t.start}></div><div class="f"><label>End</label><input type="date" id="te" .value=${t.end}></div></div><div class="f"><label>Route</label><div class="s" style="color:var(--muted);font-size:13px;margin-bottom:6px">Drag ⠿ (or use ▲▼) to put the stops in order. Pick how long you were at each stop to log it as a visit.</div><div id="itin"></div><div class="addstop"><input type="search" id="tadd" placeholder="Add a place to this trip…" autocomplete="off"><div class="sl" id="tadds" style="display:none"></div></div></div><div class="f"><label>Photo album link (optional)</label><input type="text" id="tphoto" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" .value=${t.photoUrl ?? ''} placeholder="Paste a Google Photos or Apple Photos link"></div><div class="two"><div class="f"><label>Total cost (when no expenses)</label><input type="number" id="tc" min="0" step="any" .value=${String(t.cost ?? '')}></div><div class="f"><label>Currency</label><input type="text" id="tcur" .value=${t.currency ?? ''}></div></div><div id="tcosts"></div><div class="f"><label>Transport</label><input type="text" id="tt" .value=${t.transport ?? ''} placeholder="Flights, trains, rental car…"></div><div class="f"><label>Languages used (comma separated)</label><input type="text" id="tl" .value=${(t.languages || []).join(', ')}></div><div class="f"><label>Words and phrases picked up</label><textarea id="tw" .value=${t.words ?? ''}></textarea></div><div class="f"><label>Journal</label><textarea id="tj" style="min-height:120px" .value=${t.notes ?? ''}></textarea></div><div id="tx"></div><div class="acts">${
      isNew ? nothing : html`<button class="btn danger" id="tdel">Delete</button>`
    }<span class="sp"></span><button class="btn ghost" id="tcancel">Cancel</button><button class="btn accent" id="tsave">Save</button></div>`,
    (box) => {
      const g = <T extends HTMLElement = HTMLInputElement>(id: string) => $<T>('#' + id, box);
      const itin = itinerary(box, t);
      const costs = costsEditor(g('tcosts'), t, () => ({ currency: g('tcur').value, start: g('ts').value, end: g('te').value, cost: g('tc').value }));
      for (const id of ['tc', 'tcur', 'ts', 'te']) g(id).addEventListener('change', costs.refresh);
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
        const link = cleanLink(g('tphoto').value);
        if (link === null) { toast(LINK_ERROR); return; }
        t.photoUrl = link;
        t.name = n;
        t.start = g('ts').value;
        t.end = g('te').value;
        t.placeIds = itin.stops();
        t.cost = g('tc').value;
        t.currency = g('tcur').value.trim();
        const c = costs.read();
        t.budget = c.budget;
        t.expenses = c.expenses;
        t.transport = g('tt').value;
        t.languages = splitTags(g('tl').value);
        t.words = g<HTMLTextAreaElement>('tw').value;
        t.notes = g<HTMLTextAreaElement>('tj').value;
        upsert('trips', t);
        const logged = itin.saveVisits(t);
        closeModal();
        toast('Saved ' + n + (logged ? ' · ' + logged + ' visit' + (logged > 1 ? 's' : '') + ' logged' : ''));
      };
    },
  );
}

/**
 * The ordered route inside the trip editor: drag by the handle (pointer events, so it works on
 * touch screens), ▲▼ buttons as a fallback, search to add a stop, and a visit tier per stop.
 * Nothing is saved until the trip's Save button.
 */
function itinerary(box: HTMLElement, t: Trip) {
  const el = $('#itin', box);
  let stops = (t.placeIds || []).filter((id) => placeById(id));
  /** This trip's existing visit per place. */
  const visitOf = new Map<string, Visit>(S.visits.filter((v) => v.tripId === t.id).map((v) => [v.placeId, v]));
  // Places visited on this trip but missing from the route (e.g. linked from the place page): add them.
  for (const id of visitOf.keys()) if (!stops.includes(id) && placeById(id)) stops.push(id);
  const tierOf = new Map<string, Tier | ''>(stops.map((id) => [id, visitOf.get(id)?.tier ?? '']));
  let drag: number | null = null;

  const draw = () => {
    render(
      html`${stops.length
        ? html`<div class="itin${drag != null ? ' dragging' : ''}">${repeat(
            stops,
            (id) => id,
            (id, i) => {
              const p = placeById(id)!;
              const has = visitOf.has(id);
              return html`<div class="irow${drag === i ? ' lifted' : ''}" data-i=${i}>
                <span class="handle" data-handle title="Drag to reorder">⠿</span><span class="num mono">${i + 1}</span>
                <div class="grow"><span class="pn" @click=${() => openPlace(id)}>${p.name}</span> <small>${cn(p.country)}</small></div>
                <select data-tier=${id} title="How long you were there on this trip" @change=${(e: Event) => tierOf.set(id, (e.target as HTMLSelectElement).value as Tier | '')}>
                  ${has ? nothing : html`<option value="" ?selected=${!tierOf.get(id)}>No visit</option>`}
                  ${TIERS.map((x) => html`<option value=${x.id} ?selected=${tierOf.get(id) === x.id}>${x.label}</option>`)}
                </select>
                <button type="button" class="ib" title="Move up" ?disabled=${i === 0} @click=${() => { stops = moveItem(stops, i, i - 1); draw(); }}>▲</button>
                <button type="button" class="ib" title="Move down" ?disabled=${i === stops.length - 1} @click=${() => { stops = moveItem(stops, i, i + 1); draw(); }}>▼</button>
                <button type="button" class="ib" title="Remove from this trip" @click=${() => { stops = stops.filter((x) => x !== id); draw(); }}>✕</button>
              </div>`;
            },
          )}</div>${stops.some((id) => !tierOf.get(id))
            ? html`<button type="button" class="btn ghost sm" style="margin-top:6px" @click=${() => {
                stops.forEach((id) => { if (!tierOf.get(id)) tierOf.set(id, 'stay'); });
                draw();
              }}>Log visits for all (as Stayed)</button>`
            : nothing}`
        : html`<div class="s" style="color:var(--muted);font-size:14px;margin-bottom:6px">No stops yet.</div>`}`,
      el,
    );
  };

  // Drag: capture on the list container (rows move in the DOM, the container does not).
  el.addEventListener('pointerdown', (e) => {
    const h = (e.target as HTMLElement).closest('[data-handle]');
    const row = h?.closest<HTMLElement>('.irow');
    if (!h || !row) return;
    e.preventDefault();
    drag = +row.dataset.i!;
    el.setPointerCapture(e.pointerId);
    draw();
  });
  el.addEventListener('pointermove', (e) => {
    if (drag == null) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.irow');
    if (!over || !el.contains(over)) return;
    const j = +over.dataset.i!;
    if (j !== drag) {
      stops = moveItem(stops, drag, j);
      drag = j;
      draw();
    }
  });
  const end = () => {
    if (drag == null) return;
    drag = null;
    draw();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  // Add a stop.
  const inp = $<HTMLInputElement>('#tadd', box);
  const sl = $('#tadds', box);
  const suggest = () => {
    const q = fold(inp.value.trim());
    const res = q
      ? S.places.filter((p) => !stops.includes(p.id) && fold(p.name + ' ' + p.regionName + ' ' + cn(p.country)).includes(q)).slice(0, 8)
      : [];
    sl.style.display = res.length ? 'block' : 'none';
    render(
      html`${res.map(
        (p) => html`<div @click=${() => {
          stops = [...stops, p.id];
          tierOf.set(p.id, '');
          inp.value = '';
          sl.style.display = 'none';
          draw();
          inp.focus();
        }}>${p.name} <small style="color:var(--muted)">${[p.regionName, cn(p.country)].filter(Boolean).join(', ')}</small></div>`,
      )}`,
      sl,
    );
  };
  inp.addEventListener('input', suggest);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      (sl.firstElementChild as HTMLElement | null)?.click();
    }
  });

  draw();
  return {
    stops: () => stops.slice(),
    /** Create / update this trip's visits from the tier picked per stop. Returns how many were created. */
    saveVisits(trip: Trip): number {
      let created = 0;
      for (const id of stops) {
        const tier = tierOf.get(id);
        const ex = visitOf.get(id);
        if (ex && tier && ex.tier !== tier) saveVisit({ ...ex, tier });
        else if (!ex && tier) {
          // A day trip is one day (the trip's first day; edit it on the place page), anything longer spans the trip.
          saveVisit(newVisit(id, { tripId: trip.id, tier, start: trip.start, end: tier === 'day' ? trip.start : trip.end }));
          created++;
        }
      }
      // Removed from the route: keep the visit, just unlink it from this trip.
      for (const [id, v] of visitOf) if (!stops.includes(id)) upsert('visits', { ...v, tripId: '' });
      return created;
    },
  };
}
