import { html, nothing, render } from 'lit-html';
import { cn } from '../map/geo';
import { money } from '../state/costs';
import { reviewText, reviewYears, yearReview, type Review } from '../state/review';
import { S } from '../state/state';
import { livedText } from '../state/summary';
import { hbars, sec, type Row } from '../ui/bars';
import { flagBox } from '../ui/flag';
import { closeModal, modal } from '../ui/modal';
import { go, goSub } from '../ui/tabs';
import { toast } from '../ui/toast';
import { $ } from '../utils/dom';
import { days, fmtDate, overall } from '../utils/format';
import { openPlace } from './place';
import { tripModal } from './trips';

const monthName = (m: number) => new Date(2000, m - 1, 1).toLocaleString(undefined, { month: 'long' });
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

async function share(r: Review) {
  const text = reviewText(r, cn);
  try {
    if (navigator.share) {
      await navigator.share({ title: `My ${r.year} in Wayfarer`, text });
      return;
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return; // the person closed the share sheet
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to your clipboard');
  } catch {
    // No share sheet and no clipboard access: show the text, selected, to copy by hand.
    modal(
      html`<h2>Your ${r.year} in Wayfarer</h2><textarea id="rvtxt" readonly style="min-height:150px" .value=${text}></textarea><div class="acts"><span class="sp"></span><button class="btn accent" @click=${closeModal}>Close</button></div>`,
      (box) => $<HTMLTextAreaElement>('#rvtxt', box).select(),
    );
  }
}

/** The "year in review" page, at #stats/<year>. */
export function renderReview(year: string) {
  const years = reviewYears(S);
  if (!years.includes(year)) years.push(year);
  years.sort().reverse();
  const r = yearReview(S, year);
  const placeName = (id: string) => S.places.find((p) => p.id === id)?.name;

  const kpi = (n: string | number, label: string) => html`<div class="kpi"><b>${n}</b><span>${label}</span></div>`;

  render(
    html`<div class="bar"><button class="btn ghost sm" @click=${() => go('stats')}>← Stats</button><span class="sp" style="flex:1"></span><select id="ry" style="width:110px" aria-label="Year" @change=${(e: Event) => goSub('stats', (e.target as HTMLSelectElement).value)}>${years.map(
      (y) => html`<option value=${y}>${y}</option>`,
    )}</select>${r.empty ? nothing : html`<button class="btn ghost sm" @click=${() => void share(r)}>Share</button>`}</div>
      <div class="rv-head"><div class="rv-year">${year}</div><div class="rv-sub">Your year in review</div></div>
      ${r.empty
        ? html`<div class="empty">Nothing logged in ${year} yet. Visits, trips and experiences with dates in ${year} will show up here.</div>`
        : html`<div class="grid">
              ${kpi(r.countries.length, r.newCountries.length ? plural(r.countries.length, 'country', 'countries') + ' · ' + r.newCountries.length + ' new' : plural(r.countries.length, 'country', 'countries'))}
              ${kpi(r.places, r.places === 1 ? 'place' : 'places')}
              ${r.nights ? kpi(r.nights.toLocaleString(), 'nights away') : nothing}
              ${r.tripCount ? kpi(r.tripDays, 'days on the road') : nothing}
              ${r.tripCount ? kpi(r.tripCount, r.tripCount === 1 ? 'trip' : 'trips') : nothing}
              ${r.km ? kpi('≈ ' + r.km.toLocaleString(), 'km along your routes') : nothing}
              ${r.expCount ? kpi(r.expCount, 'experiences logged') : nothing}
              ${r.spend.map((x) => kpi(money(x.actual, x.currency), 'spent on trips' + (x.days ? ' · ' + money(x.actual / x.days, x.currency) + ' per day' : '')))}
            </div>
            ${r.busiestMonth ? html`<div class="rv-note">Busiest month: ${monthName(r.busiestMonth.month)}</div>` : nothing}
            ${r.countries.length
              ? sec('Where you went', [
                  html`<div class="flagrow">${r.countries.map(
                    (c) => html`<div class="fl">${flagBox(c, 'md')}<span>${cn(c)}</span>${r.newCountries.includes(c) ? html`<span class="newtag">first time</span>` : nothing}</div>`,
                  )}</div>`,
                  r.newRegions ? html`<div class="s" style="margin-top:12px;color:var(--ink-2)">${plural(r.newRegions, 'new state or province', 'new states or provinces')} on the map.</div>` : html``,
                ])
              : nothing}
            ${r.sleptMost
              ? sec('Where you slept most', [
                  html`<div class="vrow" @click=${() => openPlace(r.sleptMost!.place.id)}><div class="grow"><div>${r.sleptMost.place.name}</div><div class="s">${cn(r.sleptMost.place.country)}</div></div><b class="mono">${plural(r.sleptMost.nights, 'night')}</b></div>`,
                ])
              : nothing}
            ${r.topRated.length ? sec('Best-rated places', hbars(r.topRated.map((p): Row => [p.name, overall(p.ratings), overall(p.ratings).toFixed(1)]), 10)) : nothing}
            ${r.trips.length
              ? sec('Trips', r.trips.map((t) => {
                  const d = days(t.start, t.end);
                  const route = (t.placeIds || []).map(placeName).filter(Boolean).slice(0, 5).join(' → ');
                  return html`<div class="vrow" @click=${() => tripModal(t)}><div class="grow"><div>${t.name}</div><div class="s">${fmtDate(t.start)}${t.end ? ' to ' + fmtDate(t.end) : ''}${d ? ' · ' + plural(d, 'day') : ''}${route ? ' · ' + route : ''}</div></div></div>`;
                }))
              : nothing}
            ${r.lived.length
              ? sec('Home for a while', r.lived.map((l) => html`<div class="vrow" @click=${() => openPlace(l.place.id)}><div class="grow"><div>${l.place.name}</div><div class="s">${cn(l.place.country)}</div></div><b class="mono">${livedText(l.months) || 'a stretch'}</b></div>`))
              : nothing}
            ${r.expCount
              ? sec('Experiences', [
                  ...hbars(r.topCats.map(([c, n]): Row => [c, n])),
                  r.bestExp
                    ? html`<div class="s" style="margin-top:10px;color:var(--ink-2)">Best of the year: <b>${r.bestExp.title}</b> (${r.bestExp.rating}/10)${r.bestExp.placeId && placeName(r.bestExp.placeId) ? ' in ' + placeName(r.bestExp.placeId) : ''}.</div>`
                    : html``,
                ])
              : nothing}
            ${r.languages.length ? sec('Languages used', hbars(r.languages.map(([l, n]): Row => [l, n]))) : nothing}`}`,
    $('#c-stats'),
  );
  $<HTMLSelectElement>('#ry').value = year;
}
