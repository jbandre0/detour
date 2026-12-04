import { html, render } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { applyBackup, exportData, parseBackup } from '../state/backup';
import { STORAGE_KEY } from '../constants';
import { changed, S, store } from '../state/state';
import type { Backup } from '../types';
import { changePasswordModal, signOut } from '../ui/auth';
import { closeModal, modal } from '../ui/modal';
import { toast } from '../ui/toast';
import { startTour } from '../ui/tour';
import { $ } from '../utils/dom';
import { uid } from '../utils/format';
import { offlineState, offlineText, resetOfflineCopy } from '../offline';

let axisTimer: ReturnType<typeof setTimeout> | undefined;

export function renderSettings() {
  render(
    html`<div class="bar"><h2>Settings</h2><button class="btn ghost sm" @click=${startTour}>Take the tour</button></div>${accountSection()}<div class="sec"><h3>Rating traits</h3><div class="s" style="color:var(--muted);margin-bottom:8px">These are the sliders on every place. Rename them, add your own, or drop ones you never use. Old ratings stay saved even if a trait is hidden.</div><div id="axl" @input=${(e: Event) => {
      const el = e.target as HTMLInputElement;
      const i = el.dataset.i;
      if (i == null) return;
      S.cfg.axes[+i].name = el.value;
      clearTimeout(axisTimer);
      axisTimer = setTimeout(() => store.put(S.cfg), 500);
    }}>${S.cfg.axes.map(
      (a, i) => html`<div class="rg" style="grid-template-columns:1fr auto"><input type="text" data-i=${i} .value=${live(a.name)}><button class="btn ghost sm" @click=${() => {
        S.cfg.axes.splice(i, 1);
        store.put(S.cfg);
        renderSettings();
      }}>Remove</button></div>`,
    )}</div><div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="newax" placeholder="New trait, e.g. Nightlife"><button class="btn sm" @click=${() => {
      const inp = $<HTMLInputElement>('#newax');
      const v = inp.value.trim();
      if (!v) return;
      S.cfg.axes.push({ id: 'ax' + uid(), name: v });
      store.put(S.cfg);
      inp.value = '';
      renderSettings();
    }}>Add</button></div></div><div class="sec"><h3>Default currency</h3><input type="text" id="cur" .value=${live(S.cfg.currency)} style="max-width:120px" @change=${(e: Event) => {
      S.cfg.currency = (e.target as HTMLInputElement).value.trim() || 'USD';
      store.put(S.cfg);
    }}></div><div class="sec" data-tour="backup"><h3>Backup</h3><div class="s" style="color:var(--muted);margin-bottom:10px">Your data is saved automatically. A backup file is still worth having.</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" @click=${doExport}>Download backup (JSON)</button><button class="btn ghost" @click=${() => {
      const t = exportData();
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Copied'), () => exportModal(t));
    }}>Copy JSON</button><label class="btn ghost" style="cursor:pointer">Restore from file<input type="file" id="imp" accept=".json,application/json" style="display:none" @change=${(e: Event) => {
      const inp = e.target as HTMLInputElement;
      const f = inp.files && inp.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => importFile(String(r.result));
      r.readAsText(f);
      inp.value = '';
    }}></label></div></div><div class="sec"><h3>Storage</h3><div class="s" id="stinfo" style="color:var(--muted)">${storageText()}</div>${localImportButton()}<div class="s" id="offinfo" style="color:var(--muted);margin-top:10px"></div><div class="s" style="color:var(--muted);margin:4px 0 8px">Clears the saved app files, never your data, then reloads and saves them again.</div><button class="btn ghost sm" @click=${() => void resetOfflineCopy()}>Reset offline copy</button></div>`,
    $('#c-config'),
  );
  void offlineState().then((st) => {
    const el = document.getElementById('offinfo');
    if (el) el.textContent = offlineText[st];
  });
}

/** Who is signed in, with the same actions as the rail's status button (easy to miss there). Not in Local mode. */
function accountSection() {
  const email = store.user;
  if (!email) return '';
  return html`<div class="sec"><h3>Account</h3><div class="s" style="color:var(--muted);margin-bottom:10px">Signed in as <b>${email}</b></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" @click=${() => changePasswordModal(email)}>Change password</button><button class="btn accent" @click=${signOut}>Sign out</button></div></div>`;
}

