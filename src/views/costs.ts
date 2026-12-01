import { html, nothing, render, type TemplateResult } from 'lit-html';
import { repeat } from 'lit-html/directives/repeat.js';
import { live } from 'lit-html/directives/live.js';
import { cleanBudget, cleanExpenses, COST_CATS, money, tripCosts } from '../state/costs';
import type { Expense, Trip } from '../types';
import { fmtDate, uid } from '../utils/format';

/** Budget vs actual per category, with the totals and cost per day. Used in the trip editor and on trip cards. */
export function costSummary(t: Pick<Trip, 'cost' | 'currency' | 'start' | 'end' | 'budget' | 'expenses'>): TemplateResult | typeof nothing {
  const c = tripCosts(t);
  if (c.empty) return nothing;
  const cur = c.currency;
  const over = c.budget > 0 && c.actual > c.budget;
  return html`<div class="costsum">
    <div class="cs-head"><b class="mono${over ? ' over' : ''}">${money(c.actual, cur)}</b>${c.budget ? html` <span>of ${money(c.budget, cur)} budget${over ? ' · over by ' + money(c.actual - c.budget, cur) : ''}</span>` : nothing}${
      c.perDay ? html` <span>· ${money(c.perDay, cur)} per day</span>` : nothing
    }</div>
    ${c.rows.map((r) => {
      const max = Math.max(r.budget, r.actual, 1);
      const o = r.budget > 0 && r.actual > r.budget;
      return html`<div class="cb"><span>${r.cat}</span><div class="cbar"><i class=${o ? 'over' : ''} style="width:${(100 * r.actual) / max}%"></i>${r.budget ? html`<u style="left:${(100 * r.budget) / max}%" title="Budget"></u>` : nothing}</div><em class="mono${o ? ' over' : ''}">${Math.round(r.actual).toLocaleString()}${r.budget ? ' / ' + Math.round(r.budget).toLocaleString() : ''}</em></div>`;
    })}
  </div>`;
}

/**
 * The Costs section of the trip editor: a budget per category and a list of expenses.
 * Nothing is saved until the trip's Save button: call `read()` then.
 */
export function costsEditor(el: HTMLElement, t: Trip, getCtx: () => { currency: string; start: string; end: string; cost: string }) {
  const budget: Record<string, string> = {};
  for (const [k, v] of Object.entries(cleanBudget(t.budget))) budget[k] = String(v);
  let expenses: Expense[] = cleanExpenses(t.expenses);
  const draft = { date: '', cat: 'Food' as string, note: '', amount: '' };

  const current = () => ({ budget: cleanBudget(budget), expenses });
  const draw = () => {
    const ctx = getCtx();
    render(
      html`<div class="lbl">Budget by category (optional)</div>
        <div class="budgetgrid">${COST_CATS.map(
          (c) => html`<label>${c}<input type="number" min="0" step="any" inputmode="decimal" .value=${live(budget[c] ?? '')} @input=${(e: Event) => { budget[c] = (e.target as HTMLInputElement).value; }} @change=${draw}></label>`,
        )}</div>
        <div class="lbl">Expenses</div>
        ${expenses.length
          ? html`<div class="exlist">${repeat(
              expenses,
              (x) => x.id,
              (x) => html`<div class="exrow"><span class="exd">${x.date ? fmtDate(x.date) : '–'}</span><span class="exc">${x.cat}</span><span class="exn">${x.note}</span><b class="mono">${Math.round(x.amount * 100) / 100}</b><button type="button" class="ib" title="Remove" @click=${() => { expenses = expenses.filter((y) => y.id !== x.id); draw(); }}>✕</button></div>`,
            )}</div>`
          : html`<div class="s" style="color:var(--muted);font-size:14px;margin-bottom:6px">No expenses yet. Add them as you go, or just fill in the total above.</div>`}
        <div class="exadd">
          <input type="date" aria-label="Date" .value=${live(draft.date)} @input=${(e: Event) => { draft.date = (e.target as HTMLInputElement).value; }}>
          <select aria-label="Category" @change=${(e: Event) => { draft.cat = (e.target as HTMLSelectElement).value; }}>${COST_CATS.map((c) => html`<option value=${c} ?selected=${draft.cat === c}>${c}</option>`)}</select>
          <input type="text" aria-label="What for" placeholder="What for (optional)" maxlength="200" .value=${live(draft.note)} @input=${(e: Event) => { draft.note = (e.target as HTMLInputElement).value; }}>
          <input type="number" aria-label="Amount" placeholder="Amount" min="0" step="any" inputmode="decimal" .value=${live(draft.amount)} @input=${(e: Event) => { draft.amount = (e.target as HTMLInputElement).value; }} @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}>
          <button type="button" class="btn ghost sm" @click=${add}>Add</button>
        </div>
        ${costSummary({ ...ctx, cost: ctx.cost, budget: current().budget, expenses })}`,
      el,
    );
  };
  function add() {
    const [x] = cleanExpenses([{ id: uid(), date: draft.date, cat: draft.cat, note: draft.note, amount: draft.amount }]);
    if (!x) return; // no (positive) amount
    expenses = [...expenses, x].sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
    draft.note = '';
    draft.amount = '';
    draw();
  }
  draw();
  return { read: current, refresh: draw };
}
