import { describe, expect, it } from 'vitest';
import { eloUpdate } from '../src/state/elo';

describe('eloUpdate', () => {
  it('moves equal players by 16 points (K=32)', () => {
    expect(eloUpdate(1500, 1500)).toEqual({ winner: 1516, loser: 1484 });
  });
  it('rewards an upset more than a favourite win', () => {
    const upset = eloUpdate(1400, 1600);
    const expected = eloUpdate(1600, 1400);
    expect(upset.winner - 1400).toBeGreaterThan(expected.winner - 1600);
  });
  it('treats missing ratings as 1500', () => {
    expect(eloUpdate(undefined, undefined)).toEqual({ winner: 1516, loser: 1484 });
  });
});
