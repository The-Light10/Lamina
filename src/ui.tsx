import { memo } from 'react';
import { Linking, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { Polyline, UrlTile } from 'react-native-maps';

import { km, kmh, kmh1 } from './format.ts';
import { SPEED_BANDS, speedColor } from './speed.ts';
import type { Line, Stats } from './track.ts';

const light = { bg: '#FFFFFF', soft: '#EEF2F6', text: '#0B1B2B', dim: '#566573', accent: '#0062D6', stop: '#C62828' };
const dark: typeof light = { bg: '#111A24', soft: '#1F2C3A', text: '#F3F7FB', dim: '#A3B3C2', accent: '#2F80ED', stop: '#D64545' };
export const useColors = () => (useColorScheme() === 'dark' ? dark : light);

const TrackLine = memo(({ line }: { line: Line }) =>
  line.kind === 'ski' ? (
    <Polyline coordinates={line.coords} strokeColors={line.coords.map((p) => speedColor(p.speed))} strokeWidth={5} lineCap="round" lineJoin="round" />
  ) : (
    <Polyline coordinates={line.coords} strokeColor="#6B7A88" strokeWidth={3} lineCap="round" lineJoin="round" />
  ),
);
export const TrackLines = ({ lines }: { lines: Line[] }) => lines.filter((l) => l.coords.length > 1).map((l) => <TrackLine key={l.id} line={l} />);

/** Piste e impianti da OpenStreetMap, disegnati da OpenSnowMap sopra le Mappe di Apple. */
export const Pistes = () => <UrlTile urlTemplate="https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png" minimumZ={9} maximumZ={19} maximumNativeZ={17} opacity={0.75} />;

export const PisteCredit = () => (
  <Pressable accessibilityRole="link" style={s.credit} hitSlop={8} onPress={() => void Linking.openURL('https://www.opensnowmap.org')}>
    <Text style={s.creditText}>Piste © OpenSnowMap, OpenStreetMap</Text>
  </Pressable>
);

export function SpeedLegend() {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel="Colori della velocità, dal giallo, lento, al viola, veloce">
      {SPEED_BANDS.map((b, i) => (
        <View key={b.from} style={{ flex: 1, gap: 3 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: b.color }} />
          <Text style={{ color: c.dim, fontSize: 13, fontVariant: ['tabular-nums'] }}>{i === SPEED_BANDS.length - 1 ? `${b.from}+ km/h` : b.from}</Text>
        </View>
      ))}
    </View>
  );
}

export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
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

/** null: non si sa. */
export function BigSpeed({ speed }: { speed: number | null }) {
  const c = useColors();
  return (
    <View style={s.big} accessible accessibilityLabel={speed == null ? 'Velocità attuale sconosciuta' : `Velocità attuale: ${kmh(speed)} chilometri orari`}>
      <Text style={[s.speed, { color: c.text }]}>{speed == null ? '--' : kmh(speed)}</Text>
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
  credit: { position: 'absolute', bottom: 22, left: 12, backgroundColor: '#FFFFFFCC', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  creditText: { fontSize: 11, color: '#33414E' },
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
