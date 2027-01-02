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
const MAX_ERROR = 1.5; // m/s: una velocità più incerta di così non dice niente, a meno che si vada forte
const ACCEL = 2; // m/s: di quanto cambia di solito la velocità in un secondo
const BRAKE = 5; // m/s: di quanto può calare in un secondo
const GO = 0.8; // m/s: da qui ci si muove
const STOP = 0.5; // m/s: da qui si è fermi. Più bassa, così il numero non va e viene
const NEAR = 5; // s: fra due misure più lontane la velocità può essere cambiata, e la strada la dice la posizione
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

  /** Ora dell'ultima posizione arrivata, anche se senza una velocità affidabile. */
  heard = 0;
  private speed = 0; // quella da mostrare: 0 se si è fermi
  private level = 0; // la stima, prima di decidere se ci si muove
  private doubt = Infinity; // quanto è incerta la stima (varianza)
  private odd = false; // l'ultima misura era troppo diversa per crederci subito
  private drawn: Fix | null = null;
  private rejected = 0;
  private nextId = 0;

  /** Restituisce false se il punto è stato scartato. */
  add(p: Fix): boolean {
    if (p.acc == null || p.acc < 0 || p.acc > MAX_ACC || p.t <= this.heard) return false;
    this.heard = p.t;
    // In casa, o appena partiti, iOS manda una posizione approssimata senza velocità, o con una molto incerta.
    // Ricavarla dalla distanza fra due punti vorrebbe dire inventarla: il punto si conserva, ma non conta.
    const error = Math.max(0.3, p.speedAcc ?? 1);
    if (p.speed == null || p.speed < 0 || p.speed > MAX_SPEED || error > Math.max(MAX_ERROR, p.speed / 5)) return true;
    const prev = this.last;
    let gap = false;
    const step: Step = { ...zero(), t: p.t, coord: null, gap: false };
    if (prev) {
      const dt = (p.t - prev.t) / 1000;
      const d = metres(prev, p);
      gap = dt > 60 && d > 200;
      // Un salto impossibile si scarta, ma se i punti insistono è quello vecchio a essere sbagliato.
      if (!gap && d > 50 && d / dt > MAX_SPEED) {
        if (++this.rejected < 4) return false;
        gap = true;
      }
      const before = this.speed;
      this.measure(p.speed, error, dt);
      const top = Math.max(before, this.speed);
      if (!gap && top > 0) {
        if (dt <= NEAR) {
          // La velocità è più precisa della posizione: la strada si ricava da lei, e uno sbalzo non la gonfia.
          step.dist = ((before + this.speed) / 2) * dt;
          step.time = dt;
          // Conta quando la misura dopo la conferma: se crolla subito, era un errore.
          step.max = Math.min(before, this.speed + BRAKE * dt);
        } else if (d > Math.hypot(prev.acc!, p.acc)) {
          step.dist = Math.min(d, top * dt * 1.2);
          step.time = Math.min(dt, step.dist / top);
        }
      }
      if (p.alt != null) this.alt = this.alt == null || gap ? p.alt : this.alt + (p.alt - this.alt) * (1 - Math.exp(-dt / 4));
    } else {
      this.alt = p.alt;
      this.measure(p.speed, error, 0);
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

  /**
   * Un filtro di Kalman: ogni misura sposta il numero tanto più quanto più è sicura. Quelle buone
   * passano quasi intere, quelle incerte si smussano, e il numero non trema.
   */
  private measure(speed: number, error: number, dt: number) {
    const before = this.doubt + ACCEL ** 2 * dt;
    const noise = error ** 2;
    // Un cambio che nessuno può fare: la prima volta non ci si crede, la seconda sì.
    this.odd = !this.odd && Math.abs(speed - this.level) > 4 * Math.sqrt(before + noise);
    if (this.odd) {
      this.doubt = before;
      return;
    }
    const weight = before === Infinity ? 1 : before / (before + noise);
    // Più piccola del suo stesso errore, non si distingue da fermi. Chi si muove già ha bisogno di meno prove.
    const real = speed > (this.speed > 0 ? error / 2 : error);
    this.level += weight * ((real ? speed : 0) - this.level);
    this.doubt = weight * noise;
    this.speed = this.level >= (this.speed > 0 ? STOP : GO) ? this.level : 0;
  }

  stats(): Stats {
    const s = { ...this.ski };
    if (this.kind !== 'lift') for (const p of this.pending) merge(s, p);
    return {
      current: this.speed,
      // La massima non può essere più bassa del numero che si sta leggendo.
      max: this.kind === 'lift' ? s.max : Math.max(s.max, this.speed),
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
