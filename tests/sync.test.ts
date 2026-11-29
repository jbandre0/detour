import { describe, expect, it } from 'vitest';
import { diffRecord, isProtected, key, mergeDocs, mergeRecord, type Protect } from '../src/state/sync';
import type { Status } from '../src/types';

type D = { id: string; v: string; _t?: number };
const k = (id: string) => key.doc('places', id);
const prot = (o: Partial<Protect> = {}): Protect => ({ pending: new Set(), touched: new Map(), fetchStartedAt: 1000, ...o });

describe('last write wins: merging a server snapshot', () => {
  it('takes the server version for keys not touched locally', () => {
    const out = mergeDocs<D>([{ id: 'a', v: 'old' }], [{ id: 'a', v: 'new' }], k, prot());
    expect(out).toEqual([{ id: 'a', v: 'new' }]);
  });

  it('ignores a stale echo: a local edit after the fetch started wins', () => {
    const out = mergeDocs<D>([{ id: 'a', v: 'mine' }], [{ id: 'a', v: 'stale' }], k, prot({ touched: new Map([[k('a'), 1500]]) }));
    expect(out[0].v).toBe('mine');
  });

  it('a local edit from before the fetch started is not protected (the server already has it or newer)', () => {
    const out = mergeDocs<D>([{ id: 'a', v: 'mine' }], [{ id: 'a', v: 'newer elsewhere' }], k, prot({ touched: new Map([[k('a'), 500]]) }));
    expect(out[0].v).toBe('newer elsewhere');
  });

  it('keeps unsynced local changes (outbox) whatever the timing', () => {
    const p = prot({ pending: new Set([k('a'), k('new')]) });
    const out = mergeDocs<D>([{ id: 'a', v: 'mine' }, { id: 'new', v: 'not on server yet' }], [{ id: 'a', v: 'server' }], k, p);
    expect(out.map((d) => d.v)).toEqual(['mine', 'not on server yet']);
  });

  it('a pending local delete beats the server copy', () => {
    const out = mergeDocs<D>([], [{ id: 'a', v: 'server' }], k, prot({ pending: new Set([k('a')]) }));
    expect(out).toEqual([]);
  });

  it('drops docs deleted on another device, adds docs created there', () => {
    const out = mergeDocs<D>([{ id: 'a', v: '1' }], [{ id: 'b', v: '2' }], k, prot());
    expect(out).toEqual([{ id: 'b', v: '2' }]);
  });

  it('never returns the server objects for protected keys, and returns server copies otherwise', () => {
    const local = { id: 'a', v: 'mine' };
    const remote = { id: 'b', v: 'srv' };
    const out = mergeDocs<D>([local], [{ id: 'a', v: 'x' }, remote], k, prot({ pending: new Set([k('a')]) }));
    expect(out[0]).toBe(local);
    expect(out[1]).toBe(remote);
  });

  it('isProtected uses >= on the fetch start', () => {
    expect(isProtected('x', prot({ touched: new Map([['x', 1000]]) }))).toBe(true);
    expect(isProtected('x', prot({ touched: new Map([['x', 999]]) }))).toBe(false);
  });
});

describe('map marks', () => {
  it('merges per key with the same rule', () => {
    const local: Record<string, Status> = { SWE: 'live', NOR: 'day' };
    const remote: Record<string, Status> = { SWE: 'stay', FIN: 'want' };
    const p = prot({ pending: new Set([key.country('NOR')]), touched: new Map([[key.country('SWE'), 2000]]) });
    expect(mergeRecord(local, remote, key.country, p)).toEqual({ SWE: 'live', FIN: 'want', NOR: 'day' });
  });

  it('diffs into upserts and deletes', () => {
    expect(diffRecord({ SWE: 'live', NOR: 'day' }, { SWE: 'stay', FIN: 'want' })).toEqual({
      put: [['SWE', 'stay'], ['FIN', 'want']],
      del: ['NOR'],
    });
    expect(diffRecord({ SWE: 'live' }, { SWE: 'live' })).toEqual({ put: [], del: [] });
  });
});
