import { memo } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { Polyline } from 'react-native-maps';

import { km, kmh, kmh1 } from './format.ts';
import type { Line, Stats } from './track.ts';

const light = { bg: '#FFFFFF', soft: '#EEF2F6', text: '#0B1B2B', dim: '#566573', accent: '#0062D6', stop: '#C62828' };
const dark: typeof light = { bg: '#111A24', soft: '#1F2C3A', text: '#F3F7FB', dim: '#A3B3C2', accent: '#2F80ED', stop: '#D64545' };
export const useColors = () => (useColorScheme() === 'dark' ? dark : light);

const TrackLine = memo(({ line }: { line: Line }) => (
  <Polyline coordinates={line.coords} strokeColor={line.kind === 'ski' ? '#E8308A' : '#6B7A88'} strokeWidth={line.kind === 'ski' ? 5 : 3} lineCap="round" lineJoin="round" />
));
export const TrackLines = ({ lines }: { lines: Line[] }) => lines.filter((l) => l.coords.length > 1).map((l) => <TrackLine key={l.id} line={l} />);

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  const c = useColors();
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}`}>
      <Text style={[s.value, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit && <Text style={[s.unit, { color: c.dim }]}> {unit}</Text>}
      </Text>
      <Text style={[s.label, { color: c.dim }]}>{label}</Text>
    </View>
  );
}

export function StatGrid({ stats }: { stats: Stats }) {
  return (
    <View style={{ gap: 14 }}>
      <View style={s.row}>
        <Stat label="Massima" value={kmh1(stats.max)} unit="km/h" />
        <Stat label="Media" value={kmh1(stats.avg)} unit="km/h" />
      </View>
      <View style={s.row}>
        <Stat label="Distanza" value={km(stats.distance)} unit="km" />
        <Stat label="Dislivello" value={Math.round(stats.drop).toString()} unit="m" />
        <Stat label="Discese" value={stats.runs.toString()} />
      </View>
    </View>
  );
}

export function BigSpeed({ stats }: { stats: Stats }) {
  const c = useColors();
  return (
    <View style={s.big} accessible accessibilityLabel={`Velocità attuale: ${kmh(stats.current)} chilometri orari`}>
      <Text style={[s.speed, { color: c.text }]}>{kmh(stats.current)}</Text>
      <Text style={[s.speedUnit, { color: c.dim }]}>km/h</Text>
    </View>
  );
}

export function Button({ title, onPress, color, disabled }: { title: string; onPress: () => void; color: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, { backgroundColor: color, opacity: pressed || disabled ? 0.7 : 1 }]}>
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
}

export function Pill({ title, onPress }: { title: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={({ pressed }) => [s.pill, { backgroundColor: c.bg, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[s.pillText, { color: c.text }]}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1 },
  value: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 14, fontWeight: '500' },
  label: { fontSize: 14, marginTop: 1 },
  big: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  speed: { fontSize: 84, lineHeight: 90, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -2 },
  speedUnit: { fontSize: 22, fontWeight: '600' },
  // Alto, per premerlo con i guanti.
  button: { minHeight: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  pillText: { fontSize: 16, fontWeight: '600' },
});
