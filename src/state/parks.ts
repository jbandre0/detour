// Pure: the National Parks checklist. A park is an ordinary place with a `parkCode`; "been" means the place has a visit.
// Nothing here is saved: it is all read off the places.

import { PARK_AXES } from '../constants';
import { PARKS, type Park } from '../data/parks';
import type { Axis, Place } from '../types';
import { fold } from './search';

/** What to rate a place on: the park axes for a national park, your own axes for everything else. */
export const axesFor = (p: Pick<Place, 'parkCode'> | null | undefined, mine: Axis[]): Axis[] => (p?.parkCode ? PARK_AXES : mine);

const BEEN = new Set(['layover', 'day', 'stay', 'live']);

export interface ParkStatus {
  park: Park;
  /** The place for this park, if one has been added or linked. */
  place: Place | null;
  /** It has at least one visit. */
  been: boolean;
  /** On your wishlist with no visits yet. A place that exists but is neither been nor listed counts as not added. */
  listed: boolean;
  /** Year of the first dated visit ('' if none). */
  firstYear: string;
}

/** All 63 parks in A to Z order, each with its place (if any) and whether you have been. */
export function parkStatuses(places: Place[]): ParkStatus[] {
  const by = new Map<string, Place>();
  for (const p of places) {
    if (!p.parkCode) continue;
    const cur = by.get(p.parkCode);
    // Two places claiming the same park (should not happen): the visited one wins.
    if (!cur || (BEEN.has(p.tier) && !BEEN.has(cur.tier))) by.set(p.parkCode, p);
  }
  return PARKS.map((park) => {
    const place = by.get(park.code) ?? null;
    return { park, place, been: !!place && BEEN.has(place.tier), listed: place?.tier === 'want', firstYear: place?.firstVisit ? place.firstVisit.slice(0, 4) : '' };
  });
}

export const parkProgress = (places: Place[]) => {
  const all = parkStatuses(places);
  return { been: all.filter((s) => s.been).length, total: all.length };
};

const strip = (s: string) =>
  fold(s)
    .replace(/[ʻ’']/g, '')
    .replace(/\bnational park\b/g, '')
    .replace(/\bnp\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** A place you already have for this park (e.g. "Yosemite National Park"), not yet linked to one: link it instead of adding a twin. */
export function findExistingForPark(places: Place[], park: Park): Place | null {
  const want = strip(park.name);
  return places.find((p) => !p.parkCode && strip(p.name) === want) ?? null;
}

/** A new, unvisited place for a park: on the wishlist, pinned at the park. `where` comes from the map data (`locate`). */
export function parkPlace(park: Park, id: string, where: { country: string; regionKey: string; regionName: string }): Place {
  return {
    id, type: 'place', name: park.name + ' National Park', country: where.country, regionKey: where.regionKey, regionName: where.regionName,
    lon: park.lon, lat: park.lat, wishlist: true, tier: 'want', firstVisit: '', lastVisit: '', nights: '', ratings: {}, notes: '', tags: [],
    elo: 1500, matches: 0, parkCode: park.code,
  };
}

/**
 * A park place with nothing of yours on it (no ratings, notes, tags, visits, experiences or trips): taking it off the
 * list can delete it. Anything else is kept and only un-wishlisted.
 */
export const isBarePlace = (p: Place, linked: { visits: number; exps: number; trips: number }): boolean =>
  !linked.visits && !linked.exps && !linked.trips && !Object.values(p.ratings || {}).some((v) => v > 0) && !(p.notes || '').trim() && !(p.tags || []).length;
