import { openDatabaseSync } from 'expo-sqlite';

import type { Fix, Stats } from './track.ts';

const db = openDatabaseSync('tachiclaude.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS trips(id INTEGER PRIMARY KEY, start INTEGER NOT NULL, stop INTEGER, stats TEXT);
  CREATE TABLE IF NOT EXISTS fixes(
    trip INTEGER NOT NULL, t INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
    alt REAL, speed REAL, acc REAL, speedAcc REAL, PRIMARY KEY(trip, t)) WITHOUT ROWID;
`);

export type Trip = { id: number; start: number; stop: number; stats: Stats };

export const createTrip = (start: number) => db.runSync('INSERT INTO trips(start) VALUES (?)', start).lastInsertRowId;
export const saveFix = (trip: number, f: Fix) =>
  db.runSync('INSERT OR IGNORE INTO fixes VALUES (?,?,?,?,?,?,?,?)', trip, f.t, f.lat, f.lon, f.alt, f.speed, f.acc, f.speedAcc);
export const loadFixes = (trip: number) =>
  db.getAllSync<Fix>('SELECT t, lat, lon, alt, speed, acc, speedAcc FROM fixes WHERE trip = ? ORDER BY t', trip);
export const finishTrip = (id: number, stop: number, stats: Stats) =>
  db.runSync('UPDATE trips SET stop = ?, stats = ? WHERE id = ?', stop, JSON.stringify(stats), id);
export const unfinishedTrip = () =>
  db.getFirstSync<{ id: number; start: number }>('SELECT id, start FROM trips WHERE stop IS NULL ORDER BY id DESC');
export const listTrips = (): Trip[] =>
  db
    .getAllSync<{ id: number; start: number; stop: number; stats: string }>('SELECT * FROM trips WHERE stop IS NOT NULL ORDER BY start DESC')
    .map((r) => ({ ...r, stats: JSON.parse(r.stats) }));
export function deleteTrip(id: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM fixes WHERE trip = ?', id);
    db.runSync('DELETE FROM trips WHERE id = ?', id);
  });
}
