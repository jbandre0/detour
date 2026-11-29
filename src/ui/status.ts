import { html, render } from 'lit-html';
import { store } from '../state/state';
import { $ } from '../utils/dom';
import { signOut } from './auth';

/** Header: sync status, who is signed in, sign-out button. */
export function status() {
  let t = '';
  let w = false;
  if (store.mode === 'local') {
    t = 'Local mode: saved in this browser only';
    w = true;
  } else if (store.mode === 'offline') {
    t = 'Offline' + (store.pending ? ` · ${store.pending} unsynced` : ' · showing cached data');
    w = true;
  } else if (store.error) {
    t = 'Sync problem, retrying';
    w = true;
  } else if (store.pending) t = 'Saving…';
  else if (store.busy) t = 'Syncing…';
  else t = 'Saved';

  const el = $('#status');
  el.className = w ? 'warn' : '';
  el.title = store.error || '';
  render(
    html`<span class="st">${t}</span>${store.user
      ? html`<span class="who" title=${store.user}>${store.user}</span><button class="btn ghost sm" @click=${signOut}>Sign out</button>`
      : ''}`,
    el,
  );
}
