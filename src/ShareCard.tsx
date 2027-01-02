// L'immagine da condividere. Il percorso è disegnato senza mappa: niente loghi
// di terzi, e chi la vede non legge dove sei.
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';

import { km, kmh } from './format.ts';
import { speedColor } from './speed.ts';
import type { Line, Stats } from './track.ts';
import { rounded } from './ui';

const W = 360;
const H = 270;
const PAD = 26;

/** Pezzi dello stesso colore, in coordinate dell'immagine. */
export function paths(lines: Line[], W: number, H: number, PAD: number) {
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
  const track = paths(lines, W, H, PAD);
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
      <LinearGradient colors={['#1B0B35', '#0A1526', '#070F19']} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={s.head}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.brand}>Lamina</Text>
      </View>
      <View>
        <Svg width={W} height={H}>
          {track.map((p, i) => !p.lift && <Path key={`alone${i}`} d={p.d} stroke={p.color} strokeWidth={14} strokeOpacity={0.16} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
          {track.map((p, i) => (
            <Path key={i} d={p.d} stroke={p.color} strokeWidth={p.lift ? 2 : 4.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
        </Svg>
      </View>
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
  card: { width: W, height: 540, backgroundColor: '#070F19', justifyContent: 'space-between' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, paddingTop: 24, paddingHorizontal: 24 },
  title: { ...rounded, flexShrink: 1, color: '#F3F7FB', fontSize: 21, fontWeight: '800' },
  brand: { ...rounded, color: '#FF5CA3', fontSize: 17, fontWeight: '900' },
  foot: { paddingHorizontal: 24, paddingBottom: 24, gap: 10 },
  max: { ...rounded, color: '#FFFFFF', fontSize: 76, lineHeight: 82, fontWeight: '900', letterSpacing: -3 },
  value: { ...rounded, color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  unit: { color: '#A3B3C2', fontSize: 14, fontWeight: '500' },
  label: { color: '#A3B3C2', fontSize: 14 },
});
