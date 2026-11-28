/** Head-to-head Elo update, K = 32. Returns the new ratings for winner and loser. */
export function eloUpdate(winnerElo: number | undefined, loserElo: number | undefined) {
  const ew = winnerElo || 1500;
  const el = loserElo || 1500;
  const exp = 1 / (1 + Math.pow(10, (el - ew) / 400));
  return { winner: Math.round(ew + 32 * (1 - exp)), loser: Math.round(el - 32 * (1 - exp)) };
}
