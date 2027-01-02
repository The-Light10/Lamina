import assert from 'node:assert/strict';
import { test } from 'node:test';

import { profile, scaleFor } from '../src/profile.ts';

const fix = (i: number, speed: number | null = 10, acc = 5, alt: number | null = 2000 - i) => ({ t: i * 1000, lat: 46.5 + i * 1e-5, lon: 11.7, alt, speed, acc, speedAcc: 0.5 });

test('il profilo resta corto e non perde la punta di velocità', () => {
  const p = profile(Array.from({ length: 5000 }, (_, i) => fix(i, i === 3217 ? 31 : 10)));
  assert.equal(p.length, 160);
  assert.equal(Math.max(...p.map((x) => x.speed)), 31);
  assert.ok(p.every((x, i) => i === 0 || x.t > p[i - 1].t));
});

test('punti imprecisi, senza quota o senza velocità non rompono il profilo', () => {
  assert.deepEqual(profile([]), []);
  assert.deepEqual(profile([fix(0, 10, 5, null)]), []);
  const p = profile([fix(0, 8), fix(1, 50, 200), fix(2, null), fix(3, 9)]);
  assert.deepEqual(p.map((x) => x.speed), [8, 8, 9]);
});

test('il fondo scala sale prima che la lancetta arrivi in fondo', () => {
  assert.deepEqual([0, 97, 98, 139, 500].map(scaleFor), [100, 100, 140, 200, 260]);
});
