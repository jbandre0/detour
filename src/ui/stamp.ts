import { html, svg, type TemplateResult } from 'lit-html';

/** Break a park name into short lines for the stamp. */
export function stampLines(name: string, max = 12): string[] {
  const lines: string[] = [];
  for (const w of name.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + w).length <= max) lines[lines.length - 1] = last + ' ' + w;
    else lines.push(w);
  }
  return lines.slice(0, 4);
}

/**
 * A passport stamp drawn in the app: ring, park name, state, and the year of the first visit.
 * `been` inks it in seal red; otherwise it is a faint dashed outline. (Real park emblems replace it later.)
 */
export function stamp(name: string, states: string[], year: string, been: boolean, size = 112): TemplateResult {
  const lines = stampLines(name);
  const y0 = 50 - (lines.length - 1) * 7;
  const ink = been ? 'var(--seal)' : 'var(--sepia)';
  return html`<svg class="stamp ${been ? 'been' : ''}" viewBox="0 0 100 100" width=${size} height=${size} role="img" aria-label=${name + (been ? ', visited' : ', not visited yet')}>
    ${svg`<g transform=${been ? 'rotate(-6 50 50)' : ''} opacity=${been ? 0.92 : 0.62} fill=${ink} stroke=${ink} font-family="var(--display)" text-anchor="middle">
      <circle cx="50" cy="50" r="46" fill="none" stroke-width="2.4" stroke-dasharray=${been ? '' : '4 3'}/>
      <circle cx="50" cy="50" r="40" fill="none" stroke-width="1"/>
      ${lines.map((l, i) => svg`<text x="50" y=${y0 + i * 14} font-size="11" stroke="none" dominant-baseline="middle">${l}</text>`)}
      <text x="50" y="80" font-size="8.5" stroke="none" letter-spacing=".08em">${states.join(' · ')}</text>
      ${been && year ? svg`<text x="50" y="21" font-size="9" stroke="none" letter-spacing=".1em">${year}</text>` : ''}
    </g>`}
  </svg>`;
}
