import { html, render } from 'lit-html';
import { store } from '../state/state';
import { SupabaseStore } from '../state/supabaseStore';
import { isNetworkAuthError } from '../state/bootAuth';
import { supabase } from '../supabase';
import { $ } from '../utils/dom';
import { closeModal, modal } from './modal';
import { toast } from './toast';

type View = { error?: string | null; busy?: boolean };
let view: View = {};
let lastEmail = '';
const EMBLEM = import.meta.env.BASE_URL + 'img/emblem-detail.png';
const MIN_PASSWORD = 8;

/** Full-screen sign-in: email and password. */
export function showSignIn(error?: string | null) {
  view = { error };
  document.body.classList.add('signed-out');
  draw();
}

export function hideSignIn() {
  document.body.classList.remove('signed-out');
  render(html``, $('#auth'));
}

function draw() {
  const v = view;
  render(
    html`<div class="box">
      <div class="brand"><img src=${EMBLEM} alt=""><div class="name">Wayfarer</div><div class="tag">A Traveler's Chronicle</div></div>
      <h2>Sign in</h2>
      <form @submit=${send}>
        <input type="email" id="authEmail" required autocomplete="username" placeholder="Email" aria-label="Email" .value=${lastEmail} ?disabled=${v.busy}>
        <input type="password" id="authPassword" required autocomplete="current-password" placeholder="Password" aria-label="Password" ?disabled=${v.busy}>
        <button class="btn accent" type="submit" ?disabled=${v.busy}>${v.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p class="s">Forgot your password? Ask Justin for a new one.</p>
      ${v.error ? html`<p class="err">${v.error}</p>` : ''}
    </div>`,
    $('#auth'),
  );
  if (!v.busy) $<HTMLInputElement>(lastEmail ? '#authPassword' : '#authEmail')?.focus();
}

// There is no sign-up here: Wayfarer is invite-only, and accounts are created in the Supabase dashboard.
async function send(e: Event) {
  e.preventDefault();
  if (!supabase || view.busy) return;
  const email = $<HTMLInputElement>('#authEmail').value.trim();
  const password = $<HTMLInputElement>('#authPassword').value;
  if (!email || !password) return;
  lastEmail = email;
  view = { busy: true };
  draw();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  // On success onAuthStateChange (main.ts) gets SIGNED_IN and starts the app.
  if (!error) return;
  view = {
    error: /invalid login/i.test(error.message)
      ? "That email and password don't match. Try again."
      : isNetworkAuthError(error)
        ? "Can't reach the server. Check your connection and try again."
        : error.status === 429
          ? 'Too many tries. Wait a few minutes and try again.'
          : error.message,
  };
  draw();
}

/** Change the signed-in user's password. The Supabase project is shared, so it is the same account's password there too. */
export function changePasswordModal(email: string) {
  let busy = false;
  let error = '';
  const save = async (e: Event) => {
    e.preventDefault();
    if (!supabase || busy) return;
    const password = $<HTMLInputElement>('#pwNew').value;
    const again = $<HTMLInputElement>('#pwAgain').value;
    error = password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : password !== again ? "The two passwords don't match." : '';
    if (error) return show();
    busy = true;
    show();
    const r = await supabase.auth.updateUser({ password });
    busy = false;
    if (!r.error) {
      closeModal();
      toast('Password changed');
      return;
    }
    error = isNetworkAuthError(r.error) ? "Can't reach the server. Your password was not changed." : r.error.message;
    show();
  };
  const show = () =>
    modal(
      html`<h2>Change password</h2>
        <form @submit=${save}>
          <input type="email" autocomplete="username" .value=${email} readonly hidden>
          <div class="f"><label for="pwNew">New password</label><input type="password" id="pwNew" autocomplete="new-password" ?disabled=${busy}></div>
          <div class="f"><label for="pwAgain">New password again</label><input type="password" id="pwAgain" autocomplete="new-password" ?disabled=${busy}></div>
          ${error ? html`<p style="color:var(--seal);margin:8px 0 0">${error}</p>` : ''}
          <div class="acts"><button class="btn ghost" type="button" @click=${closeModal}>Cancel</button><span class="sp"></span><button class="btn accent" type="submit" ?disabled=${busy}>${busy ? 'Saving…' : 'Save password'}</button></div>
        </form>`,
    );
  show();
}

/** Sign out, forget this user's cached data on this device, start over. */
export async function signOut() {
  const s = store;
  const go = async () => {
    closeModal();
    if (s instanceof SupabaseStore) s.clearLocal();
    await supabase?.auth.signOut();
    location.reload();
  };
  if (s instanceof SupabaseStore && s.pending) {
    await s.pushNow();
    if (s.pending) {
      modal(
        html`<h2>Sign out?</h2><div class="s">${s.pending} change(s) have not reached the server yet (you seem to be offline). Signing out now loses them.</div><div class="acts"><button class="btn ghost" @click=${closeModal}>Stay signed in</button><span class="sp"></span><button class="btn danger" @click=${go}>Sign out anyway</button></div>`,
      );
      return;
    }
  }
  await go();
}
