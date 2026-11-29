import { html, nothing } from 'lit-html';
import { tagCounts } from '../state/search';

const SHOW = 12;

/**
 * Tag filter chips. Tap to toggle; several selected = items must have all of them.
 * Shows the most used tags first, with a "more" toggle for the rest.
 */
export function tagChips(
  items: readonly { tags?: string[] }[],
  st: { tags: Set<string>; allTags: boolean },
  redraw: () => void,
) {
  const counts = tagCounts(items);
  if (!counts.length) return nothing;
  const shown = st.allTags ? counts : counts.slice(0, SHOW);
  // Keep selected tags visible even if they are not in the top list.
  for (const t of st.tags) if (!shown.some(([x]) => x === t)) shown.push([t, 0]);
  const toggle = (t: string) => {
    if (st.tags.has(t)) st.tags.delete(t);
    else st.tags.add(t);
    redraw();
  };
  return html`<div class="chips tagf"><span class="tl">Tags</span>${shown.map(
    ([t, n]) => html`<button class="chip${st.tags.has(t) ? ' on' : ''}" @click=${() => toggle(t)}>#${t}${n ? html` <small>${n}</small>` : nothing}</button>`,
  )}${counts.length > SHOW
    ? html`<button class="chip ghostchip" @click=${() => { st.allTags = !st.allTags; redraw(); }}>${st.allTags ? 'Fewer' : '+' + (counts.length - SHOW) + ' more'}</button>`
    : nothing}${st.tags.size ? html`<button class="chip ghostchip" @click=${() => { st.tags.clear(); redraw(); }}>Clear</button>` : nothing}</div>`;
}
