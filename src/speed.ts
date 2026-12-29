// Dal giallo al viola: colori che le piste (verdi, blu, rosse, nere) non usano.
export const SPEED_BANDS = [
  { from: 0, color: '#FFB000' },
  { from: 20, color: '#FF7A1A' },
  { from: 40, color: '#FF2D87' },
  { from: 60, color: '#C400C8' },
  { from: 80, color: '#6A00E0' },
];
export const speedColor = (ms: number) => SPEED_BANDS.findLast((b) => ms * 3.6 >= b.from)?.color ?? SPEED_BANDS[0].color;
