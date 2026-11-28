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
  name: string;
  /** ADM0_A3, e.g. SWE */
  country: string;
  /** '' = whole country */
  regionKey: string;
  regionName: string;
  lon: number | null;
  lat: number | null;
  tier: Status;
  firstVisit: string;
  lastVisit: string;
  /** Legacy data stores numbers as strings. Normalizing is a Phase 2 importer job. */
  nights: string | number;
  years?: string | number;
  months?: string | number;
  ratings: Record<string, number>;
  notes: string;
  tags: string[];
  elo: number;
  matches: number;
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

export type AnyDoc = Place | Experience | Trip | Marks | Settings;

/** Whole app state. */
export interface AppState {
  places: Place[];
  exps: Experience[];
  trips: Trip[];
  marks: Marks;
  cfg: Settings;
}

/** Collections that hold lists of docs. */
export type Kind = 'places' | 'exps' | 'trips';

/** Backup file, docs/LEGACY-FORMAT.md. Fields are optional because files come from outside. */
export interface Backup {
  app?: 'detour';
  version?: number;
  exported?: string;
  places: Place[];
  exps?: Experience[];
  trips?: Trip[];
  marks?: Partial<Marks>;
  cfg?: Partial<Settings>;
}
