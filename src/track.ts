// Dai punti GPS alle statistiche. Nessuna dipendenza da iOS: si prova con `npm test`.

export type Fix = {
  t: number; // ms
  lat: number;
  lon: number;
  alt: number | null; // m sul mare
  speed: number | null; // m/s, misurata dal GPS
  acc: number | null; // precisione orizzontale, m
  speedAcc: number | null; // m/s
};

/** ski = discesa (o piano), lift = risalita con un impianto. */
export type Kind = 'ski' | 'lift';
export type Coord = { latitude: number; longitude: number; speed: number };
/** run: indice della discesa a cui appartiene, -1 per le risalite e per il piano iniziale. */
export type Line = { id: number; kind: Kind; run: number; coords: Coord[] };
export type Run = { start: number; end: number; max: number; avg: number; distance: number; drop: number };
export type Stats = {
  current: number; // m/s
  max: number; // m/s, solo in discesa
  avg: number; // m/s, solo in discesa e in movimento
  distance: number; // m in discesa
  drop: number; // m di dislivello in discesa
  runs: number;
  kind: Kind;
};

const MAX_ACC = 35; // m: oltre, il punto non è affidabile
const MAX_SPEED = 70; // m/s: oltre, è un salto del GPS
const MOVING = 1; // m/s: sotto, si è fermi
const TURN = 15; // m di quota per dire che si è cambiato verso
const SAME = 2; // m di tolleranza attorno al punto più alto o più basso
const LAG = 8000; // ms: la quota smussata arriva in ritardo, i punti più recenti restano in sospeso
const DRAW_EVERY = 5; // m fra due punti disegnati
const LINE_POINTS = 200; // linee corte: la mappa ridisegna solo l'ultima

type Step = Sum & { t: number; coord: Coord | null; gap: boolean };
type Sum = { dist: number; time: number; max: number };
const zero = (): Sum => ({ dist: 0, time: 0, max: 0 });

