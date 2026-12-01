// Pure: trip costs. A trip has an optional budget per category and a list of expenses. One currency per trip
// (its own `currency` field); nothing is converted. A trip with no expenses falls back to its old single `cost` total.

import type { Expense, Trip } from '../types';
import { days } from '../utils/format';

export const COST_CATS = ['Transport', 'Lodging', 'Food', 'Activities', 'Other'] as const;
const CAT_SET = new Set<string>(COST_CATS);

const amount = (v: unknown): number => {
  const n = typeof v === 'string' ? Number(v.trim()) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};
const cat = (v: unknown): string => (typeof v === 'string' && CAT_SET.has(v) ? v : 'Other');

/** Anything -> `{category: amount}` with known categories and positive amounts only. */
export function cleanBudget(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const n = amount(x);
    if (n && CAT_SET.has(k)) out[k] = n;
  }
  return out;
}

/** Anything -> a clean expense list (positive amounts, known categories, valid dates, ids kept or made). */
export function cleanExpenses(v: unknown): Expense[] {
  if (!Array.isArray(v)) return [];
  const out: Expense[] = [];
  v.forEach((x, i) => {
    if (!x || typeof x !== 'object') return;
    const r = x as Record<string, unknown>;
    const n = amount(r.amount);
    if (!n) return;
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : 'x' + i,
      date: typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '',
      cat: cat(r.cat),
      note: typeof r.note === 'string' ? r.note.trim().slice(0, 200) : '',
      amount: n,
    });
  });
  return out;
}

export interface CatRow {
  cat: string;
  budget: number;
  actual: number;
}

export interface TripCosts {
  currency: string;
  /** Spent: the sum of expenses, or the old single total when there are none. */
  actual: number;
  /** Sum of the category budgets. */
  budget: number;
  /** Categories that have a budget or spending. Money with no category (old single total) is `Not itemised`. */
  rows: CatRow[];
  /** Actual per day of the trip (0 without dates). */
  perDay: number;
  /** Days the trip lasts (0 without dates). */
  days: number;
  /** Nothing to show: no budget, no expenses, no total. */
  empty: boolean;
}

export function tripCosts(t: Pick<Trip, 'cost' | 'currency' | 'start' | 'end' | 'budget' | 'expenses'>): TripCosts {
  const budget = cleanBudget(t.budget);
  const ex = cleanExpenses(t.expenses);
  const legacy = amount(t.cost);
  const spent = new Map<string, number>();
  for (const e of ex) spent.set(e.cat, (spent.get(e.cat) || 0) + e.amount);
  const rows: CatRow[] = COST_CATS.filter((c) => budget[c] || spent.get(c)).map((c) => ({ cat: c, budget: budget[c] || 0, actual: spent.get(c) || 0 }));
  if (!ex.length && legacy) rows.push({ cat: 'Not itemised', budget: 0, actual: legacy });
  const actual = ex.length ? ex.reduce((a, e) => a + e.amount, 0) : legacy;
  const d = days(t.start, t.end);
  return {
    currency: (t.currency || '').trim(),
    actual: Math.round(actual * 100) / 100,
    budget: Object.values(budget).reduce((a, n) => a + n, 0),
    rows,
    perDay: d && actual ? actual / d : 0,
    days: d,
    empty: !rows.length,
  };
}

export interface CurrencyTotal {
  currency: string;
  actual: number;
  /** Days of the trips that have spending (for cost per day). */
  days: number;
}

/** Spending summed per currency (never mixed). Largest first. */
export function spendByCurrency(trips: Trip[]): CurrencyTotal[] {
  const m = new Map<string, CurrencyTotal>();
  for (const t of trips) {
    const c = tripCosts(t);
    if (!c.actual) continue;
    const cur = m.get(c.currency) || { currency: c.currency, actual: 0, days: 0 };
    cur.actual += c.actual;
    cur.days += c.days;
    m.set(c.currency, cur);
  }
  return [...m.values()].sort((a, b) => b.actual - a.actual);
}

export const money = (n: number, currency: string) => (currency ? currency + ' ' : '') + Math.round(n).toLocaleString();
