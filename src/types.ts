// Types match docs/LEGACY-FORMAT.md (backup format v1).

export type Tier = 'layover' | 'day' | 'stay' | 'live';
/** A tier, or the separate wishlist status. */
export type Status = Tier | 'want';

export interface Axis {
  id: string;
  name: string;
}

interface Doc {
  id: string;
  /** Client write timestamp (ms). Set by the Store on put. Ignored on import. */
  _t?: number;
}

export interface Place extends Doc {
  type: 'place';
  /** On the wishlist ("want"). Ignored once the place has visits. Missing in v1 files: tier === 'want'. */
  wishlist?: boolean;
  name: string;
  /** ADM0_A3, e.g. SWE */
  country: string;
  /** '' = whole country */
  regionKey: string;
  regionName: string;
  lon: number | null;
  lat: number | null;
  // ---- Summary of this place's visits (src/state/summary.ts). Derived, never saved directly.
  // Kept on the place so the map, Rank, Stats and v1 backups keep working.
  /** Best visit tier; 'want' if on the wishlist with no visits; '' if neither. */
  tier: Status | '';
  firstVisit: string;
  lastVisit: string;
  /** Total nights over non-lived visits ('' if none recorded). */
  nights: string | number;
  /** Total time lived, split into years + months (months may be decimal). */
  years?: string | number;
  months?: string | number;
  ratings: Record<string, number>;
  notes: string;
  tags: string[];
  elo: number;
  matches: number;
  // ---- Bucket list planner (wishlist places). 0 / '' = not set. Optional: older data has none.
  /** 1 = next up, 2 = soon, 3 = someday. */
  bucketPriority?: number;
  /** The year you hope to go. */
  targetYear?: number;
  /** A language to learn before going. */
  learnLanguage?: string;
  /** NPS code (e.g. 'yose') when this place is one of the 63 national parks. Optional: other places have none. */
  parkCode?: string;
}

export interface Experience extends Doc {
  type: 'exp';
  title: string;
  cat: string;
  placeId: string;
  date: string;
  time: string;
  rating: number;
  score: string;
  notes: string;
  tags: string[];
}

/** One time you were somewhere. A place's status is its best visit tier. */
export interface Visit extends Doc {
  type: 'visit';
  placeId: string;
  /** '' = not part of a trip */
  tripId: string;
  tier: Tier;
  /** YYYY-MM-DD or '' */
  start: string;
  end: string;
  /** Used when tier != live. */
  nights: string | number;
  /** Total months lived, used when tier == live. Decimals allowed (4.5). Shown as years + months. */
  monthsLived: string | number;
  notes: string;
  /** Link to a photo album (Google Photos, Apple Photos, ...). Only the link is stored. Optional: older data has none. */
  photoUrl?: string;
}

export interface Trip extends Doc {
  type: 'trip';
  name: string;
  start: string;
  end: string;
  placeIds: string[];
  transport: string;
  cost: string | number;
  currency: string;
  languages: string[];
  words: string;
  /** The trip journal. */
  notes: string;
  /** Link to a photo album (Google Photos, Apple Photos, ...). Only the link is stored. Optional: older data has none. */
  photoUrl?: string;
  /** Budget per cost category (`Transport`, `Lodging`, ...). Optional: older data has none. */
  budget?: Record<string, number>;
  /** Itemised spending. Optional: older data has none (then `cost` is the only total). */
  expenses?: Expense[];
}

export interface Expense {
  id: string;
  /** YYYY-MM-DD or ''. */
  date: string;
  cat: string;
  note: string;
  amount: number;
}

export interface Marks extends Doc {
  id: 'marks';
  type: 'marks';
  countries: Record<string, Status>;
  regions: Record<string, Status>;
}

export interface Settings extends Doc {
  id: 'cfg';
  type: 'cfg';
  axes: Axis[];
  currency: string;
}

export type AnyDoc = Place | Visit | Experience | Trip | Marks | Settings;

/** Whole app state. */
export interface AppState {
  places: Place[];
  visits: Visit[];
  exps: Experience[];
  trips: Trip[];
  marks: Marks;
  cfg: Settings;
}

/** Collections that hold lists of docs. */
export type Kind = 'places' | 'visits' | 'exps' | 'trips';

/** Backup file, docs/LEGACY-FORMAT.md. Fields are optional because files come from outside. */
export interface Backup {
  app?: 'detour';
  /** 1 = visit data on the place only; 2 = also a `visits` array (place fields are its summary). */
  version?: number;
  exported?: string;
  places: Place[];
  visits?: Visit[];
  exps?: Experience[];
  trips?: Trip[];
  marks?: Partial<Marks>;
  cfg?: Partial<Settings>;
}
