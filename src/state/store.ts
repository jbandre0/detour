import type { AnyDoc, AppState, Backup, Kind } from '../types';

/** local = this browser only (no Supabase configured); cloud = synced; offline = cached, will sync. */
export type StoreMode = 'local' | 'cloud' | 'offline';

export interface ImportResult {
  places: number;
  visits: number;
  trips: number;
  exps: number;
  /** Rows that did not exist before. Running the same file again gives 0. */
  created: number;
}

/**
 * Persistence boundary. Views and state never touch localStorage or a server directly.
 * LocalStore (no Supabase configured) and SupabaseStore implement this.
 *
 * Rules a remote implementation must keep (learned the hard way, see CLAUDE.md):
 * - Treat data from the server as immutable; copy before editing.
 * - Last write wins by timestamp (`updated_at`). Update the UI optimistically and ignore
 *   older echoes that arrive after a newer local edit.
 */
export interface Store {
  readonly mode: StoreMode;
  /** Writes not yet confirmed by the server (always 0 for local storage). */
  readonly pending: number;
  /** Last sync error, if the most recent attempt failed. */
  readonly error: string | null;
  /** True while a fetch or push is running. */
  readonly busy?: boolean;
  /** Signed-in user's email, if any. */
  readonly user: string | null;
  /** Stored snapshot, or null when there is nothing usable yet. */
  load(): Partial<AppState> | null;
  /** Save one document. Stamps `_t`. `skipMirror` defers persisting, call `flush()` after a batch. */
  put(doc: AnyDoc, opts?: { skipMirror?: boolean }): void;
  /** Remove a document by id. */
  delete(id: string, kind: Kind): void;
  /** Persist the current in-memory state now. */
  flush(): void;
  /** Be told about changes that did not come from this client. Returns an unsubscribe function. */
  subscribe(fn: (snapshot: Partial<AppState>) => void): () => void;
  /** Be told when mode / pending / error change (header status). */
  onStatus(fn: () => void): void;
  /** Import a backup file into the account. Only remote stores have this. */
  importBackup?(b: Backup, replace: boolean): Promise<ImportResult>;
}
