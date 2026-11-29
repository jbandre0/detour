import { html, nothing, render } from 'lit-html';
import { cn } from '../map/geo';
import { eloUpdate } from '../state/elo';
import { S, store } from '../state/state';
import type { Place } from '../types';
import { $ } from '../utils/dom';
import { openPlace } from './place';

let duel: [Place, Place] | null = null;

function pickDuel() {
  const ps = S.places.filter((p) => p.tier && p.tier !== 'want');
  if (ps.length < 2) {
    duel = null;
    return;
  }
  const w = ps.slice().sort((a, b) => (a.matches || 0) - (b.matches || 0) + (Math.random() - 0.5) * 2);
  const a = w[0];
  const rest = ps.filter((p) => p !== a);
  const near = rest.sort(
    (x, y) => Math.abs((x.elo || 1500) - (a.elo || 1500)) - Math.abs((y.elo || 1500) - (a.elo || 1500)) + (Math.random() - 0.5) * 60,
  )[0];
  duel = Math.random() < 0.5 ? [a, near] : [near, a];
}

function vote(winId: string) {
  const [a, b] = duel!;
  const w = a.id === winId ? a : b;
  const l = a.id === winId ? b : a;
  const r = eloUpdate(w.elo, l.elo);
  w.elo = r.winner;
  l.elo = r.loser;
  w.matches = (w.matches || 0) + 1;
  l.matches = (l.matches || 0) + 1;
  store.put(w);
  store.put(l);
  store.flush();
  pickDuel();
  renderRank();
}

export function renderRank() {
  const ps = S.places.filter((p) => p.tier && p.tier !== 'want');
  if (!duel || !ps.find((p) => p.id === duel![0].id) || !ps.find((p) => p.id === duel![1].id)) pickDuel();
  const rk = ps.filter((p) => p.matches > 0).sort((a, b) => b.elo - a.elo);
  render(
    html`<div class="bar"><h2>Head to head</h2></div>${
      !duel
        ? html`<div class="empty">Log at least two visited places, then come back to fight them against each other.</div>`
        : html`<div class="s" style="color:var(--muted)">Which one was better overall? Go with your gut. Your ranking builds itself.</div><div class="vs">${duel.map(
            (p) => html`<button @click=${() => vote(p.id)}>${p.name}<small>${[p.regionName, cn(p.country)].filter(Boolean).join(', ')}</small></button>`,
          )}</div><div style="text-align:center"><button class="btn ghost sm" @click=${() => { pickDuel(); renderRank(); }}>Can't compare these</button></div>`
    }${
      rk.length
        ? html`<div class="grp">Your ranking</div>${rk.map(
            (p, i) => html`<div class="card" @click=${() => openPlace(p.id)}><div class="score mono" style="text-align:left;min-width:34px">${i + 1}</div><div class="grow"><div class="t">${p.name}</div><div class="s">${cn(p.country) + ' · ' + p.matches + ' match' + (p.matches > 1 ? 'es' : '')}</div></div><div class="s mono">${p.elo}</div></div>`,
          )}<div style="margin-top:10px"><button class="btn ghost sm" @click=${() => {
            S.places.forEach((p) => {
              p.elo = 1500;
              p.matches = 0;
              store.put(p);
            });
            duel = null;
            renderRank();
          }}>Reset ranking</button></div>`
        : nothing
    }`,
    $('#c-rank'),
  );
}
