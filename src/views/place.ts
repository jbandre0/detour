import { html, nothing, render } from 'lit-html';
import { RANK, TIERS, TLABEL } from '../constants';
import { cn, Geo } from '../map/geo';
import { select, zoomTo } from '../map/hit';
import { axes, placeById, removeItem, S, store, upsert, visitsOf } from '../state/state';
import { axesFor } from '../state/parks';
import { joinMonths, livedText, splitMonths } from '../state/summary';
import type { Place, Tier, Visit } from '../types';
import { closeModal, modal, tapAgain } from '../ui/modal';
import { radar } from '../ui/radar';
import { flagBox } from '../ui/flag';
import { backToPlaces, go, goSub } from '../ui/tabs';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { days, fmtDate, overall, uid } from '../utils/format';
import { bucketControls } from './bucket';
import { expModal } from './log';
import { placeModal } from './places';
import { tripModal } from './trips';
import { cleanLink, LINK_ERROR, linkLabel, safeHref } from '../utils/links';
import { ICONS } from '../ui/icons';

/** Open a place's page (Places tab, #places/<id>). */
export const openPlace = (id: string) => goSub('places', id);

const dateRange = (a: string, b: string) => (a ? fmtDate(a) + (b && b !== a ? ' – ' + fmtDate(b) : '') : b ? 'until ' + fmtDate(b) : 'No dates');
const visitLen = (v: Visit) =>
  v.tier === 'live' ? livedText(v.monthsLived) : v.nights !== '' && v.nights != null ? v.nights + ' night' + (+v.nights === 1 ? '' : 's') : '';
const byDateDesc = (a: Visit, b: Visit) => (b.start || b.end || '').localeCompare(a.start || a.end || '');

