import { html, nothing, render } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { STATUS_CHOICES, TLABEL } from '../constants';
import { cn, Geo, locate, regionFor } from '../map/geo';
import { axes, placeById, removeItem, S, upsert, visitsOf } from '../state/state';
import type { Place } from '../types';
import { flagBox } from '../ui/flag';
import { go, route } from '../ui/tabs';
import { tagChips } from '../ui/tagFilter';
import { hasAllTags } from '../state/search';
import { newVisit, openPlace, readVisitFields, renderPlacePage, saveVisit, visitFields, wireVisitFields } from './place';
import { closeModal, modal, tapAgain } from '../ui/modal';
import { radar } from '../ui/radar';
import { tagPicker } from '../ui/tagPicker';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { fmtDate, livedStr, overall, splitTags, uid } from '../utils/format';
import { parseCoords } from '../utils/coords';

export const pf = { q: '', tier: '', sort: 'recent' as 'recent' | 'rating' | 'name', tags: new Set<string>(), allTags: false };

export function renderPlaces() {
  const r = route();
  if (r.tab === 'places' && r.sub) return renderPlacePage(r.sub);
  let list = S.places.slice();
  if (pf.tier) list = list.filter((p) => p.tier === pf.tier);
  if (pf.q) {
    const q = pf.q.toLowerCase();
    list = list.filter((p) => (p.name + ' ' + p.regionName + ' ' + cn(p.country)).toLowerCase().includes(q));
  }
  list = hasAllTags(list, pf.tags);
  const cmp = {
    recent: (a: Place, b: Place) => (b.lastVisit || b.firstVisit || '').localeCompare(a.lastVisit || a.firstVisit || ''),
    rating: (a: Place, b: Place) => overall(b.ratings) - overall(a.ratings),
    name: (a: Place, b: Place) => a.name.localeCompare(b.name),
  };
  list.sort(cmp[pf.sort]);
  render(
    html`<div class="bar"><h2>Places</h2><input type="search" id="pq" placeholder="Search" style="width:180px" .value=${live(pf.q)} @input=${(e: Event) => {
      pf.q = (e.target as HTMLInputElement).value;
      renderPlaces();
    }}><select id="ps" style="width:130px" .value=${pf.sort} @change=${(e: Event) => {
      pf.sort = (e.target as HTMLSelectElement).value as typeof pf.sort;
      renderPlaces();
    }}><option value="recent">Most recent</option><option value="rating">Top rated</option><option value="name">A to Z</option></select><button class="btn accent" @click=${() => placeModal(null, undefined, { open: true })}>+ Add place</button></div><div class="chips" style="margin-bottom:14px">${STATUS_CHOICES.map(
      (t) => html`<button class="chip${pf.tier === t ? ' on' : ''}" @click=${() => {
        pf.tier = t;
        renderPlaces();
      }}>${t ? TLABEL[t] : 'All'}</button>`,
    )}</div>${tagChips(S.places, pf, renderPlaces)}${
      list.length
        ? list.map((p) => {
            const o = overall(p.ratings);
            const nv = visitsOf(p.id).length;
            const sub =
              [p.regionName, cn(p.country)].filter(Boolean).join(', ') +
              (p.lastVisit || p.firstVisit ? ' · ' + fmtDate(p.lastVisit || p.firstVisit) : '') +
              (livedStr(p) ? ' · ' + livedStr(p) : '') +
              (nv > 1 ? ' · ' + nv + ' visits' : '');
            return html`<div class="card" @click=${() => openPlace(p.id)}>${flagBox(p.country)}<div class="grow"><div class="t">${p.name}</div><div class="s">${sub}</div></div><div class="side">${
              p.tier ? html`<span class="pill ${p.tier === 'want' ? 'want' : 't-' + p.tier}">${TLABEL[p.tier]}</span>` : nothing
            }<div class="score mono">${o ? o.toFixed(1) : '–'}</div></div></div>`;
          })
        : S.places.length
          ? html`<div class="empty">No places match these filters.</div>`
          : html`<div class="empty">No places yet. Add one here, or tap the map and shade a country or state to start.</div>`
    }`,
    $('#c-places'),
  );
}

const newPlace = (): Place => ({
  id: uid(), type: 'place', name: '', country: '', regionKey: '', regionName: '', lon: null, lat: null, wishlist: false,
  tier: '', firstVisit: '', lastVisit: '', nights: '', ratings: {}, notes: '', tags: [], elo: 1500, matches: 0,
});

/**
 * Add or edit a place's details. Visits are edited on the place page; a new place can record
 * its first visit here ("Been there") or go on the wishlist ("Want to go").
 * `opts.open` opens the place page after creating it.
 */
