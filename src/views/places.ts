import { html, nothing, render } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { RANK, STATUS_CHOICES, TLABEL } from '../constants';
import { cn, Geo, regionFor } from '../map/geo';
import { axes, placeById, removeItem, S, store, upsert } from '../state/state';
import type { Place, Status } from '../types';
import { closeModal, modal, tapAgain } from '../ui/modal';
import { radar } from '../ui/radar';
import { tagPicker } from '../ui/tagPicker';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { fmtDate, livedStr, overall, splitTags, uid } from '../utils/format';

export const pf = { q: '', tier: '', sort: 'recent' as 'recent' | 'rating' | 'name' };

export function renderPlaces() {
  let list = S.places.slice();
  if (pf.tier) list = list.filter((p) => p.tier === pf.tier);
  if (pf.q) {
    const q = pf.q.toLowerCase();
    list = list.filter((p) => (p.name + ' ' + p.regionName + ' ' + cn(p.country)).toLowerCase().includes(q));
  }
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
    }}><option value="recent">Most recent</option><option value="rating">Top rated</option><option value="name">A to Z</option></select><button class="btn accent" @click=${() => placeModal()}>+ Add place</button></div><div class="chips" style="margin-bottom:14px">${STATUS_CHOICES.map(
      (t) => html`<button class="chip${pf.tier === t ? ' on' : ''}" @click=${() => {
        pf.tier = t;
        renderPlaces();
      }}>${t ? TLABEL[t] : 'All'}</button>`,
    )}</div>${
      list.length
        ? list.map((p) => {
            const o = overall(p.ratings);
            const sub = [p.regionName, cn(p.country)].filter(Boolean).join(', ') + (p.firstVisit ? ' · ' + fmtDate(p.firstVisit) : '') + (livedStr(p) ? ' · ' + livedStr(p) : '');
            return html`<div class="card" @click=${() => placeModal(placeById(p.id))}><div class="grow"><div class="t">${p.name}</div><div class="s">${sub}</div></div><span class="pill ${p.tier === 'want' ? 'want' : 't-' + p.tier}">${TLABEL[p.tier] || ''}</span><div class="score mono">${o ? o.toFixed(1) : '–'}</div></div>`;
          })
        : html`<div class="empty">No places yet. Add one here, or tap the map and shade a country or state to start.</div>`
    }`,
    $('#c-places'),
  );
}

const newPlace = (): Place => ({
  id: uid(), type: 'place', name: '', country: '', regionKey: '', regionName: '', lon: null, lat: null,
  tier: 'stay', firstVisit: '', lastVisit: '', nights: '', ratings: {}, notes: '', tags: [], elo: 1500, matches: 0,
});

export function placeModal(existing?: Place | null, prefill?: Partial<Place>) {
  const isNew = !existing;
  const p: Place = JSON.parse(JSON.stringify(existing || Object.assign(newPlace(), prefill || {})));
  const countries = Geo.a0.slice().sort((a, b) => a.properties.n.localeCompare(b.properties.n));
  modal(
    html`<h2>${isNew ? 'Add a place' : 'Edit place'}</h2>${
      isNew
        ? html`<div class="f"><label>Find a city</label><input type="search" id="pcity" placeholder="Start typing a city, e.g. Marrakesh" autocomplete="off"><div class="sl" id="pcs" style="display:none"></div></div>`
        : nothing
    }<div class="f"><label>Name</label><input type="text" id="pname" .value=${p.name}></div><div class="two"><div class="f"><label>Country</label><select id="pcountry"><option value="">Choose…</option>${countries.map(
      (f) => html`<option value=${f.properties.c}>${f.properties.n}</option>`,
    )}</select></div><div class="f"><label>State / province</label><select id="pregion"></select></div></div><div class="two"><div class="f"><label>Status</label><select id="ptier">${(['want', 'layover', 'day', 'stay', 'live'] as Status[]).map(
      (t) => html`<option value=${t}>${TLABEL[t]}</option>`,
    )}</select></div><div><div class="f" id="pnwrap"><label>Nights</label><input type="number" id="pnights" min="0" .value=${String(p.nights ?? '')}></div><div class="f" id="pywrap" style="display:none"><label>Time lived</label><div class="two"><input type="number" id="pyears" min="0" placeholder="Years" .value=${String(p.years || '')}><input type="number" id="pmonths" min="0" max="11" placeholder="Months" .value=${String(p.months || '')}></div></div></div></div><div class="two"><div class="f"><label>First visit</label><input type="date" id="pfirst" .value=${p.firstVisit}></div><div class="f"><label>Last visit</label><input type="date" id="plast" .value=${p.lastVisit}></div></div><div class="f" id="ppin" style="font-size:13px;color:var(--muted)"></div><div class="lbl">Ratings (0 = not rated)</div><div id="prad"></div><div id="pax"></div><div class="f" style="margin-top:10px"><label>Notes</label><textarea id="pnotes" .value=${p.notes ?? ''}></textarea></div><div class="f"><label>Tags (comma separated)</label><input type="text" id="ptags" .value=${(p.tags || []).join(', ')}></div><div class="acts">${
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
          html`${p.lon != null ? html`Pinned at ${p.lat}, ${p.lon} <button class="btn ghost sm" @click=${() => { p.lon = null; p.lat = null; pin(); }}>clear pin</button>` : 'No map pin. Pick a city from search, or add a place from the map, to drop one.'}`,
          g('ppin'),
        );
      };
      g<HTMLSelectElement>('pcountry').value = p.country;
      fillRegions();
      g<HTMLSelectElement>('ptier').value = p.tier;
      pin();
      const tg = () => {
        const l = g<HTMLSelectElement>('ptier').value === 'live';
        g('pnwrap').style.display = l ? 'none' : '';
        g('pywrap').style.display = l ? '' : 'none';
      };
      tg();
      g('ptier').onchange = tg;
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
        p.tier = g<HTMLSelectElement>('ptier').value as Status;
        p.nights = g('pnights').value;
        p.years = g('pyears').value;
        p.months = g('pmonths').value;
        p.firstVisit = g('pfirst').value;
        p.lastVisit = g('plast').value;
        p.notes = g<HTMLTextAreaElement>('pnotes').value;
        p.tags = splitTags(g('ptags').value);
        Object.keys(p.ratings).forEach((k) => {
          if (!p.ratings[k]) delete p.ratings[k];
        });
        if (!p.regionKey && p.tier !== 'want') {
          const cur = RANK[S.marks.countries[p.country]] || 0;
          if (RANK[p.tier] > cur) {
            S.marks.countries[p.country] = p.tier;
            store.put(S.marks);
          }
        }
        upsert('places', p);
        closeModal();
        toast('Saved ' + p.name);
      };
    },
  );
}
