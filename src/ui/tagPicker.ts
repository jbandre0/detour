import { html, render } from 'lit-html';
import { S } from '../state/state';

/** All tags in use, most common first. */
export function allTags(): string[] {
  const c: Record<string, number> = {};
  [...S.places, ...S.exps].forEach((o) => (o.tags || []).forEach((t) => (c[t] = (c[t] || 0) + 1)));
  return Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b));
}

/** Suggestion chips under a comma-separated tags input. */
export function tagPicker(inp: HTMLInputElement) {
  const box = document.createElement('div');
  box.className = 'chips';
  box.style.marginTop = '6px';
  inp.insertAdjacentElement('afterend', box);
  const draw = () => {
    const parts = inp.value.split(',');
    const frag = parts[parts.length - 1].trim().toLowerCase();
    const have = new Set(parts.slice(0, -1).map((x) => x.trim().toLowerCase()));
    const opts = allTags()
      .filter((t) => {
        const l = t.toLowerCase();
        return !have.has(l) && l !== frag && (!frag || l.includes(frag));
      })
      .slice(0, 14);
    render(
      html`${opts.map((t) => html`<button type="button" class="chip" data-tag=${t}>${t}</button>`)}`,
      box,
    );
  };
  inp.addEventListener('input', draw);
  box.addEventListener('mousedown', (e) => e.preventDefault());
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tag]');
    if (!b) return;
    const parts = inp.value.split(',');
    parts[parts.length - 1] = b.dataset.tag!;
    inp.value = parts.map((x) => x.trim()).filter(Boolean).join(', ') + ', ';
    inp.focus();
    draw();
  });
  draw();
}
