import { html, nothing } from 'lit-html';
import { Geo } from '../map/geo';

/** A country's flag in a small framed plaque (as in the map's country ledger). `country` is an ADM0_A3 code. */
export function flagBox(country: string, size: 'sm' | 'md' | 'lg' = 'sm') {
  const f = Geo.atlas[country]?.f;
  if (!f) return nothing;
  return html`<span class="flagbox ${size}"><img src=${import.meta.env.BASE_URL + 'flags/' + f + '.png'} alt="" loading="lazy"></span>`;
}
