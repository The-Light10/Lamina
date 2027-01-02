// Tiene aggiornata la Dynamic Island. Gira anche in background, a ogni posizione del GPS.
import { AppState } from 'react-native';

import LiveActivity, { type LiveState } from '../modules/live-activity';
import type { Recording } from './recorder.ts';

const EVERY = 1500; // ms: iOS rallenta chi aggiorna troppo spesso
const WEAK = 6000; // ms senza una velocità misurata
const STALE = 30e3; // ms senza posizioni: la velocità mostrata non vale più

let trip: number | null = null;
let shown = '';
let sentAt = 0;
let later: ReturnType<typeof setTimeout> | null = null;
let latest: Recording | null = null;
// Una chiamata alla volta: partenza, aggiornamenti e fine devono arrivare nell'ordine giusto.
let queue: Promise<unknown> = Promise.resolve();
const run = (job: () => Promise<unknown>) => {
  queue = queue.then(job).catch(() => {}); // l'isola è un di più: se non va, la registrazione continua
};

function stateOf(rec: Recording): LiveState {
  const s = rec.track.stats();
  const { last } = rec.track;
  return {
    speed: Math.round(s.current * 3.6),
    max: Math.round(s.max * 3.6),
    distance: Math.round(s.distance / 100) / 10,
    drop: Math.round(s.drop),
    runs: s.runs,
    lift: s.kind === 'lift',
    // Anche se arrivano posizioni, senza una velocità affidabile il numero non si mostra.
    searching: !last || rec.track.heard - last.t > WEAK,
  };
}

export function syncLive(rec: Recording | null) {
  if (!LiveActivity) return;
  const live = LiveActivity;
  latest = rec;
  if (!rec) {
    if (later) clearTimeout(later);
    later = null;
    trip = null;
    run(() => live.end());
    return;
  }
  if (rec.id !== trip) {
    trip = rec.id;
    const state = stateOf(rec);
    shown = JSON.stringify(state);
    sentAt = Date.now();
    run(async () => {
      // Dopo una chiusura improvvisa l'attività di prima può essere ancora lì: si riusa.
      if ((await live.status()) === 'active') await live.update(state, 0);
      else await live.start(rec.start, state);
    });
    return;
  }
  const wait = sentAt + EVERY - Date.now();
  if (wait <= 0) return send();
  later ??= setTimeout(send, wait);
}

function send() {
  if (later) clearTimeout(later);
  later = null;
  if (!latest || !LiveActivity) return;
  const live = LiveActivity;
  const state = stateOf(latest);
  const next = JSON.stringify(state);
  // In movimento si manda comunque ogni tanto, per spostare in avanti la scadenza.
  if (next === shown && Date.now() - sentAt < STALE / 3) return;
  shown = next;
  sentAt = Date.now();
  // Da fermi iOS smette di mandare posizioni: lì il silenzio è normale e lo zero resta valido.
  run(() => live.update(state, state.speed >= 4 ? Date.now() + STALE : 0));
}

// iOS chiude da solo le attività dopo 8 ore. Si possono riaprire solo con l'app davanti.
AppState.addEventListener('change', (s) => {
  const rec = latest;
  if (s !== 'active' || !rec || !LiveActivity) return;
  const live = LiveActivity;
  run(async () => {
    if ((await live.status()) === 'ended') await live.start(rec.start, stateOf(rec));
  });
});
