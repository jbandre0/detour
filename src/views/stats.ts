import { html, nothing, render, type TemplateResult } from 'lit-html';
import { cn, Geo } from '../map/geo';
import { axes, D, S } from '../state/state';
import { $ } from '../utils/dom';
import { days, overall, yearOf } from '../utils/format';
import { livedText } from '../state/summary';

let sy = 'all';

type Row = [string, number, (string | number)?];
const hbars = (rows: Row[], max?: number) => {
  const m = max || Math.max(...rows.map((r) => r[1]), 1);
  return rows.map(
    (r) => html`<div class="hb"><span>${r[0]}</span><i style="width:${Math.max(0, (100 * r[1]) / m)}%"></i><em class="mono">${r[2] != null ? r[2] : r[1]}</em></div>`,
  );
};
const sec = (title: string, body: TemplateResult[]) => html`<div class="sec"><h3>${title}</h3>${body}</div>`;

export function renderStats() {
  const years = Array.from(
    new Set([...S.visits.flatMap((v) => [yearOf(v.start), yearOf(v.end)]), ...S.exps.map((x) => yearOf(x.date)), ...S.trips.map((t) => yearOf(t.start))].filter(Boolean)),
  ).sort().reverse();
  const inY = (d: string) => sy === 'all' || yearOf(d) === sy;
  /** A visit counts in a year if it starts or ends in it (undated visits only count in "All time"). */
  const vInY = (v: { start: string; end: string }) => sy === 'all' || yearOf(v.start) === sy || yearOf(v.end) === sy;
  const V = S.visits.filter(vInY);
  const placeIdsInY = new Set(V.map((v) => v.placeId));
  const P = S.places.filter((p) => placeIdsInY.has(p.id));
  const placeOf = new Map(S.places.map((p) => [p.id, p]));
  const sumBy = (vals: [string, number][]) => {
    const m: Record<string, number> = {};
    vals.forEach(([k, x]) => (m[k] = (m[k] || 0) + x));
    return Object.keys(m).filter((k) => m[k] > 0).sort((a, b) => m[b] - m[a]);
  };
  const nightsBy: [string, number][] = V.filter((v) => v.tier !== 'live').map((v) => [placeOf.get(v.placeId)?.country || '', +v.nights || 0]);
  const nightsTotal = nightsBy.reduce((a, [, x]) => a + x, 0);
  const nightsRows = (() => {
    const m: Record<string, number> = {};
    nightsBy.forEach(([c, x]) => (m[c] = (m[c] || 0) + x));
    return sumBy(nightsBy).slice(0, 10).map((c): Row => [cn(c), m[c]]);
  })();
  const livedBy: [string, number][] = V.filter((v) => v.tier === 'live').map((v) => [placeOf.get(v.placeId)?.country || '', +v.monthsLived || 0]);
  const livedRows = (() => {
    const m: Record<string, number> = {};
    livedBy.forEach(([c, x]) => (m[c] = (m[c] || 0) + x));
    return sumBy(livedBy).map((c): Row => [cn(c), m[c], livedText(m[c])]);
  })();
  const visitsPerYear: Row[] = years
    .slice()
    .reverse()
    .map((y): Row => [y, S.visits.filter((v) => yearOf(v.start || v.end) === y).length])
    .filter((r) => r[1] > 0);
  const X = S.exps.filter((x) => inY(x.date));
  const T = S.trips.filter((t) => inY(t.start));
  const nC = Object.keys(D.cty).filter((c) => D.cty[c].rank > 0 && Geo.a0ByC.get(c)?.properties.s).length;
  const nR = Object.keys(D.reg).filter((k) => D.reg[k].rank > 0).length;
  const tripDays = T.reduce((a, t) => a + days(t.start, t.end), 0);
  const spend = T.reduce((a, t) => a + (+t.cost || 0), 0);

  const top = S.places
    .filter((p) => overall(p.ratings) > 0 && (sy === 'all' || placeIdsInY.has(p.id)))
    .sort((a, b) => overall(b.ratings) - overall(a.ratings))
    .slice(0, 6);
  const av: Row[] = axes()
    .map((a): Row => {
      const v = S.places.map((p) => p.ratings && p.ratings[a.id]).filter(Boolean) as number[];
      const mean = v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
      return [a.name, mean, v.length ? mean.toFixed(1) : '–'];
    })
    .filter((r) => r[1] > 0);
  const counts = (items: string[]): Row[] => {
    const c: Record<string, number> = {};
    items.forEach((i) => (c[i] = (c[i] || 0) + 1));
    return Object.keys(c).sort((a, b) => c[b] - c[a]).map((k): Row => [k, c[k]]);
  };
  const cr = counts(X.map((x) => x.cat));
  const lr = counts(T.flatMap((t) => t.languages || []));
  const cr2 = counts(P.map((p) => p.country)).slice(0, 8).map((r): Row => [cn(r[0]), r[1]]);

  render(
    html`<div class="bar"><h2>Stats</h2><select id="sy" style="width:130px" @change=${(e: Event) => {
      sy = (e.target as HTMLSelectElement).value;
      renderStats();
    }}><option value="all">All time</option>${years.map((y) => html`<option>${y}</option>`)}</select></div><div class="grid"><div class="kpi"><b>${nC}</b><span>countries of ${Geo.sov} (all time)</span></div><div class="kpi"><b>${nR}</b><span>states / provinces (all time)</span></div><div class="kpi"><b>${P.length}</b><span>places visited${sy === 'all' ? '' : ' in ' + sy}</span></div><div class="kpi"><b>${V.length}</b><span>visits${sy === 'all' ? '' : ' in ' + sy}</span></div>${
      nightsTotal ? html`<div class="kpi"><b>${nightsTotal.toLocaleString()}</b><span>nights away${sy === 'all' ? '' : ' in ' + sy}</span></div>` : nothing
    }<div class="kpi"><b>${X.length}</b><span>experiences logged</span></div><div class="kpi"><b>${T.length}</b><span>trips</span></div><div class="kpi"><b>${tripDays}</b><span>days on the road</span></div>${
      spend ? html`<div class="kpi"><b>${Math.round(spend).toLocaleString()}</b><span>${'spent' + (tripDays ? ' · ' + Math.round(spend / tripDays).toLocaleString() + ' per day' : '')}</span></div>` : nothing
    }</div>${top.length ? sec('Top rated places', hbars(top.map((p): Row => [p.name, overall(p.ratings), overall(p.ratings).toFixed(1)]), 10)) : nothing}${
      av.length ? sec('Average rating by trait (all places)', hbars(av, 10)) : nothing
    }${
      sy === 'all' && years.length
        ? sec('Days on the road by year', hbars(years.slice().reverse().map((y): Row => [y, S.trips.filter((t) => yearOf(t.start) === y).reduce((a, t) => a + days(t.start, t.end), 0)])))
        : nothing
    }${nightsRows.length ? sec('Nights by country' + (sy === 'all' ? '' : ' in ' + sy), hbars(nightsRows)) : nothing}${
      livedRows.length ? sec('Time lived by country' + (sy === 'all' ? '' : ' (visits in ' + sy + ')'), hbars(livedRows)) : nothing
    }${sy === 'all' && visitsPerYear.length ? sec('Visits by year', hbars(visitsPerYear)) : nothing}${cr.length ? sec('Experiences by type', hbars(cr)) : nothing}${lr.length ? sec('Languages used (trips)', hbars(lr)) : nothing}${
      cr2.length ? sec('Most places by country' + (sy === 'all' ? '' : ' in ' + sy), hbars(cr2)) : nothing
    }${!S.places.length && !S.exps.length && !S.trips.length ? html`<div class="empty">Stats show up once you log some places, experiences and trips.</div>` : nothing}`,
    $('#c-stats'),
  );
  $<HTMLSelectElement>('#sy').value = sy;
}
