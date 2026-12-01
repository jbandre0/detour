import type { Axis, Status, Tier } from './types';

export const TIERS: { id: Tier; label: string; rank: number }[] = [
  { id: 'layover', label: 'Layover', rank: 1 },
  { id: 'day', label: 'Day trip', rank: 2 },
  { id: 'stay', label: 'Stayed', rank: 3 },
  { id: 'live', label: 'Lived', rank: 4 },
];
export const RANK: Record<string, number> = { layover: 1, day: 2, stay: 3, live: 4 };
export const TLABEL: Record<string, string> = {
  want: 'Want to go',
  layover: 'Layover',
  day: 'Day trip',
  stay: 'Stayed',
  live: 'Lived',
};
/** Order used by chips and selects. '' = none / all. */
export const STATUS_CHOICES: ('' | Status)[] = ['', 'want', 'layover', 'day', 'stay', 'live'];
/** Order used by the map view bar. */
export const VIEW_TIERS: Status[] = ['layover', 'day', 'stay', 'live', 'want'];
export const CATS = ['Food', 'Hike', 'Museum', 'Sacred site', 'Disc golf', 'Event', 'People', 'Transit', 'Stay', 'Other'];
export const DEFAULT_AXES: Axis[] = [
  { id: 'food', name: 'Food' },
  { id: 'walk', name: 'Walkability' },
  { id: 'scenery', name: 'Scenery' },
  { id: 'vibes', name: 'Vibes' },
  { id: 'value', name: 'Value for money' },
  { id: 'safety', name: 'Felt safe' },
  { id: 'people', name: 'People' },
  { id: 'lang', name: 'Language ease' },
  { id: 'return', name: 'Would return' },
];
/** What a national park is rated on instead of the usual axes (a place with a `parkCode`). Ids are saved in `ratings`: never change one. */
export const PARK_AXES: Axis[] = [
  { id: 'np_hiking', name: 'Hiking' },
  { id: 'np_wildlife', name: 'Wildlife' },
  { id: 'np_scenery', name: 'Scenery' },
  { id: 'np_unique', name: 'Uniqueness' },
  { id: 'np_quiet', name: 'Quiet (few crowds)' },
  { id: 'np_facilities', name: 'Facilities' },
  { id: 'np_return', name: 'Would return' },
];
export const STORAGE_KEY = 'detour.v1';
export const VIEW_KEY = 'detour.view';