export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export class Track {
  last: Fix | null = null;
  lines: Line[] = [];

  private kind: Kind | null = null; // null finché la quota non dice in che verso si va
  private ski = zero();
  // Ciò che è successo dopo l'ultimo punto più alto (o più basso). Solo dopo TURN metri
  // si sa se appartiene alla discesa o alla risalita, e allora viene assegnato per intero.
  private pending: Step[] = [];
  private open: Coord | null = null; // ultimo punto assegnato: da qui riparte la linea

  private alt: number | null = null;
  private hi = -Infinity;
  private lo = Infinity;
  private pastDrop = 0;
  private runSums: (Sum & { start: number; end: number; drop: number })[] = [];

  private speed = 0;
  private measured: number | null = null; // ultima velocità misurata dal GPS
  private drawn: Fix | null = null;
  private rejected = 0;
  private nextId = 0;

  /** Restituisce false se il punto è stato scartato. */
  add(p: Fix): boolean {
    if (p.acc == null || p.acc < 0 || p.acc > MAX_ACC) return false;
    const prev = this.last;
    let gap = false;
    const step: Step = { ...zero(), t: p.t, coord: null, gap: false };
    if (prev) {
      const dt = (p.t - prev.t) / 1000;
      if (dt <= 0) return false;
      const d = metres(prev, p);
      gap = dt > 60 && d > 200;
      // Un salto impossibile si scarta, ma se i punti insistono è quello vecchio a essere sbagliato.
      if (!gap && d > 50 && d / dt > MAX_SPEED) {
        if (++this.rejected < 4) return false;
        gap = true;
      }
      const gps = p.speed != null && p.speed >= 0 && p.speed <= MAX_SPEED && (p.speedAcc == null || (p.speedAcc >= 0 && p.speedAcc <= 4)) ? p.speed : null;
      this.speed = gps ?? (gap || dt > 10 ? 0 : d / dt);
      if (!gap && this.speed >= MOVING) {
        // Uno sbalzo della posizione non è strada fatta: vale al massimo quanto dice la velocità misurata.
        step.dist = gps != null && this.measured != null ? Math.min(d, Math.max(gps, this.measured) * dt * 1.2 + 2) : d;
        step.time = Math.min(dt, 60);
        // Conta solo se due misure vicine concordano: un singolo picco è un errore.
        if (gps != null && this.measured != null && dt <= 5) step.max = Math.min(gps, this.measured);
      }
      this.measured = gps;
      if (p.alt != null) this.alt = this.alt == null || gap ? p.alt : this.alt + (p.alt - this.alt) * (1 - Math.exp(-dt / 4));
    } else {
      this.alt = p.alt;
      this.speed = Math.max(0, p.speed ?? 0);
    }
    this.rejected = 0;
    this.last = p;
    if (gap || !this.drawn || metres(this.drawn, p) >= DRAW_EVERY) {
      this.drawn = p;
      step.coord = { latitude: p.lat, longitude: p.lon, speed: this.speed };
      step.gap = gap;
    }
    this.pending.push(step);
    this.classify();
    return true;
  }

  stats(): Stats {
    const s = { ...this.ski };
    if (this.kind !== 'lift') for (const p of this.pending) merge(s, p);
    return {
      current: this.speed,
      max: s.max,
      avg: s.time > 0 ? s.dist / s.time : 0,
      distance: s.dist,
      drop: this.pastDrop + (this.kind === 'ski' ? this.hi - this.lo : 0),
      runs: this.runSums.length,
      kind: this.kind ?? 'ski',
    };
  }

  /** Le discese, dalla prima. */
  runs(): Run[] {
    return this.runSums.map((r, i) => {
      const s = { ...r };
      const open = this.kind === 'ski' && i === this.runSums.length - 1;
      if (open) for (const p of this.pending) merge(s, p);
      return { start: r.start, end: r.end, max: s.max, avg: s.time > 0 ? s.dist / s.time : 0, distance: s.dist, drop: open ? this.hi - this.lo : r.drop };
    });
  }

  /** Il pezzo più recente, non ancora assegnato: si disegna con il colore del verso attuale. */
  tail(): Line[] {
    return this.pieces(this.pending).map((coords, i) => ({ id: -1 - i, kind: this.kind ?? 'ski', run: this.kind === 'ski' ? this.runSums.length - 1 : -1, coords }));
  }

  private classify() {
    const a = this.alt;
    if (a == null) return;
    if (this.kind == null) {
      this.hi = Math.max(this.hi, a);
      this.lo = Math.min(this.lo, a);
      if (a < this.hi - TURN) this.descend();
      else if (a > this.lo + TURN) this.climb();
    } else if (this.kind === 'ski') {
      if (a <= this.lo + SAME) {
        this.lo = Math.min(this.lo, a);
        this.commit('ski');
      } else if (a > this.lo + TURN) {
        this.pastDrop += this.hi - this.lo;
        this.runSums.at(-1)!.drop = this.hi - this.lo;
        this.climb();
      }
    } else if (a >= this.hi - SAME) {
      this.hi = Math.max(this.hi, a);
      this.commit('lift');
    } else if (a < this.hi - TURN) this.descend();
  }

  private descend() {
    this.kind = 'ski';
    const from = this.pending[0]?.t ?? this.last!.t;
    this.runSums.push({ ...zero(), start: from, end: from, drop: 0 });
    this.lo = this.alt!;
    this.commit('ski');
  }

  private climb() {
    this.kind = 'lift';
    this.hi = this.alt!;
    this.commit('lift');
  }

  private commit(kind: Kind) {
    const until = this.last!.t - LAG;
    let n = 0;
    while (n < this.pending.length && this.pending[n].t <= until) n++;
    if (n === 0) return;
    const steps = this.pending.splice(0, n);
    const run = kind === 'ski' ? this.runSums.length - 1 : -1;
    if (kind === 'ski')
      for (const s of steps) {
        merge(this.ski, s);
        merge(this.runSums[run], s);
        if (s.time > 0) this.runSums[run].end = s.t; // le soste in fondo non allungano la discesa
      }
    const pieces = this.pieces(steps);
    pieces.forEach((coords, i) => {
      if (coords.length < 2) return;
      const old = this.lines.at(-1);
      if (i === 0 && old?.kind === kind && old.run === run && old.coords.length < LINE_POINTS && old.coords.at(-1) === coords[0]) {
        this.lines[this.lines.length - 1] = { ...old, coords: [...old.coords, ...coords.slice(1)] };
      } else this.lines.push({ id: this.nextId++, kind, run, coords });
    });
    this.open = pieces.at(-1)!.at(-1) ?? null;
  }

  /** I punti da disegnare, spezzati dove è mancato il segnale. */
  private pieces(steps: Step[]): Coord[][] {
    const out: Coord[][] = [this.open ? [this.open] : []];
    for (const s of steps) {
      if (!s.coord) continue;
      if (s.gap) out.push([]);
      out.at(-1)!.push(s.coord);
    }
    return out;
  }
}

function merge(into: Sum, s: Sum) {
  into.dist += s.dist;
  into.time += s.time;
  into.max = Math.max(into.max, s.max);
}

export function replay(fixes: Fix[]): Track {
  const t = new Track();
  for (const f of fixes) t.add(f);
  return t;
}
