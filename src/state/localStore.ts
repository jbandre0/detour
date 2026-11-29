import { STORAGE_KEY } from '../constants';
import type { AnyDoc, AppState, Kind } from '../types';
import type { Store, StoreMode } from './store';

/**
 * localStorage-backed store: the whole app state under one key. "Local mode" in the header.
 * Used only when Supabase is not configured (no env vars), e.g. tests or offline development.
 */
export class LocalStore implements Store {
  readonly mode: StoreMode = 'local';
  readonly pending = 0;
  readonly error = null;
  readonly user = null;

  constructor(private getState: () => AppState) {}

  load(): Partial<AppState> | null {
    try {
      const j = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return j && j.places ? j : null;
    } catch {
      return null;
    }
  }

  put(doc: AnyDoc, opts?: { skipMirror?: boolean }) {
    doc._t = Date.now();
    if (!opts?.skipMirror) this.flush();
  }

  delete(_id: string, _kind: Kind) {
    this.flush();
  }

  flush() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.getState()));
    } catch {
      /* private mode, quota, or no localStorage (tests): stay in memory */
    }
  }

  subscribe(_fn: (snapshot: Partial<AppState>) => void) {
    return () => {};
  }

  onStatus(_fn: () => void) {}
}
