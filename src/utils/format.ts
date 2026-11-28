import type { Place } from '../types';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Render a YYYY-MM-DD date at noon local time, to dodge timezone shifts. */
export const fmtDate = (d: string) => {
  if (!d) return '';
  const x = new Date(d + 'T12:00:00');
  return isNaN(x.getTime()) ? d : x.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};
export const yearOf = (d: string | undefined) => (d ? String(d).slice(0, 4) : '');

/** Mean of the rated (> 0) axes, 0 if none. */
export const overall = (r: Record<string, number> | undefined) => {
  const v = Object.keys(r || {}).map((k) => (r as Record<string, number>)[k]).filter((x) => x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
};

export const livedStr = (p: Place) => {
  const y = +(p.years ?? 0) || 0;
  const m = +(p.months ?? 0) || 0;
  return p.tier === 'live' && (y || m) ? (y ? y + ' yr ' : '') + (m ? m + ' mo' : '') : '';
};

/** Inclusive day count between two YYYY-MM-DD dates, 0 if missing or reversed. */
export const days = (a: string, b: string) => {
  if (!a || !b) return 0;
  const n = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5) + 1;
  return n > 0 ? n : 0;
};

export const splitTags = (s: string) =>
  s.split(',').map((x) => x.trim()).filter(Boolean);
