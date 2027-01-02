// Il profilo di un tragitto: quota e velocità nel tempo, in pochi punti da disegnare.
import type { Fix } from './track.ts';

export type Point = { t: number; alt: number; speed: number; latitude: number; longitude: number };

const MAX_ACC = 35;
const SMOOTH = 8; // s: la quota del GPS balla di qualche metro

export function profile(fixes: Fix[], count = 160): Point[] {
  const good: Point[] = [];
  let alt: number | null = null;
  for (const f of fixes) {
    if (f.acc == null || f.acc < 0 || f.acc > MAX_ACC) continue;
    const before = good.at(-1);
    const dt = before ? (f.t - before.t) / 1000 : 0;
    if (f.alt != null) alt = alt == null || dt > 60 ? f.alt : alt + (f.alt - alt) * (1 - Math.exp(-dt / SMOOTH));
    if (alt == null) continue;
    // Le stesse misure che scarta track.ts: troppo incerte per mostrarle.
    const error = Math.max(0.3, f.speedAcc ?? 1);
    const sure = f.speed != null && f.speed >= 0 && f.speed <= 70 && error <= Math.max(1.5, f.speed / 5);
    const speed = sure ? f.speed! : (before?.speed ?? 0);
    good.push({ t: f.t, alt, speed, latitude: f.lat, longitude: f.lon });
  }
  if (good.length <= count) return good;
  // Di ogni gruppo si tiene il punto più veloce: le punte non devono sparire.
  const size = good.length / count;
  return Array.from({ length: count }, (_, i) =>
    good.slice(Math.floor(i * size), Math.max(Math.floor(i * size) + 1, Math.floor((i + 1) * size))).reduce((a, b) => (b.speed > a.speed ? b : a)),
  );
}

/** Il fondo scala del tachimetro: cresce se la massima lo supera. */
export const scaleFor = (kmh: number) => [100, 140, 200, 260].find((s) => kmh <= s * 0.97) ?? 260;