export function renderPlacePage(id: string) {
  const el = $('#c-places');
  const p = placeById(id);
  if (!p) {
    render(html`<div class="bar"><button class="btn ghost sm" @click=${backToPlaces}>← Places</button></div><div class="empty">That place no longer exists.</div>`, el);
    return;
  }
  const visits = visitsOf(p.id).sort(byDateDesc);
  const exps = S.exps.filter((x) => x.placeId === p.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const trips = S.trips.filter((t) => (t.placeIds || []).includes(p.id) || visits.some((v) => v.tripId === t.id)).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  // Every photo album linked to this place, from its visits and its trips (one entry per link).
  const albums: { href: string; title: string; service: string }[] = [];
  const seenAlbum = new Set<string>();
  const addAlbum = (url: string | undefined, title: string) => {
    const href = safeHref(url);
    if (!href || seenAlbum.has(href)) return;
    seenAlbum.add(href);
    albums.push({ href, title, service: linkLabel(href) });
  };
  const visitTitle = (v: Visit) => S.trips.find((t) => t.id === v.tripId)?.name || (v.start || v.end ? dateRange(v.start, v.end) : 'A visit');
  visits.forEach((v) => addAlbum(v.photoUrl, visitTitle(v)));
  trips.forEach((t) => addAlbum(t.photoUrl, t.name));
  const o = overall(p.ratings);
  const where = [p.regionName, cn(p.country)].filter(Boolean).join(', ');
  const totals = [
    visits.length ? visits.length + ' visit' + (visits.length > 1 ? 's' : '') : '',
    p.nights !== '' && p.nights != null && +p.nights ? p.nights + ' nights' : '',
    p.tier === 'live' || p.years || p.months ? livedText(joinMonths(p.years, p.months)) + (p.years || p.months ? ' lived' : '') : '',
  ].filter(Boolean);

  render(
    html`<div class="bar"><button class="btn ghost sm" @click=${backToPlaces}>← Places</button><span class="sp" style="flex:1"></span><button class="btn ghost sm" @click=${() => placeModal(p)}>Edit details</button></div>
      <div class="phead">
        ${flagBox(p.country, 'lg')}<div class="grow"><h2>${p.name}</h2><div class="s">${where}${totals.length ? ' · ' + totals.join(' · ') : ''}</div></div>
        ${p.tier ? html`<span class="pill ${p.tier === 'want' ? 'want' : 't-' + p.tier}">${TLABEL[p.tier]}</span>` : html`<span class="pill none">No status</span>`}
      </div>
      <div class="acts-row">
        <button class="btn accent sm" @click=${() => visitModal(p.id)}>+ Add visit</button>
        <button class="btn ghost sm" @click=${() => expModal(null, { placeId: p.id })}>+ Log experience here</button>
        <button class="btn ghost sm" @click=${() => showOnMap(p)}>Show on map</button>
      </div>
      <div class="sec"><h3>Visits</h3>${
        visits.length
          ? visits.map((v) => {
              const trip = v.tripId ? S.trips.find((t) => t.id === v.tripId) : undefined;
              return html`<div class="vrow" @click=${() => visitModal(p.id, v)}>
                <span class="pill t-${v.tier}">${TLABEL[v.tier]}</span>
                <div class="grow"><div>${dateRange(v.start, v.end)}${visitLen(v) ? html` · <b>${visitLen(v)}</b>` : nothing}</div>
                  ${trip || v.notes ? html`<div class="s">${trip ? 'Trip: ' + trip.name : ''}${trip && v.notes ? ' · ' : ''}${v.notes}</div>` : nothing}</div>
                <span class="s">Edit</span></div>`;
            })
          : html`<div class="s" style="color:var(--muted);margin-bottom:8px">No visits yet. Add one for each time you were here: a stay, a day trip, or a stretch you lived here. You can add as many as you like.</div>
              <label class="wl"><input type="checkbox" .checked=${!!p.wishlist} @change=${(e: Event) => {
                p.wishlist = (e.target as HTMLInputElement).checked;
                upsert('places', p);
              }}> On my wishlist (want to go)</label>${p.wishlist ? html`<div class="lbl" style="margin-top:12px">Bucket list</div>${bucketControls(p)}` : nothing}`
      }</div>
      ${albums.length
        ? html`<div class="sec"><h3>Photo albums</h3>${albums.map(
            (a) => html`<a class="album" href=${a.href} target="_blank" rel="noopener noreferrer">${ICONS.photos}<span class="grow"><span class="at">${a.title}</span><span class="svc">${a.service}</span></span><span class="go">Open ↗</span></a>`,
          )}</div>`
        : nothing}
      ${o || Object.keys(p.ratings || {}).length
        ? html`<div class="sec"><h3>Ratings${o ? html` · <span class="mono">${o.toFixed(1)}</span>` : nothing}</h3><div class="radar-wrap">${radar(p.ratings, 260, axesFor(p, axes()))}</div>${axesFor(p, axes())
            .filter((a) => p.ratings[a.id] > 0)
            .map((a) => html`<div class="hb"><span>${a.name}</span><i style="width:${p.ratings[a.id] * 10}%"></i><em class="mono">${p.ratings[a.id]}</em></div>`)}</div>`
        : nothing}
      ${p.notes || (p.tags || []).length
        ? html`<div class="sec"><h3>Notes</h3>${p.notes ? html`<div class="notes">${p.notes}</div>` : nothing}${(p.tags || []).length ? html`<div class="chips" style="margin-top:8px">${p.tags.map((t) => html`<span class="chip">${t}</span>`)}</div>` : nothing}</div>`
        : nothing}
      ${exps.length
        ? html`<div class="sec"><h3>Experiences here</h3>${exps.map(
            (x) => html`<div class="vrow" @click=${() => expModal(x)}><div class="grow"><div>${x.title}</div><div class="s">${x.cat}${x.date ? ' · ' + fmtDate(x.date) : ''}</div></div><span class="score mono">${x.rating || '–'}</span></div>`,
          )}</div>`
        : nothing}
      ${trips.length
        ? html`<div class="sec"><h3>Trips</h3>${trips.map(
            (t) => html`<div class="vrow" @click=${() => tripModal(t)}><div class="grow"><div>${t.name}</div><div class="s">${dateRange(t.start, t.end)}</div></div></div>`,
          )}</div>`
        : nothing}`,
    el,
  );
}

function showOnMap(p: Place) {
  go('map');
  const r = p.regionKey ? Geo.a1ByK.get(p.regionKey) : undefined;
  const c = Geo.a0ByC.get(p.country) || (r ? Geo.a0ByC.get(r.properties.c) : undefined);
  if (!c && !r) return;
  requestAnimationFrame(() => {
    if (c) select(c, r || null);
    zoomTo(r || c!);
  });
}

/** A country-level place (no region) also shades its country, like before visits existed. */
function bumpCountryMark(p: Place, tier: Tier) {
  if (p.regionKey) return;
  const cur = RANK[S.marks.countries[p.country]] || 0;
  if (RANK[tier] > cur) {
    S.marks.countries[p.country] = tier;
    store.put(S.marks);
  }
}

export const newVisit = (placeId: string, prefill?: Partial<Visit>): Visit => ({
  id: uid(), type: 'visit', placeId, tripId: '', tier: 'stay', start: '', end: '', nights: '', monthsLived: '', notes: '', ...prefill,
});

/** The tier / dates / length fields, shared by the visit editor and "Been there" on a new place. */
export function visitFields(v: Visit, ids: { pre: string }) {
  const id = (s: string) => ids.pre + s;
  const lived = v.monthsLived === '' || v.monthsLived == null ? null : splitMonths(+v.monthsLived);
  return html`<div class="two"><div class="f"><label>How long</label><select id=${id('tier')}>${TIERS.map(
    (t) => html`<option value=${t.id} ?selected=${t.id === v.tier}>${t.label}</option>`,
  )}</select></div><div><div class="f" id=${id('nw')}><label>Nights</label><input type="number" id=${id('nights')} min="0" step="1" .value=${String(v.nights ?? '')}></div><div class="f" id=${id('yw')} style="display:none"><label>Time lived</label><div class="two"><input type="number" id=${id('years')} min="0" step="any" placeholder="Years" .value=${lived ? String(lived.years || '') : ''}><input type="number" id=${id('months')} min="0" step="any" placeholder="Months" .value=${lived ? String(lived.months || '') : ''}></div></div></div></div><div class="two"><div class="f"><label id=${id('sl')}>From</label><input type="date" id=${id('start')} .value=${v.start}></div><div class="f" id=${id('ew')}><label>To</label><input type="date" id=${id('end')} .value=${v.end}></div></div>`;
}

/** Wire the shared fields: show nights or years/months, suggest nights from the dates. */
export function wireVisitFields(box: HTMLElement, pre: string) {
  const g = (s: string) => $<HTMLInputElement>('#' + pre + s, box);
  const sync = () => {
    const live = g('tier').value === 'live';
    // A day trip is one day: one date, no nights, and the end is the start (no second date to pick).
    const day = g('tier').value === 'day';
    if (day) g('end').value = g('start').value;
    g('nw').style.display = live || day ? 'none' : '';
    g('yw').style.display = live ? '' : 'none';
    g('ew').style.display = day ? 'none' : '';
    g('sl').textContent = day ? 'Date' : 'From';
    const d = days(g('start').value, g('end').value);
    g('nights').placeholder = d > 1 ? String(d - 1) + ' (from dates)' : '';
  };
  sync();
  g('tier').addEventListener('change', sync);
  g('start').addEventListener('change', sync);
  g('end').addEventListener('change', sync);
}

/** Read the shared fields into `v`. Returns an error message, or null. */
export function readVisitFields(box: HTMLElement, pre: string, v: Visit): string | null {
  const g = (s: string) => $<HTMLInputElement>('#' + pre + s, box);
  v.tier = g('tier').value as Tier;
  v.start = g('start').value;
  v.end = v.tier === 'day' ? v.start : g('end').value; // a day trip is one day
  if (v.start && v.end && v.end < v.start) return 'The end date is before the start date';
  if (v.tier === 'live') {
    v.monthsLived = joinMonths(g('years').value, g('months').value);
    v.nights = '';
  } else {
    const d = days(v.start, v.end);
    v.nights = v.tier !== 'day' && g('nights').value !== '' ? Math.max(0, Math.round(+g('nights').value)) : d > 1 ? d - 1 : '';
    v.monthsLived = '';
  }
  return null;
}

/** Save a visit and keep the place consistent (a visited place is no longer on the wishlist). */
export function saveVisit(v: Visit) {
  const p = placeById(v.placeId);
  if (p && p.wishlist) {
    p.wishlist = false;
    store.put(p);
  }
  if (p) bumpCountryMark(p, v.tier);
  // A visit on a trip puts the place on that trip's route (at the end).
  const trip = v.tripId ? S.trips.find((t) => t.id === v.tripId) : undefined;
  if (trip && !(trip.placeIds || []).includes(v.placeId)) {
    trip.placeIds = [...(trip.placeIds || []), v.placeId];
    store.put(trip);
  }
  upsert('visits', v);
}

export function visitModal(placeId: string, existing?: Visit | null, prefill?: Partial<Visit>) {
  const p = placeById(placeId);
  if (!p) return;
  const isNew = !existing;
  const v: Visit = JSON.parse(JSON.stringify(existing || newVisit(placeId, prefill)));
  const trips = S.trips.slice().sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  modal(
    html`<h2>${isNew ? 'Add a visit' : 'Edit visit'}</h2><div class="s" style="color:var(--muted);margin:-6px 0 12px">${p.name}</div>
      ${visitFields(v, { pre: 'v' })}
      <div class="f"><label>Trip (optional)</label><select id="vtrip"><option value="">None</option>${trips.map(
        (t) => html`<option value=${t.id} ?selected=${t.id === v.tripId}>${t.name}${t.start ? ' (' + t.start.slice(0, 4) + ')' : ''}</option>`,
      )}</select></div>
      <div class="f"><label>Photo album link (optional)</label><input type="text" id="vphoto" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" .value=${v.photoUrl ?? ''} placeholder="Paste a Google Photos or Apple Photos link"></div>
      <div class="f"><label>Notes</label><textarea id="vnotes" .value=${v.notes ?? ''}></textarea></div>
      <div class="acts">${isNew ? nothing : html`<button class="btn danger" id="vdel">Delete</button>`}<span class="sp"></span><button class="btn ghost" id="vcancel">Cancel</button><button class="btn accent" id="vsave">Save</button></div>`,
    (box) => {
      const g = <T extends HTMLElement = HTMLInputElement>(s: string) => $<T>('#' + s, box);
      wireVisitFields(box, 'v');
      // Picking a trip fills empty dates from it.
      g<HTMLSelectElement>('vtrip').onchange = () => {
        const t = S.trips.find((x) => x.id === g<HTMLSelectElement>('vtrip').value);
        if (!t) return;
        if (!g('vstart').value && t.start) g('vstart').value = t.start;
        if (!g('vend').value && t.end) g('vend').value = t.end;
        g('vstart').dispatchEvent(new Event('change'));
      };
      g('vcancel').onclick = closeModal;
      if (!isNew) {
        const del = g('vdel');
        del.onclick = () =>
          tapAgain(del, () => {
            removeItem('visits', v.id);
            closeModal();
          });
      }
      g('vsave').onclick = () => {
        const err = readVisitFields(box, 'v', v);
        if (err) {
          toast(err);
          return;
        }
        const link = cleanLink(g('vphoto').value);
        if (link === null) {
          toast(LINK_ERROR);
          return;
        }
        v.photoUrl = link;
        v.tripId = g<HTMLSelectElement>('vtrip').value;
        v.notes = g<HTMLTextAreaElement>('vnotes').value;
        saveVisit(v);
        closeModal();
        toast(isNew ? 'Visit added' : 'Visit saved');
      };
    },
  );
}
