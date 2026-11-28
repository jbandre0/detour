import { STORAGE_KEY } from '../constants';
import type { AnyDoc, AppState } from '../types';
import type { Store, StoreMode } from './store';

/** localStorage-backed store: the whole app state under one key. "Local mode" in the header. */
export class LocalStore implements Store {
  readonly mode: StoreMode = 'local';
  readonly pending = 0;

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

  delete(_id: string) {
    this.flush();
  }

  flush() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.getState()));
    } catch {
      /* private mode or quota: stay in memory */
    }
  }

  subscribe(_fn: (snapshot: Partial<AppState>) => void) {
    return () => {};
  }
}
