import { html, render } from 'lit-html';
import { store } from '../state/state';
import { $ } from '../utils/dom';
import { signOut } from './auth';
import { SupabaseStore } from '../state/supabaseStore';
import { closeModal, modal } from './modal';

/** What went wrong, readable on phones too (no hover there). */
function showError() {
  const s = store;
  modal(
    html`<h2>Sync problem</h2><div class="s" style="color:var(--muted);margin-bottom:8px">Your changes are kept on this device and retried. Send this message if it keeps happening:</div><pre class="errbox">${s.error || 'No error right now.'}</pre><div class="acts"><button class="btn ghost" @click=${() => navigator.clipboard?.writeText(s.error || '')}>Copy</button><span class="sp"></span><button class="btn ghost" @click=${closeModal}>Close</button>${
      s instanceof SupabaseStore ? html`<button class="btn accent" @click=${() => { closeModal(); void s.refresh(); }}>Retry now</button>` : ''
    }</div>`,
  );
}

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
    html`${store.error ? html`<button class="st linkish" @click=${showError}>${t}</button>` : html`<span class="st">${t}</span>`}${store.user
      ? html`<span class="who" title=${store.user}>${store.user}</span><button class="btn ghost sm" @click=${signOut}>Sign out</button>`
      : ''}`,
    el,
  );
}