export function placeModal(existing?: Place | null, prefill?: Partial<Place>, opts: { open?: boolean } = {}) {
  const isNew = !existing;
  const first = newVisit('');
  let been = true;
  const p: Place = JSON.parse(JSON.stringify(existing || Object.assign(newPlace(), prefill || {})));
  const countries = Geo.a0.slice().sort((a, b) => a.properties.n.localeCompare(b.properties.n));
  modal(
    html`<h2>${isNew ? 'Add a place' : 'Edit place'}</h2>${
      isNew
        ? html`<div class="f"><label>Find a city</label><input type="search" id="pcity" placeholder="Start typing a city, e.g. Marrakesh" autocomplete="off"><div class="sl" id="pcs" style="display:none"></div></div>`
        : nothing
    }<div class="f"><label>Name</label><input type="text" id="pname" .value=${p.name}></div><div class="f"><label>Paste coordinates (optional)</label><input type="text" id="pcoord" inputmode="text" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="From Google Maps, e.g. 33°31′20″N, 5°06′42″W"><div class="hint" id="pcoordhint"></div></div><div class="two"><div class="f"><label>Country</label><select id="pcountry"><option value="">Choose…</option>${countries.map(
      (f) => html`<option value=${f.properties.c}>${f.properties.n}</option>`,
    )}</select></div><div class="f"><label>State / province</label><select id="pregion"></select></div></div>${
      isNew
        ? html`<div class="seg" id="pbeen" style="margin:4px 0 10px"><button type="button" class="on" data-been="1">Been there</button><button type="button" class="w" data-been="0">Want to go</button></div><div id="pfirstv">${visitFields(first, { pre: 'pv' })}</div>`
        : nothing
    }<div class="f" id="ppin" style="font-size:13px;color:var(--muted)"></div><div class="lbl">Ratings (0 = not rated)</div><div id="prad"></div><div id="pax"></div><div class="f" style="margin-top:10px"><label>Notes</label><textarea id="pnotes" .value=${p.notes ?? ''}></textarea></div><div class="f"><label>Tags (comma separated)</label><input type="text" id="ptags" .value=${(p.tags || []).join(', ')}></div><div class="acts">${
      isNew ? nothing : html`<button class="btn danger" id="pdel">Delete</button>`
    }<span class="sp"></span><button class="btn ghost" id="pcancel">Cancel</button><button class="btn accent" id="psave">Save</button></div>`,
    (box) => {
      const g = <T extends HTMLElement = HTMLInputElement>(id: string) => $<T>('#' + id, box);
      const fillRegions = () => {
        const c = g<HTMLSelectElement>('pcountry').value;
        const list = Geo.a1ByC.get(c) || [];
        const seen = new Set<string>();
        const u = list
          .filter((f) => !seen.has(f.properties.k!) && seen.add(f.properties.k!))
          .sort((a, b) => a.properties.n.localeCompare(b.properties.n));
        const sel = g<HTMLSelectElement>('pregion');
        render(
          html`<option value="">Whole country (no specific region)</option>${u.map((f) => html`<option value=${f.properties.k!}>${f.properties.n}</option>`)}`,
          sel,
        );
        sel.value = p.regionKey && Geo.a1ByK.has(p.regionKey) && Geo.a1ByK.get(p.regionKey)!.properties.c === c ? p.regionKey : '';
      };
      const pin = () => {
        render(
          html`${p.lon != null ? html`Pinned at ${p.lat}, ${p.lon} <button class="btn ghost sm" @click=${() => { p.lon = null; p.lat = null; pin(); }}>clear pin</button>` : 'No map pin. Pick a city from search, paste coordinates, or add a place from the map, to drop one.'}`,
          g('ppin'),
        );
      };
      g<HTMLSelectElement>('pcountry').value = p.country;
      fillRegions();
      if (isNew) {
        wireVisitFields(box, 'pv');
        const seg = g('pbeen');
        seg.onclick = (e) => {
          const b = (e.target as HTMLElement).closest<HTMLElement>('[data-been]');
          if (!b) return;
          been = b.dataset.been === '1';
          seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
          g('pfirstv').style.display = been ? '' : 'none';
        };
      }
      pin();
      // Coordinates pasted from Google Maps: pin the place there and pick the country and region it is in.
      const coordHint = g('pcoordhint');
      g('pcoord').oninput = () => {
        const txt = g('pcoord').value.trim();
        coordHint.className = 'hint';
        if (!txt) {
          coordHint.textContent = '';
          return;
        }
        const c = parseCoords(txt);
        if (!c) {
          coordHint.className = 'hint err';
          coordHint.textContent = "Can't read that yet. Try 33°31′20″N, 5°06′42″W or 33.5222, -5.1117.";
          return;
        }
        p.lat = c.lat;
        p.lon = c.lon;
        const at = locate(c.lon, c.lat);
        if (at) {
          g<HTMLSelectElement>('pcountry').value = at.country;
          p.regionKey = at.regionKey;
          fillRegions();
          const region = at.regionKey ? Geo.a1ByK.get(at.regionKey)?.properties.n : '';
          coordHint.textContent = 'Pinned in ' + [region, cn(at.country)].filter(Boolean).join(', ') + '.';
        } else {
          coordHint.className = 'hint err';
          coordHint.textContent = "Pinned, but that spot isn't on land in the map data. Pick the country yourself.";
        }
        pin();
      };
      g('pcountry').onchange = () => {
        p.regionKey = '';
        fillRegions();
      };
      const drawRadar = () => render(radar(p.ratings, 300), g('prad'));
      const ax = () => {
        render(
          html`${axes().map(
            (a) => html`<div class="ax"><span>${a.name}</span><input type="range" min="0" max="10" step="1" data-ax=${a.id} .value=${String(p.ratings[a.id] || 0)}><b>${p.ratings[a.id] || '–'}</b></div>`,
          )}`,
          g('pax'),
        );
        drawRadar();
      };
      ax();
      g('pax').addEventListener('input', (e) => {
        const r = (e.target as HTMLElement).closest<HTMLInputElement>('[data-ax]');
        if (!r) return;
        p.ratings[r.dataset.ax!] = +r.value;
        r.nextElementSibling!.textContent = +r.value > 0 ? r.value : '–';
        drawRadar();
      });
      if (isNew) {
        const inp = g('pcity');
        const sl = g('pcs');
        let cres: typeof Geo.cities = [];
        inp.oninput = () => {
          const q = inp.value.trim().toLowerCase();
          if (q.length < 2) {
            sl.style.display = 'none';
            return;
          }
          const res: typeof Geo.cities = [];
          for (const c of Geo.cities) {
            if (c[0].toLowerCase().startsWith(q)) {
              res.push(c);
              if (res.length >= 8) break;
            }
          }
          if (res.length < 8)
            for (const c of Geo.cities) {
              if (res.length >= 8) break;
              if (!c[0].toLowerCase().startsWith(q) && c[0].toLowerCase().includes(q)) res.push(c);
            }
          cres = res;
          sl.style.display = res.length ? 'block' : 'none';
          render(
            html`${res.map((c, i) => html`<div data-i=${i}>${c[0]} <small style="color:var(--muted)">${(c[2] ? c[2] + ', ' : '') + cn(c[1])}</small></div>`)}`,
            sl,
          );
        };
        sl.onclick = (e) => {
          const d = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
          if (!d) return;
          const c = cres[+d.dataset.i!];
          g('pname').value = c[0];
          p.lon = c[3];
          p.lat = c[4];
          g<HTMLSelectElement>('pcountry').value = c[1];
          const f = regionFor(c[3], c[4], c[1]) || (Geo.a1ByC.get(c[1]) || []).find((x) => x.properties.n === c[2]);
          p.regionKey = f ? f.properties.k! : '';
          fillRegions();
          pin();
          sl.style.display = 'none';
          inp.value = '';
        };
      }
      g('pcancel').onclick = closeModal;
      tagPicker(g('ptags'));
      if (!isNew) {
        const del = g('pdel');
        del.onclick = () =>
          tapAgain(del, () => {
            removeItem('places', p.id);
            closeModal();
            if (route().sub === p.id) go('places');
          });
      }
      g('psave').onclick = () => {
        const name = g('pname').value.trim();
        if (!name) { toast('Give it a name'); return; }
        if (!g<HTMLSelectElement>('pcountry').value) { toast('Pick a country'); return; }
        p.name = name;
        p.country = g<HTMLSelectElement>('pcountry').value;
        p.regionKey = g<HTMLSelectElement>('pregion').value;
        p.regionName = p.regionKey ? Geo.a1ByK.get(p.regionKey)!.properties.n : '';
        p.notes = g<HTMLTextAreaElement>('pnotes').value;
        p.tags = splitTags(g('ptags').value);
        Object.keys(p.ratings).forEach((k) => {
          if (!p.ratings[k]) delete p.ratings[k];
        });
        if (isNew) {
          p.wishlist = !been;
          if (been) {
            first.placeId = p.id;
            const err = readVisitFields(box, 'pv', first);
            if (err) { toast(err); return; }
          }
        }
        upsert('places', p);
        if (isNew && been) saveVisit(first);
        closeModal();
        toast('Saved ' + p.name);
        if (isNew && opts.open) openPlace(p.id);
      };
    },
  );
}