function storageText() {
  const counts = S.places.length + ' places, ' + S.exps.length + ' experiences, ' + S.trips.length + ' trips.';
  if (store.mode === 'local') return 'Local mode: saved in this browser only. ' + counts;
  if (store.mode === 'offline')
    return 'Offline. Showing the copy cached on this device; ' + (store.pending ? store.pending + ' change(s) will sync when you reconnect. ' : '') + counts;
  return 'Synced to your Wayfarer account (' + (store.user || 'signed in') + '). ' + counts;
}

/** Data saved in this browser before accounts existed (Local mode, key detour.v1). */
function oldLocalData(): Backup | null {
  if (store.mode === 'local') return null;
  try {
    if (localStorage.getItem(STORAGE_KEY + '.imported')) return null;
    const j = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    return j && Array.isArray(j.places) && j.places.length ? (j as Backup) : null;
  } catch {
    return null;
  }
}

function localImportButton() {
  const j = oldLocalData();
  if (!j || !store.importBackup) return '';
  return html`<div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="s">This browser also has ${j.places.length} places saved from before you signed in.</span><button class="btn sm" @click=${async () => {
    const ok = await runImport(j, false);
    if (ok) {
      try {
        localStorage.setItem(STORAGE_KEY + '.imported', new Date().toISOString());
      } catch {
        /* ignore */
      }
      renderSettings();
    }
  }}>Add them to my account</button></div>`;
}

/** Import into the account (signed in). Returns true on success. */
async function runImport(j: Backup, replace: boolean): Promise<boolean> {
  if (!store.importBackup) return false;
  toast('Importing…');
  try {
    const r = await store.importBackup(j, replace);
    toast(`Imported ${r.places} places, ${r.exps} experiences, ${r.trips} trips` + (r.created ? '' : ' (all already there, nothing duplicated)'));
    return true;
  } catch (e) {
    toast('Import failed: ' + ((e as Error)?.message || e));
    return false;
  }
}

function doExport() {
  const text = exportData();
  const fn = 'wayfarer-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  const u = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const l = document.createElement('a');
  l.href = u;
  l.download = fn;
  document.body.appendChild(l);
  l.click();
  l.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
}

function exportModal(t: string) {
  modal(
    html`<h2>Backup</h2><textarea id="bk" style="min-height:240px;font-family:monospace;font-size:12px" .value=${t}></textarea><div class="acts"><span class="sp"></span><button class="btn ghost" id="bkc">Close</button></div>`,
    (b) => {
      $('#bkc', b).onclick = closeModal;
      $<HTMLTextAreaElement>('#bk', b).select();
    },
  );
}

function importFile(txt: string) {
  const parsed = parseBackup(txt);
  if ('error' in parsed) {
    toast(parsed.error);
    return;
  }
  const j: Backup = parsed.backup;
  const cloud = !!store.importBackup;
  const apply = async (replace: boolean) => {
    closeModal();
    if (cloud) {
      // Signed in: write to the database (idempotent, safe to run twice). The refresh redraws.
      await runImport(j, replace);
      return;
    }
    applyBackup(j, replace);
    changed();
    toast('Restored');
  };
  modal(
    html`<h2>Restore backup</h2><div class="s">This file has ${j.places.length} places, ${(j.exps || []).length} experiences and ${(j.trips || []).length} trips.${
      cloud ? html` It goes into your account. Restoring the same file twice does not create duplicates.` : ''
    }</div><div class="s" style="color:var(--muted);margin-top:6px"><b>Merge</b> adds the file and updates matching items. <b>Replace everything</b> also removes anything not in the file, and uses its rating traits.</div><div class="acts"><button class="btn ghost" @click=${closeModal}>Cancel</button><span class="sp"></span><button class="btn" @click=${() => apply(false)}>Merge into current</button><button class="btn danger" @click=${() => apply(true)}>Replace everything</button></div>`,
  );
}
