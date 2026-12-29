import type { Stats } from './track.ts';

type Past = { id: number; start: number; stats: Stats };
export type Season = { name: string; days: number; distance: number; drop: number; runs: number; max: number; maxTrip: number };

/** La stagione va da agosto a luglio. */
const startYear = (t: number) => {
  const d = new Date(t);
  return d.getFullYear() - (d.getMonth() < 7 ? 1 : 0);
};

export function season(trips: Past[], now: number): Season | null {
  const year = startYear(now);
  const mine = trips.filter((t) => startYear(t.start) === year);
  if (!mine.length) return null;
  const best = mine.reduce((a, b) => (b.stats.max > a.stats.max ? b : a));
  const sum = (f: (s: Stats) => number) => mine.reduce((n, t) => n + f(t.stats), 0);
  return {
    name: `${year}/${String((year + 1) % 100).padStart(2, '0')}`,
    days: new Set(mine.map((t) => new Date(t.start).toDateString())).size,
    distance: sum((s) => s.distance),
    drop: sum((s) => s.drop),
    runs: sum((s) => s.runs),
    max: best.stats.max,
    maxTrip: best.id,
  };
}

/** Vero se nessun tragitto precedente era così veloce (il primo in assoluto non conta). */
export function isRecord(trips: Past[], id: number) {
  const t = trips.find((x) => x.id === id);
  const before = t ? trips.filter((x) => x.start < t.start) : [];
  return !!t && before.length > 0 && before.every((x) => x.stats.max < t.stats.max);
}
