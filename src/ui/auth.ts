import { html, render } from 'lit-html';
import { store } from '../state/state';
import { SupabaseStore } from '../state/supabaseStore';
import { redirectUrl, supabase } from '../supabase';
import { $ } from '../utils/dom';
import { closeModal, modal } from './modal';

type View = { step: 'email'; error?: string | null; busy?: boolean } | { step: 'sent'; email: string };
let view: View = { step: 'email' };
let lastEmail = '';

/** Full-screen sign-in. Magic link only. */
export function showSignIn(error?: string | null) {
  view = { step: 'email', error };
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
      <div class="logo"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 26c6 0 4-8 9-8s3 8 9 8"/><circle cx="25" cy="8" r="3.2" style="stroke:var(--accent);fill:var(--accent)"/><path d="M25 11.5v6" style="stroke:var(--accent)"/></svg>Detour</div>
      ${v.step === 'email'
        ? html`<h2>Sign in</h2>
            <p class="s">We'll email you a link. No password.</p>
            <form @submit=${send}>
              <input type="email" id="authEmail" required autocomplete="email" placeholder="you@example.com" .value=${lastEmail} ?disabled=${v.busy}>
              <button class="btn accent" type="submit" ?disabled=${v.busy}>${v.busy ? 'Sending…' : 'Email me a sign-in link'}</button>
            </form>
            ${v.error ? html`<p class="err">${v.error}</p>` : ''}`
        : html`<h2>Check your email</h2>
            <p class="s">We sent a sign-in link to <b>${v.email}</b>.</p>
            <p class="s">Open it <b>in this browser</b>: links opened in another browser or app will not sign you in here.</p>
            <button class="btn ghost" @click=${() => showSignIn()}>Use a different email</button>`}
    </div>`,
    $('#auth'),
  );
  if (v.step === 'email' && !v.busy) $<HTMLInputElement>('#authEmail')?.focus();
}

async function send(e: Event) {
  e.preventDefault();
  if (!supabase) return;
  const email = $<HTMLInputElement>('#authEmail').value.trim();
  if (!email) return;
  lastEmail = email;
  view = { step: 'email', busy: true };
  draw();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectUrl() } });
  if (error) {
    const rate = error.status === 429 || /rate limit/i.test(error.message);
    view = {
      step: 'email',
      error: rate
        ? 'Too many sign-in emails were sent recently (the built-in email service allows only a few per hour). Wait a bit and try again.'
        : error.message,
    };
  } else view = { step: 'sent', email };
  draw();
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
