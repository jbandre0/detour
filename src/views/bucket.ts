import { html, nothing, render, type TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { cn } from '../map/geo';
import { languageGroups, planBucket, PRIORITIES } from '../state/bucket';
import { S, upsert } from '../state/state';
import type { Place } from '../types';
import { sec } from '../ui/bars';
import { flagBox } from '../ui/flag';
import { go } from '../ui/tabs';
import { $ } from '../utils/dom';
import { openPlace } from './place';

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/**
 * Priority, target year and a language to learn, for one wishlist place. Saves on every change.
 * `live()` on the selections: when a row moves (a place changes year), lit reuses its dropdowns for the next
 * place, and without it they would keep the value that was just chosen.
 * Used on the place page and in each row of the planner.
 */
export function bucketControls(p: Place): TemplateResult {
  const now = new Date().getFullYear();
  const years = Array.from({ length: 16 }, (_, i) => now + i);
  if (p.targetYear && !years.includes(p.targetYear)) years.unshift(p.targetYear); // a past year stays selectable
  const save = (fn: (p: Place) => void) => {
    fn(p);
    upsert('places', p);
  };
  return html`<div class="bk-ctl">
    <label>Priority<select aria-label="Priority" @change=${(e: Event) => save((q) => (q.bucketPriority = +(e.target as HTMLSelectElement).value))}>
      <option value="0" .selected=${live(!p.bucketPriority)}>Not set</option>
      ${PRIORITIES.map((r) => html`<option value=${r.id} .selected=${live(p.bucketPriority === r.id)}>${r.label}</option>`)}
    </select></label>
    <label>Target year<select aria-label="Target year" @change=${(e: Event) => save((q) => (q.targetYear = +(e.target as HTMLSelectElement).value))}>
      <option value="0" .selected=${live(!p.targetYear)}>No year yet</option>
      ${years.map((y) => html`<option value=${y} .selected=${live(p.targetYear === y)}>${y}</option>`)}
    </select></label>
    <label>Learn<input type="text" aria-label="Language to learn" placeholder="a language" maxlength="80" autocomplete="off" .value=${live(p.learnLanguage ?? '')} @change=${(e: Event) => save((q) => (q.learnLanguage = (e.target as HTMLInputElement).value.trim()))}></label>
  </div>`;
}

/** The bucket list planner, at #places/bucket. */
export function renderBucket() {
  const groups = planBucket(S.places);
  const total = groups.reduce((n, g) => n + g.places.length, 0);
  const langs = languageGroups(S.places);

  const row = (p: Place) => html`<div class="bk-row">
    ${flagBox(p.country)}
    <div class="grow" @click=${() => openPlace(p.id)}><div class="t">${p.name}</div><div class="s">${[p.regionName, cn(p.country)].filter(Boolean).join(', ')}</div></div>
    ${bucketControls(p)}
  </div>`;

  render(
    html`<div class="bar"><button class="btn ghost sm" @click=${() => go('places')}>← Places</button><h2>Bucket list</h2></div>
      ${total
        ? html`<div class="lead">${plural(total, 'place')} to go to. Set a priority and a year for each, and a language to learn if you want one.</div>
            ${groups.map((g) => sec(g.year ? String(g.year) + (g.overdue ? ' · passed' : '') : 'No year yet', g.places.map(row)))}
            ${langs.length
              ? sec('Languages to learn', langs.map((l) => html`<div class="vrow"><div class="grow"><div>${l.language}</div><div class="s">${l.places.map((p) => p.name).join(', ')}</div></div><b class="mono">${plural(l.places.length, 'place')}</b></div>`))
              : nothing}`
        : html`<div class="empty">Nothing on your bucket list yet. Add a place and tick "On my wishlist (want to go)", then plan it here.</div>`}`,
    $('#c-places'),
  );
}
