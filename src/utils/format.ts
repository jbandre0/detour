import type { Place } from '../types';

/** New document id: a v4 uuid (the database id columns are uuid). */
export function newId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
export const uid = newId;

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
