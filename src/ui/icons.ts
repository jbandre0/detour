import { html, svg, type TemplateResult } from 'lit-html';

/** Line icons for the side rail (24px grid, drawn with the current text colour). */
// The shapes are SVG fragments, so they need the `svg` tag (as `html` they become unknown HTML elements).
const ico = (body: ReturnType<typeof svg>) =>
  html`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS: Record<string, TemplateResult> = {
  map: ico(svg`<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>`),
  places: ico(svg`<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>`),
  log: ico(svg`<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2z"/><path d="M12 6v14"/>`),
  trips: ico(svg`<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>`),
  rank: ico(svg`<path d="M3 20h18"/><rect x="4" y="12" width="5" height="8"/><rect x="9.5" y="6" width="5" height="14"/><rect x="15" y="14" width="5" height="6"/>`),
  stats: ico(svg`<path d="M4 4v16h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>`),
  config: ico(svg`<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>`),
  photos: ico(svg`<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>`),
  search: ico(svg`<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>`),
};
