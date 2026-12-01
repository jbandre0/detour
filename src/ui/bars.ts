import { html, type TemplateResult } from 'lit-html';

/** [label, value, text shown on the right (defaults to the value)] */
export type Row = [string, number, (string | number)?];

/** Horizontal brass bars, one row per entry. */
export const hbars = (rows: Row[], max?: number) => {
  const m = max || Math.max(...rows.map((r) => r[1]), 1);
  return rows.map(
    (r) => html`<div class="hb"><span>${r[0]}</span><i style="width:${Math.max(0, (100 * r[1]) / m)}%"></i><em class="mono">${r[2] != null ? r[2] : r[1]}</em></div>`,
  );
};

/** A ledger section: heading with the ornament rule, then the body. */
export const sec = (title: string, body: TemplateResult[]) => html`<div class="sec"><h3>${title}</h3>${body}</div>`;
