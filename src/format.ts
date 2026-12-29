export const kmh = (ms: number) => Math.round(ms * 3.6).toString();
export const kmh1 = (ms: number) => (ms * 3.6).toFixed(1).replace('.', ',');
export const km = (m: number) => (m / 1000).toFixed(m < 99950 ? 1 : 0).replace('.', ',');
export function duration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
