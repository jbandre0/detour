import { html, svg, nothing, type TemplateResult } from 'lit-html';
import { axes } from '../state/state';
import type { Axis } from '../types';

/** Rating radar. `vals` maps axis id to 0..10. */
export function radar(vals: Record<string, number>, size: number, axisList?: Axis[]): TemplateResult | typeof nothing {
  const ax = axisList || axes();
  const n = ax.length;
  if (n < 3) return nothing;
  const R = size / 2 - 30;
  const cx = size / 2;
  const cy = size / 2;
  const pt = (i: number, v: number): [number, number] => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + (Math.cos(a) * R * v) / 10, cy + (Math.sin(a) * R * v) / 10];
  };
  const pts = ax.map((a, i) => pt(i, vals[a.id] || 0));
  const any = pts.some((_p, i) => (vals[ax[i].id] || 0) > 0);
  return html`<svg viewBox="-60 0 ${size + 120} ${size}" width="100%" style="max-width:${size + 120}px;display:block;margin:0 auto;overflow:visible" role="img" aria-label="Rating radar">${
    [2.5, 5, 7.5, 10].map(
      (l) => svg`<polygon points=${ax.map((_, i) => pt(i, l).join(',')).join(' ')} fill="none" stroke="var(--sepia)" stroke-opacity=".5" stroke-width="1"/>`,
    )}${
    ax.map((a, i) => {
      const p = pt(i, 10);
      const q = pt(i, 11.9);
      const anchor = Math.abs(q[0] - cx) < 6 ? 'middle' : q[0] > cx ? 'start' : 'end';
      return svg`<line x1=${cx} y1=${cy} x2=${p[0]} y2=${p[1]} stroke="var(--sepia)" stroke-opacity=".5"/><text x=${q[0]} y=${q[1]} font-size="12" fill="var(--ink-2)" font-family="var(--display)" letter-spacing=".04em" text-anchor=${anchor} dominant-baseline="middle">${a.name.length > 14 ? a.name.slice(0, 13) + '…' : a.name}</text>`;
    })}${
    any
      ? svg`<polygon points=${pts.map((p) => p.join(',')).join(' ')} fill="var(--brass)" fill-opacity=".4" stroke="var(--brass-d)" stroke-width="2" stroke-linejoin="round"/>${pts.map((p, i) =>
          (vals[ax[i].id] || 0) > 0
            ? svg`<circle cx=${p[0]} cy=${p[1]} r="3.5" fill="var(--brass-d)" stroke="var(--panel)" stroke-width="2"/>`
            : nothing,
        )}`
      : nothing
  }</svg>`;
}
