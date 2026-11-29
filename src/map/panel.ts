import { html, nothing, render } from 'lit-html';
import { STATUS_CHOICES, TIERS, TLABEL } from '../constants';
import { D, S, saveMarks } from '../state/state';
import type { Status } from '../types';
import { toast } from '../ui/toast';
import { placeModal } from '../views/places';
import { openPlace } from '../views/place';
import { $ } from '../utils/dom';
import { fmtDate } from '../utils/format';
import { livedText } from '../state/summary';
import { flagUrl } from './decor';
import { cn, Geo, type GFeature } from './geo';
import { clearSel, M } from './mapState';
import { select, zoomTo } from './hit';
import { draw } from './render';
import { renderView } from './viewbar';

type Choice = '' | Status;

/** Set or clear a manual mark. */
function setMark(kind: 'regions' | 'countries', key: string, tier: Choice) {
  if (tier) S.marks[kind][key] = tier;
  else delete S.marks[kind][key];
  saveMarks();
}

const tierSeg = (cur: Choice, onPick: (t: Choice) => void) =>
  html`<div class="seg">${STATUS_CHOICES.map(
    (t) =>
      html`<button class=${(t === (cur || '') ? 'on' : '') + (t === 'want' ? ' w' : '')} @click=${() => guard(() => onPick(t))}>${t === '' ? 'None' : TLABEL[t]}</button>`,
  )}</div>`;

export function panel() {
  const el = $('#panel');
  const { c, r } = M.sel;
  if (!c && !r) {
    el.classList.remove('on');
    return;
  }
  // Some regions (Gibraltar, Baikonur, Guantanamo...) have no country shape in the 50m data:
  // fall back to the region for the name, and still allow marks under its country code.
  const cf = c || Geo.a0ByC.get(r!.properties.c) || null;
  const ca = cf ? cf.properties.c : r!.properties.c;
  const st = D.cty[ca] || { rank: 0 };
  const regs = Geo.a1ByC.get(ca) || [];
  const seen = new Set<string>();
  const uniq = regs
    .filter((f) => {
      if (seen.has(f.properties.k!)) return false;
      seen.add(f.properties.k!);
      return true;
    })
    .sort((a, b) => a.properties.n.localeCompare(b.properties.n));
  const vis = uniq.filter((f) => (D.reg[f.properties.k!] || { rank: 0 }).rank > 0).length;
  const ps = S.places.filter((p) => p.country === ca);

  // Your record here, from visits (Phase 3) to places in this country.
  const pids = new Set(ps.map((p) => p.id));
  const vs = S.visits.filter((v) => pids.has(v.placeId));
  const nights = vs.reduce((a, v) => a + (v.tier !== 'live' && v.nights !== '' ? +v.nights || 0 : 0), 0);
  const months = vs.reduce((a, v) => a + (v.tier === 'live' && v.monthsLived !== '' ? +v.monthsLived || 0 : 0), 0);
  const dates = vs.flatMap((v) => [v.start, v.end]).filter(Boolean).sort();
  const at = Geo.atlas[ca];
  const name = cf ? cf.properties.n : r!.properties.n;
  const status = st.rank ? TIERS[st.rank - 1].label : (st as { want?: boolean }).want ? 'On your wishlist' : 'Not yet visited';
  const row = (k: string, v: unknown) => html`<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`;

  const regionBlock = () => {
    if (!r) return nothing;
    const rk = r.properties.k!;
    const rt = (S.marks.regions[rk] || '') as Choice;
    const d = D.reg[rk];
    return html`<div class="sub">Province under the finger</div><h3 class="prov">${r.properties.n}</h3>${tierSeg(rt, (t) => setMark('regions', rk, t))}${
      d && d.rank && !rt ? html`<div class="lead-in" style="margin-top:-6px">Shaded from a place you logged here.</div>` : nothing
    }`;
  };

  const regionRow = (f: GFeature) => {
    const k = f.properties.k!;
    const cur = S.marks.regions[k] || '';
    const d = D.reg[k];
    const eff = cur || (d && d.rank ? TIERS[d.rank - 1].id : d && d.want ? 'want' : '');
    return html`<li class=${d && d.rank ? 'on' : ''}><span @click=${() => guard(() => {
      M.sel.r = f;
      M.sel.pt = null;
      panel();
      draw();
      zoomTo(f);
    })}>${f.properties.n}</span><select aria-label=${'Mark ' + f.properties.n} @change=${(e: Event) => guard(() => setMark('regions', k, (e.target as HTMLSelectElement).value as Choice))}>${STATUS_CHOICES.map(
      (t) => html`<option value=${t} .selected=${t === eff}>${t ? TLABEL[t] : '—'}</option>`,
    )}</select></li>`;
  };

  const addHere = () => guard(() => {
    const h = M.sel;
    const code = h.c ? h.c.properties.c : h.r!.properties.c;
    placeModal(null, {
      country: code,
      regionKey: h.r ? h.r.properties.k! : '',
      regionName: h.r ? h.r.properties.n : '',
      lon: +h.pt![0].toFixed(4),
      lat: +h.pt![1].toFixed(4),
    });
  });

  render(
    html`<button class="xbtn" aria-label="Close" @click=${() => {
      clearSel();
      el.classList.remove('on');
      draw();
    }}>×</button><div class="seal" aria-hidden="true">${name.charAt(0)}</div><div class="in">
      <div class="lhead">${at?.f ? html`<div class="flagbox"><img src=${flagUrl(at.f)} alt=${'Flag of ' + name}></div>` : nothing}<div><h2 id="lname" @click=${() => guard(() => zoomTo(M.sel.c || Geo.a0ByC.get(M.sel.r!.properties.c) || M.sel.r!))} title="Zoom to it">${name}</h2><div id="lgov">${cf?.properties.ct || ''}${at?.cap ? ' · seat at ' + at.cap[0] : ''}</div></div></div>
      <div class="rule"></div>
      <dl>
        ${row('Your status', status)}
        ${ps.length ? row('Places', ps.length) : nothing}
        ${vs.length ? row('Visits', vs.length) : nothing}
        ${nights ? row('Nights', nights) : nothing}
        ${months ? row('Time lived', livedText(months)) : nothing}
        ${dates.length ? row('First visit', fmtDate(dates[0])) : nothing}
        ${dates.length > 1 ? row('Last visit', fmtDate(dates[dates.length - 1])) : nothing}
        ${uniq.length ? row('Provinces', html`${vis} of ${uniq.length}<span class="bar"><i style="width:${(100 * vis) / uniq.length}%"></i></span>`) : nothing}
      </dl>
      ${regionBlock()}
      <div class="sub">Mark the whole country</div>${tierSeg((S.marks.countries[ca] || '') as Choice, (t) => setMark('countries', ca, t))}
      <div class="btnrow">${M.sel.pt ? html`<button class="tab" @click=${addHere}>Add a place here</button>` : nothing}<button class="tab" @click=${() => guard(() => zoomTo(M.sel.c || Geo.a0ByC.get(M.sel.r!.properties.c) || M.sel.r!))}>Zoom to it</button></div>
      ${ps.length
        ? html`<div class="sub">Your places here</div><ul class="ledger-ev">${ps.map(
            (p) => html`<li @click=${() => guard(() => openPlace(p.id))}>${p.name}<small>${[p.regionName, p.tier ? TLABEL[p.tier] : ''].filter(Boolean).join(' · ')}</small></li>`,
          )}</ul>`
        : nothing}
      ${uniq.length > 1 ? html`<div class="sub">Provinces</div><ul class="provs">${uniq.map(regionRow)}</ul>` : nothing}
    </div>`,
    el,
  );
  el.classList.add('on');
}

