import type { AnyDoc, AppState } from '../types';

export type StoreMode = 'local' | 'cloud' | 'slow';

/**
 * Persistence boundary. Views and state never touch localStorage or a server directly.
 * Phase 2 adds a SupabaseStore that implements this.
 *
 * Rules a remote implementation must keep (learned the hard way, see CLAUDE.md):
 * - Treat data from the server as immutable; copy before editing.
 * - Last write wins by timestamp (`updated_at`). Update the UI optimistically and ignore
 *   older echoes that arrive after a newer local edit.
 */
export interface Store {
  readonly mode: StoreMode;
  /** Writes in flight (always 0 for local storage). */
  readonly pending: number;
  /** Stored snapshot, or null when there is nothing usable yet. */
  load(): Partial<AppState> | null;
  /** Save one document. Stamps `_t`. `skipMirror` defers persisting, call `flush()` after a batch. */
  put(doc: AnyDoc, opts?: { skipMirror?: boolean }): void;
  /** Remove a document by id. */
  delete(id: string): void;
  /** Persist the current in-memory state. */
  flush(): void;
  /** Be told about changes that did not come from this client. Returns an unsubscribe function. */
  subscribe(fn: (snapshot: Partial<AppState>) => void): () => void;
}
