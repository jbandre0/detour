import { html, nothing, render } from 'lit-html';
import { STATUS_CHOICES, TIERS, TLABEL } from '../constants';
import { D, S, saveMarks } from '../state/state';
import type { Status } from '../types';
import { toast } from '../ui/toast';
import { placeModal } from '../views/places';
import { openPlace } from '../views/place';
import { $ } from '../utils/dom';
import { cn, Geo, type GFeature } from './geo';
import { clearSel, M } from './mapState';
import { select, zoomTo } from './hit';
import { draw } from './render';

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

  const regionBlock = () => {
    if (!r) return nothing;
    const rk = r.properties.k!;
    const rt = (S.marks.regions[rk] || '') as Choice;
    const d = D.reg[rk];
    return html`<div class="lbl">Region: ${r.properties.n}</div>${tierSeg(rt, (t) => setMark('regions', rk, t))}${
      d && d.rank && !rt ? html`<div class="sub" style="margin-top:-8px">Shaded from a place you logged here.</div>` : nothing
    }`;
  };

  const regionRow = (f: GFeature) => {
    const k = f.properties.k!;
    const cur = S.marks.regions[k] || '';
    const d = D.reg[k];
    const eff = cur || (d && d.rank ? TIERS[d.rank - 1].id : d && d.want ? 'want' : '');
    return html`<div class="rg"><span style="cursor:pointer;${d && d.rank ? 'font-weight:700' : ''}" @click=${() => guard(() => {
      M.sel.r = f;
      M.sel.pt = null;
      panel();
      draw();
      zoomTo(f);
    })}>${f.properties.n}</span><select @change=${(e: Event) => guard(() => setMark('regions', k, (e.target as HTMLSelectElement).value as Choice))}>${STATUS_CHOICES.map(
      (t) => html`<option value=${t} .selected=${t === eff}>${t ? TLABEL[t] : '—'}</option>`,
    )}</select></div>`;
  };

  render(
    html`<div style="display:flex;justify-content:space-between;gap:8px"><div><h3>${cf ? cf.properties.n : r!.properties.n}</h3><div class="sub">${(cf?.properties.ct || '') + (st.rank ? ' · ' + TIERS[st.rank - 1].label : '')}</div></div><button class="btn ghost sm" style="align-self:flex-start" @click=${() => {
      clearSel();
      el.classList.remove('on');
      draw();
    }}>Close</button></div>${regionBlock()}<div class="lbl">Whole country</div>${tierSeg((S.marks.countries[ca] || '') as Choice, (t) => setMark('countries', ca, t))}<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"><button class="btn sm" @click=${() => guard(() => zoomTo(M.sel.c || Geo.a0ByC.get(M.sel.r!.properties.c) || M.sel.r!))}>Zoom to country</button>${
      M.sel.pt
        ? html`<button class="btn accent sm" @click=${() => guard(() => {
            const h = M.sel;
            const cf2 = (h.c || Geo.a0ByC.get(h.r!.properties.c))!;
            placeModal(null, {
              country: cf2.properties.c,
              regionKey: h.r ? h.r.properties.k! : '',
              regionName: h.r ? h.r.properties.n : '',
              lon: +h.pt![0].toFixed(4),
              lat: +h.pt![1].toFixed(4),
            });
          })}>Add a place here</button>`
        : nothing
    }</div>${
      uniq.length
        ? html`<div class="lbl">Regions: ${vis} of ${uniq.length}</div><div class="prog"><i style="width:${(100 * vis) / uniq.length}%"></i></div>${uniq.map(regionRow)}`
        : nothing
    }${
      ps.length
        ? html`<div class="lbl">Your places here</div>${ps.map(
            (p) =>
              html`<div class="rg" style="grid-template-columns:1fr auto"><span style="cursor:pointer;font-weight:700" @click=${() => guard(() => openPlace(p.id))}>${p.name}</span><span class="s" style="color:var(--muted);font-size:12px">${p.tier ? TLABEL[p.tier] : ''}</span></div>`,
          )}`
        : nothing
    }`,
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

export function legend() {
  const nC = Object.keys(D.cty).filter((c) => D.cty[c].rank > 0 && (Geo.a0ByC.get(c)?.properties.s)).length;
  const nAll = Object.keys(D.cty).filter((c) => D.cty[c].rank > 0).length;
  const nR = Object.keys(D.reg).filter((k) => D.reg[k].rank > 0).length;
  render(
    html`<div class="row">${TIERS.map((t) => html`<span><i class="sw" style="background:var(--r${t.rank})"></i>${t.label}</span>`)}<span><i class="sw" style="background:var(--want);border-color:var(--wantline)"></i>Want</span></div><div class="nums mono">${nC} of ${Geo.sov} countries · ${nR} states/provinces · ${S.places.length} places${
      nAll > nC ? html` <span style="color:var(--muted);font-weight:400">(+${nAll - nC} territories)</span>` : nothing
    }</div>`,
    $('#legend'),
  );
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
