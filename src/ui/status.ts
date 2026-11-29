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
    html`<h2>Sync problem</h2><div class="s" style="color:var(--muted);margin-bottom:8px">Nothing is lost: your changes stay on this device and are retried. Send this message if it keeps happening:</div><pre class="errbox">${s.error || 'No error right now.'}</pre><div class="acts"><button class="btn ghost" @click=${() => navigator.clipboard?.writeText(s.error || '')}>Copy</button><span class="sp"></span><button class="btn ghost" @click=${closeModal}>Close</button>${
      s instanceof SupabaseStore ? html`<button class="btn accent" @click=${() => { closeModal(); void s.pushNow().then(() => s.refresh()); }}>Retry now</button>` : ''
    }</div>${
      s instanceof SupabaseStore && s.pending
        ? html`<div class="s" style="color:var(--muted);margin-top:12px">${s.pending} change(s) are only on this device. Download a backup (Settings) to keep a copy, or <button class="btn danger sm" @click=${(e: Event) => {
            const b = e.target as HTMLElement;
            if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again: discard them'; return; }
            closeModal();
            void s.discardPending();
          }}>discard them</button>.</div>`
        : ''
    }`,
  );
}

let rescueShown = false;
/** The server has no data but this device does: ask, never wipe silently. */
function showRescue(s: SupabaseStore) {
  const r = s.rescue!;
  const parts = [r.places && r.places + ' places', r.visits && r.visits + ' visits', r.trips && r.trips + ' trips', r.exps && r.exps + ' experiences', r.marks && r.marks + ' map marks'].filter(Boolean).join(', ');
  modal(
    html`<h2>Save this device's data?</h2><div class="s">Your account on the server is empty, but this device has ${parts} that never reached it.</div><div class="s" style="color:var(--muted);margin-top:8px">Upload them unless you deliberately emptied your account from another device.</div><div class="acts"><button class="btn ghost" @click=${(e: Event) => {
      const b = e.target as HTMLElement;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again: discard'; return; }
      closeModal();
      void s.rescueDiscard();
    }}>Discard them</button><span class="sp"></span><button class="btn accent" @click=${() => { closeModal(); void s.rescueUpload(); }}>Upload to my account</button></div>`,
  );
}

/** Header: sync status, who is signed in, sign-out button. */
export function status() {
  if (store instanceof SupabaseStore && store.rescue && !rescueShown) {
    rescueShown = true;
    showRescue(store);
  }
  let t = '';
  let w = false;
  if (store.mode === 'local') {
    t = 'Local mode: saved in this browser only';
    w = true;
  } else if (store.mode === 'offline') {
    t = 'Offline' + (store.pending ? ` · ${store.pending} unsynced` : ' · showing cached data');
    w = true;
  } else if (store instanceof SupabaseStore && store.rescue) {
    t = 'Not saved to your account yet';
    w = true;
  } else if (store.error) {
    t = store.pending ? `Not saved · ${store.pending} change${store.pending > 1 ? 's' : ''} queued` : 'Sync problem, retrying';
    w = true;
  } else if (store.pending) t = 'Saving…';
  else if (store.busy) t = 'Syncing…';
  else t = 'Saved';

  const el = $('#status');
  el.className = w ? 'warn' : '';
  el.title = store.error || '';
  render(
    html`${store instanceof SupabaseStore && store.rescue
      ? html`<button class="st linkish" @click=${() => showRescue(store as SupabaseStore)}>${t}</button>`
      : store.error
        ? html`<button class="st linkish" @click=${showError}>${t}</button>`
        : html`<span class="st">${t}</span>`}${store.user
      ? html`<span class="who" title=${store.user}>${store.user}</span><button class="btn ghost sm" @click=${signOut}>Sign out</button>`
      : ''}`,
    el,
  );
}
