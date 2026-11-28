import { describe, expect, it } from 'vitest';
import { computeDerived } from '../src/state/derive';

const regionCountry = (k: string) => (k.startsWith('SE-') ? 'SWE' : k.startsWith('US-') ? 'USA' : undefined);
const none = { countries: {}, regions: {} };

describe('computeDerived', () => {
  it('takes the best tier per country from places', () => {
    const d = computeDerived(
      [
        { regionKey: '', country: 'SWE', tier: 'day' },
        { regionKey: '', country: 'SWE', tier: 'live' },
        { regionKey: '', country: 'FIN', tier: 'layover' },
      ],
      none,
      regionCountry,
    );
    expect(d.cty.SWE.rank).toBe(4);
    expect(d.cty.FIN.rank).toBe(1);
  });

  it('keeps wishlist separate from rank', () => {
    const d = computeDerived([{ regionKey: '', country: 'JPN', tier: 'want' }], none, regionCountry);
    expect(d.cty.JPN).toEqual({ rank: 0, want: true });
  });

  it('a country-level mark does not mark any region', () => {
    const d = computeDerived([], { countries: { SWE: 'live' }, regions: {} }, regionCountry);
    expect(d.cty.SWE.rank).toBe(4);
    expect(Object.keys(d.reg)).toEqual([]);
    expect(d.cReg).toEqual({});
  });

  it('region marks count toward their country and region counts', () => {
    const d = computeDerived([], { countries: {}, regions: { 'SE-AB': 'live', 'SE-C': 'day', 'US-AK': 'want' } }, regionCountry);
    expect(d.reg['SE-AB'].rank).toBe(4);
    expect(d.cty.SWE.rank).toBe(4);
    expect(d.cReg.SWE).toBe(2);
    expect(d.cReg.USA).toBeUndefined(); // wishlist is not a visit
    expect(d.cty.USA.want).toBe(true);
  });

  it('place region keys shade the region too', () => {
    const d = computeDerived([{ regionKey: 'SE-AB', country: 'SWE', tier: 'stay' }], none, regionCountry);
    expect(d.reg['SE-AB'].rank).toBe(3);
    expect(d.cReg.SWE).toBe(1);
  });
});
