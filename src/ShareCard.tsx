// L'immagine da condividere. Il percorso è disegnato senza mappa: niente loghi
// di terzi, e chi la vede non legge dove sei.
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { km, kmh } from './format.ts';
import { speedColor } from './speed.ts';
import type { Line, Stats } from './track.ts';

const W = 360;
const H = 270;
const PAD = 26;

/** Pezzi dello stesso colore, in coordinate dell'immagine. */
export function paths(lines: Line[]) {
  const all = lines.flatMap((l) => l.coords);
  if (all.length < 2) return [];
  const mid = all[0].latitude;
  const x = (p: { longitude: number }) => p.longitude * Math.cos((mid * Math.PI) / 180);
  const min = (f: (p: (typeof all)[0]) => number) => all.reduce((m, p) => Math.min(m, f(p)), Infinity);
  const max = (f: (p: (typeof all)[0]) => number) => all.reduce((m, p) => Math.max(m, f(p)), -Infinity);
  const [x0, x1, y0, y1] = [min(x), max(x), min((p) => p.latitude), max((p) => p.latitude)];
  const k = Math.min((W - 2 * PAD) / (x1 - x0 || 1e-9), (H - 2 * PAD) / (y1 - y0 || 1e-9));
  const at = (p: (typeof all)[0]) => `${(W / 2 + (x(p) - (x0 + x1) / 2) * k).toFixed(1)} ${(H / 2 - (p.latitude - (y0 + y1) / 2) * k).toFixed(1)}`;
  const out: { d: string; color: string; lift: boolean }[] = [];
  for (const l of [...lines].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'lift' ? -1 : 1)))
    for (let i = 1; i < l.coords.length; i++) {
      const lift = l.kind === 'lift';
      const color = lift ? '#5F7690' : speedColor(l.coords[i].speed);
      const last = out.at(-1);
      if (i > 1 && last?.color === color) last.d += `L${at(l.coords[i])}`;
      else out.push({ d: `M${at(l.coords[i - 1])}L${at(l.coords[i])}`, color, lift });
    }
  return out;
}

export function ShareCard({ ref, title, lines, stats }: { ref: Ref<ComponentRef<typeof View>>; title: string; lines: Line[]; stats: Stats }) {
  const cell = (value: string, unit: string, label: string) => (
    <View style={{ flex: 1 }}>
      <Text style={s.value}>
        {value}
        <Text style={s.unit}> {unit}</Text>
      </Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
  return (
    <View ref={ref} collapsable={false} style={s.card}>
      <Text style={s.title}>{title}</Text>
      <Svg width={W} height={H}>
        {paths(lines).map((p, i) => (
          <Path key={i} d={p.d} stroke={p.color} strokeWidth={p.lift ? 2 : 4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
      </Svg>
      <View style={s.foot}>
        <View style={{ flexDirection: 'row' }}>
          <Text style={s.max}>{kmh(stats.max)}</Text>
          <Text style={[s.unit, { alignSelf: 'flex-end', marginBottom: 12, marginLeft: 6 }]}>km/h di massima</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {cell(km(stats.distance), 'km', 'Distanza')}
          {cell(Math.round(stats.drop).toString(), 'm', 'Dislivello')}
          {cell(stats.runs.toString(), '', 'Discese')}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: W, height: 540, backgroundColor: '#0B1B2B', justifyContent: 'space-between' },
  title: { color: '#F3F7FB', fontSize: 22, fontWeight: '800', paddingTop: 24, paddingHorizontal: 24 },
  foot: { paddingHorizontal: 24, paddingBottom: 24, gap: 10 },
  max: { color: '#FFFFFF', fontSize: 64, lineHeight: 70, fontWeight: '800', letterSpacing: -2 },
  value: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  unit: { color: '#A3B3C2', fontSize: 14, fontWeight: '500' },
  label: { color: '#A3B3C2', fontSize: 14 },
});