export function panelRefresh() {
  const el = $('#panel');
  if (el.classList.contains('on')) {
    const sc = el.scrollTop;
    panel();
    el.scrollTop = sc;
  }
}

/** Counts in the cartouche and on the plaque. */
export function legend() {
  renderView();
}

/** Map search box: countries and regions by name. */
export function initSearch() {
  const msq = $<HTMLInputElement>('#msq');
  let res: { t: 'c' | 'r'; f: GFeature }[] = [];
  msq.addEventListener('input', () => {
    const q = msq.value.trim().toLowerCase();
    const box = $('#sugg');
    if (q.length < 2) {
      render(nothing, box);
      return;
    }
    const found: { t: 'c' | 'r'; f: GFeature }[] = [];
    Geo.a0.forEach((f) => {
      if (f.properties.n.toLowerCase().includes(q)) found.push({ t: 'c', f });
    });
    Geo.a1.forEach((f) => {
      if (found.length < 40 && f.properties.n.toLowerCase().includes(q)) found.push({ t: 'r', f });
    });
    found.sort(
      (a, b) =>
        (a.f.properties.n.toLowerCase().startsWith(q) ? 0 : 1) - (b.f.properties.n.toLowerCase().startsWith(q) ? 0 : 1),
    );
    res = found.slice(0, 8);
    render(
      html`${res.map(
        (r, i) =>
          html`<div data-i=${i}>${r.f.properties.n}${r.t === 'r' ? html` <small>${cn(r.f.properties.c)}</small>` : html` <small>country</small>`}</div>`,
      )}`,
      box,
    );
  });
  $('#sugg').addEventListener('click', (e) => {
    const d = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    if (!d) return;
    const r = res[+d.dataset.i!];
    if (r.t === 'c') select(r.f, null);
    else select(Geo.a0ByC.get(r.f.properties.c)!, r.f);
    zoomTo(r.f);
    msq.value = '';
    render(nothing, $('#sugg'));
  });
}

/** Errors in panel handlers surface as a toast instead of being swallowed. */
export function guard(fn: () => void) {
  try {
    fn();
  } catch (err) {
    console.error(err);
    toast('Error: ' + ((err as Error)?.message || err));
  }
}
