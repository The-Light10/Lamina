import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isRecord, season } from '../src/season.ts';
import { speedColor } from '../src/speed.ts';
import { replay, Track, type Fix } from '../src/track.ts';

const LAT = 46;
const M = 1 / 111195; // gradi per metro
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;

/** Un tragitto con un punto al secondo. Ogni tappa: secondi, m/s, metri di quota al secondo. */
function ride(legs: [number, number, number][], noise = 0, start = 1500): Fix[] {
  seed = 1;
  const out: Fix[] = [];
  let y = 0, alt = start, t = 1e12;
  for (const [secs, v, climb] of legs)
    for (let i = 0; i < secs; i++) {
      y += v; alt += climb; t += 1000;
      out.push({ t, lat: LAT + (y + rnd() * noise) * M, lon: 7 + rnd() * noise * M, alt: alt + rnd() * noise * 1.5, speed: Math.max(0, v + rnd() * noise * 0.2), acc: 5, speedAcc: 0.5 });
    }
  return out;
}
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a}, atteso ${b} ± ${tol}`);

test('una giornata: impianto, discesa, coda, impianto, discesa', () => {
  const s = replay(ride([[60, 0, 0], [300, 5, 1.5], [30, 0, 0], [100, 15, -3], [120, 0, 0], [200, 5, 1.5], [50, 20, -4]], 2)).stats();
  assert.equal(s.runs, 2);
  near(s.max, 20, 0.6, 'massima');
  near(s.distance, 2500, 120, 'distanza');
  near(s.avg, 2500 / 150, 1.2, 'media');
  near(s.drop, 500, 30, 'dislivello');
});

test("la cabinovia veloce non conta nella massima né nella media", () => {
  const s = replay(ride([[100, 8, -1], [10, 0, 0], [300, 12, 3]])).stats();
  assert.equal(s.kind, 'lift');
  near(s.max, 8, 0.1, 'massima');
  near(s.avg, 8, 0.2, 'media');
});

test("l'inizio della discesa conta anche se si riconosce dopo", () => {
  const s = replay(ride([[200, 5, 1.5], [3, 25, -1], [30, 10, -2]])).stats();
  assert.equal(s.kind, 'ski');
  near(s.max, 25, 0.1, 'massima');
});

test('in piano (a piedi, in auto) le statistiche ci sono comunque', () => {
  const s = replay(ride([[60, 10, 0]], 2)).stats();
  near(s.max, 10, 0.5, 'massima');
  near(s.distance, 590, 30, 'distanza');
});

test('fermi: il tremolio del GPS non aggiunge metri', () => {
  const s = replay(ride([[600, 0, 0]], 4)).stats();
  assert.equal(s.distance, 0);
  assert.equal(s.runs, 0);
});

test('un picco isolato e un salto non falsano la massima', () => {
  const f = ride([[100, 10, -1]]);
  f[50] = { ...f[50], speed: 60 };
  f[70] = { ...f[70], lat: f[70].lat + 2000 * M };
  const s = replay(f).stats();
  near(s.max, 10, 0.1, 'massima');
  near(s.distance, 990, 20, 'distanza');
});

test('punti imprecisi, doppi o fuori ordine vengono scartati', () => {
  const [a, b] = ride([[2, 10, 0]]);
  const t = new Track();
  assert.equal(t.add({ ...a, acc: 200 }), false);
  assert.equal(t.add({ ...a, acc: null }), false);
  assert.equal(t.add(b), true);
  assert.equal(t.add(b), false);
  assert.equal(t.add(a), false);
});

test('un buco nel segnale spezza la linea e non inventa distanza', () => {
  const f = ride([[50, 10, -1], [300, 10, -1], [50, 10, -1]]);
  const t = replay([...f.slice(0, 50), ...f.slice(350)]);
  near(t.stats().distance, 980, 30, 'distanza');
  const lines = [...t.lines, ...t.tail()].filter((l) => l.coords.length > 1);
  for (const l of lines) for (let i = 1; i < l.coords.length; i++) assert.ok((l.coords[i].latitude - l.coords[i - 1].latitude) / M < 50);
});

test('le linee sono corte e continue', () => {
  const t = replay(ride([[3000, 10, -0.5]]));
  assert.ok(t.lines.every((l) => l.coords.length <= 210));
  for (let i = 1; i < t.lines.length; i++) assert.deepEqual(t.lines[i].coords[0], t.lines[i - 1].coords.at(-1));
});

test('otto ore di punti si rileggono in fretta', () => {
  const f = ride(Array.from({ length: 48 }, (_, i): [number, number, number] => (i % 2 ? [300, 12, -2] : [300, 5, 2])), 2);
  const t0 = performance.now();
  const s = replay([...f, ...f.map((p) => ({ ...p, t: p.t + 14400e3 }))]).stats();
  assert.equal(s.runs, 48);
  assert.ok(performance.now() - t0 < 2000);
});

test('ogni discesa ha i suoi numeri, e la somma torna', () => {
  const t = replay(ride([[300, 5, 1.5], [100, 15, -3], [120, 0, 0], [200, 5, 1.5], [50, 20, -4], [60, 0, 0]], 1));
  const [a, b, ...rest] = t.runs();
  const s = t.stats();
  assert.equal(rest.length, 0);
  near(a.max, 15, 0.4, 'massima 1');
  near(b.max, 20, 0.4, 'massima 2');
  near(a.drop, 300, 15, 'dislivello 1');
  near((a.end - a.start) / 1000, 100, 12, 'durata 1, senza la coda');
  near(a.distance + b.distance, s.distance, 1, 'somma distanze');
  near(a.drop + b.drop, s.drop, 0.01, 'somma dislivelli');
  assert.deepEqual([...new Set(t.lines.filter((l) => l.kind === 'ski').map((l) => l.run))], [0, 1]);
});

test('stagione da agosto a luglio, giorni diversi, record', () => {
  const at = (y: number, m: number, d: number, h: number, max: number, id: number) => ({ id, start: new Date(y, m, d, h).getTime(), stats: { current: 0, max, avg: 5, distance: 1000, drop: 100, runs: 2, kind: 'ski' as const } });
  const trips = [at(2026, 1, 3, 9, 30, 1), at(2026, 11, 28, 9, 20, 2), at(2026, 11, 28, 14, 25, 3), at(2027, 0, 5, 9, 31, 4)];
  const s = season(trips, new Date(2027, 0, 6).getTime())!;
  assert.deepEqual([s.name, s.days, s.runs, s.distance, s.max, s.maxTrip], ['2026/27', 2, 6, 3000, 31, 4]);
  assert.deepEqual(trips.map((t) => isRecord(trips, t.id)), [false, false, false, true]);
  assert.equal(season([], 0), null);
});

test('i colori coprono ogni velocità', () => {
  assert.notEqual(speedColor(0), speedColor(30));
  assert.equal(speedColor(-1), speedColor(0));
});

test('uno sbalzo della posizione non gonfia la distanza né la media', () => {
  const f = ride([[200, 12, -1]]).map((p, i) => (i < 100 ? p : { ...p, t: p.t + 5000, lat: p.lat + 350 * M }));
  const s = replay(f).stats();
  near(s.distance, 2400, 80, 'distanza');
  assert.ok(s.avg <= s.max * 1.02, `media ${s.avg}, massima ${s.max}`);
});
