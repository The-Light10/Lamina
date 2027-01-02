// Registra il tragitto. Vive fuori da React, perché iOS può svegliare l'app in
// background, con lo schermo spento, solo per consegnare una posizione.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { defineLocationTask, Location, LocationAccuracy, LocationProfile, LocationScope, LocationUpdatesHandle, type Position, type PositionWatchHandle } from 'expo-location/next';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { createTrip, deleteTrip, finishTrip, loadFixes, saveFix, unfinishedTrip } from './db.ts';
import { syncLive } from './live.ts';
import { replay, Track } from './track.ts';

const TASK = 'lamina-trip';
const PROFILE = LocationProfile.OTHER_NAVIGATION; // massima precisione, senza agganciarsi alle strade
const FORGOTTEN = 4 * 3600e3;

export type Recording = {
  id: number;
  start: number;
  track: Track;
  /** false: il GPS si ferma se lo schermo si spegne (Expo Go, o permesso "Sempre" negato). */
  background: boolean;
};
type Snapshot = { version: number; rec: Recording | null; error: string | null };
export class PermissionError extends Error {}

let snap: Snapshot = { version: 0, rec: null, error: null };
let watcher: PositionWatchHandle | null = null;
const listeners = new Set<() => void>();

function publish(patch: Partial<Snapshot> = {}) {
  snap = { ...snap, ...patch, version: snap.version + 1 };
  syncLive(snap.rec);
  // Ridisegnare la mappa in background rallenta la consegna del GPS, e iOS sospende l'app.
  if (AppState.currentState === 'active') listeners.forEach((f) => f());
}
AppState.addEventListener('change', (s) => {
  if (s === 'active') listeners.forEach((f) => f());
});
export const useRecorder = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => snap,
  );

function onPosition(p: Position) {
  const rec = snap.rec;
  if (!rec || p.timestamp < rec.start) return; // la prima posizione può essere vecchia
  const fix = {
    t: Math.round(p.timestamp),
    lat: p.coordinates.latitude,
    lon: p.coordinates.longitude,
    alt: p.verticalAccuracy != null && p.verticalAccuracy > 0 && p.verticalAccuracy <= 25 ? (p.mslAltitude ?? p.altitude) : null,
    speed: p.speed,
    acc: p.horizontalAccuracy,
    speedAcc: p.speedAccuracy,
  };
  if (!rec.track.add(fix)) return;
  saveFix(rec.id, fix);
  publish({ error: null });
}
const onError = (e: { message: string }) => publish({ error: e.message });

defineLocationTask({ taskName: TASK, onPosition, onError });
const handle = new LocationUpdatesHandle(TASK).withProfile(PROFILE);

async function startGps(always: boolean): Promise<boolean> {
  if (always) {
    try {
      await handle.start();
      return true;
    } catch {
      // Expo Go non ha il GPS in background: si usa quello a schermo acceso.
    }
  }
  watcher?.dispose();
  watcher = Location.watchPosition({ profile: PROFILE, onPosition, onError });
  activateKeepAwakeAsync(TASK).catch(() => {});
  return false;
}

async function stopGps() {
  watcher?.dispose();
  watcher = null;
  deactivateKeepAwake(TASK).catch(() => {});
  if (await handle.hasStarted().catch(() => false)) await handle.stop();
}

export async function start() {
  if (snap.rec) return;
  const fg = await Location.requestForegroundPermissions();
  if (!fg.granted) throw new PermissionError('Senza la posizione non posso misurare la velocità.');
  if (fg.accuracy === LocationAccuracy.REDUCED) throw new PermissionError('Attiva "Posizione esatta": con quella approssimativa la velocità è sbagliata.');
  const bg = await Location.requestBackgroundPermissions().catch(() => null);
  if (snap.rec) return; // doppio tocco
  const now = Date.now();
  const rec: Recording = { id: createTrip(now), start: now, track: new Track(), background: true };
  publish({ rec, error: null });
  try {
    const background = await startGps(bg?.scope === LocationScope.ALWAYS);
    publish({ rec: { ...rec, background } });
  } catch (e) {
    deleteTrip(rec.id);
    publish({ rec: null });
    throw e;
  }
}

/** Restituisce l'id del tragitto salvato, o null se era vuoto. */
export async function stop(): Promise<number | null> {
  const rec = snap.rec;
  if (!rec) return null;
  publish({ rec: null, error: null });
  const id = close(rec.id, rec.track, Date.now());
  await stopGps();
  return id;
}

function close(id: number, track: Track, at: number) {
  if (track.lines.length === 0 && track.tail().every((l) => l.coords.length < 2)) {
    deleteTrip(id);
    return null;
  }
  finishTrip(id, at, { ...track.stats(), current: 0 });
  return id;
}

// Se l'app è stata chiusa a metà, il tragitto riprende da dove era.
function restore() {
  const trip = unfinishedTrip();
  if (!trip) {
    stopGps().catch(() => {});
    return;
  }
  const track = replay(loadFixes(trip.id));
  const lastSeen = Math.max(trip.start, track.heard);
  if (Date.now() - lastSeen > FORGOTTEN) {
    close(trip.id, track, lastSeen);
    stopGps().catch(() => {});
    return;
  }
  const rec: Recording = { ...trip, track, background: true };
  snap = { version: 1, rec, error: null };
  (async () => {
    if (await handle.hasStarted().catch(() => false)) return;
    const bg = await Location.getBackgroundPermissions().catch(() => null);
    const background = await startGps(bg?.scope === LocationScope.ALWAYS);
    if (snap.rec?.id === rec.id) publish({ rec: { ...snap.rec, background } });
  })().catch(onError);
}
restore();
syncLive(snap.rec);
