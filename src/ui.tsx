import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { type SFSymbol, SymbolView } from 'expo-symbols';
import { memo, type ReactNode } from 'react';
import { Linking, Pressable, type StyleProp, StyleSheet, Text, useColorScheme, View, type ViewStyle } from 'react-native';
import { Polyline, UrlTile } from 'react-native-maps';

import { km, kmh1 } from './format.ts';
import { SPEED_BANDS, speedColor } from './speed.ts';
import type { Line, Stats } from './track.ts';

const light = { bg: '#FFFFFF', soft: '#EFF3F8', text: '#07121E', dim: '#54636F', track: '#E1E8EF', line: '#DCE4EC', accent: '#0062D6', hot: '#D1006C', stop: '#C62828' };
const dark: typeof light = { bg: '#070F19', soft: '#131F2C', text: '#F3F7FB', dim: '#9DB0C1', track: '#1B2936', line: '#1F2D3B', accent: '#5AA2FF', hot: '#FF5CA3', stop: '#D64545' };
export const useColors = () => (useColorScheme() === 'dark' ? dark : light);

/** I caratteri arrotondati di iOS. */
export const rounded = { fontFamily: 'ui-rounded' } as const;
/** Il colore della velocità per scritte e icone: sul nero i due viola vanno schiariti. */
export function useInk() {
  const night = useColorScheme() === 'dark';
  return (ms: number) => {
    const color = speedColor(ms);
    return night ? (({ '#C400C8': '#F07AF2', '#6A00E0': '#B38CFF' } as Record<string, string>)[color] ?? color) : color;
  };
}
/** Il viola e il rosa della velocità. */
export const HEAT = ['#F0247A', '#B400C4', '#6A00E0'] as const;

export const tap = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
export const tick = () => void Haptics.selectionAsync().catch(() => {});
export const cheer = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

const TrackLine = memo(({ line }: { line: Line }) =>
  line.kind === 'ski' ? (
    <Polyline coordinates={line.coords} strokeColors={line.coords.map((p) => speedColor(p.speed))} strokeWidth={6} lineCap="round" lineJoin="round" />
  ) : (
    <Polyline coordinates={line.coords} strokeColor="#6B7A88" strokeWidth={3} lineCap="round" lineJoin="round" />
  ),
);
export const TrackLines = ({ lines }: { lines: Line[] }) => lines.filter((l) => l.coords.length > 1).map((l) => <TrackLine key={l.id} line={l} />);

/** Piste e impianti da OpenStreetMap, disegnati da OpenSnowMap sopra le Mappe di Apple. */
export const Pistes = () => <UrlTile urlTemplate="https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png" minimumZ={9} maximumZ={19} maximumNativeZ={17} opacity={0.75} />;

export const PisteCredit = ({ bottom = 22 }: { bottom?: number }) => (
  <Pressable accessibilityRole="link" style={[s.credit, { bottom }]} hitSlop={8} onPress={() => void Linking.openURL('https://www.opensnowmap.org')}>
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

export const Icon = ({ name, size = 20, color }: { name: SFSymbol; size?: number; color: string }) => (
  <SymbolView name={name} size={size} tintColor={color} weight="semibold" style={{ width: size, height: size }} />
);

/** Vetro da iOS 26 in poi, colore pieno prima. */
export function Surface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  if (isLiquidGlassAvailable())
    return (
      <GlassView isInteractive style={style}>
        {children}
      </GlassView>
    );
  return <View style={[s.shadow, { backgroundColor: c.bg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line }, style]}>{children}</View>;
}

export function Stat({ label, value, unit, color }: { label: string; value: string; unit?: string; color?: string }) {
  const c = useColors();
  return (
    <View style={[s.stat, { backgroundColor: c.soft }]} accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}`}>
      <Text style={[s.label, { color: c.dim }]} numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </Text>
      <Text style={[s.value, { color: color ?? c.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit && <Text style={[s.unit, { color: c.dim }]}> {unit}</Text>}
      </Text>
    </View>
  );
}

export function StatGrid({ stats }: { stats: Stats }) {
  return (
    <View style={{ gap: 8 }}>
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

/** Senza colore è il pulsante principale, con la sfumatura della velocità. */
export function Button({ title, icon, onPress, color, disabled }: { title: string; icon?: SFSymbol; onPress: () => void; color?: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.button, { backgroundColor: color, opacity: disabled ? 0.6 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      {!color && <LinearGradient colors={HEAT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />}
      {icon && <Icon name={icon} size={22} color="#FFFFFF" />}
      <Text style={s.buttonText}>{title}</Text>
    </Pressable>
  );
}

/** Un pulsante tondo sulla mappa. `label` lo legge VoiceOver. */
export function Round({ icon, label, onPress, on }: { icon: SFSymbol; label: string; onPress: () => void; on?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on == null ? undefined : { selected: on }}
      hitSlop={4}
      onPress={() => {
        tick();
        onPress();
      }}
    >
      <Surface style={s.round}>
        <Icon name={icon} size={21} color={on ? c.hot : c.text} />
      </Surface>
    </Pressable>
  );
}

export function Pill({ title, icon, onPress }: { title: string; icon?: SFSymbol; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      hitSlop={4}
      onPress={() => {
        tick();
        onPress();
      }}
    >
      <Surface style={s.pill}>
        {icon && <Icon name={icon} size={18} color={c.text} />}
        <Text style={[s.pillText, { color: c.text }]}>{title}</Text>
      </Surface>
    </Pressable>
  );
}

const s = StyleSheet.create({
  credit: { position: 'absolute', left: 12, backgroundColor: '#FFFFFFCC', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 2 },
  creditText: { fontSize: 11, color: '#33414E' },
  row: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 16, borderCurve: 'continuous', paddingHorizontal: 12, paddingVertical: 9, gap: 1 },
  value: { ...rounded, fontSize: 23, fontWeight: '800', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 13, fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '500' },
  // Alto, per premerlo con i guanti.
  button: { minHeight: 62, borderRadius: 22, borderCurve: 'continuous', overflow: 'hidden', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { ...rounded, color: '#FFFFFF', fontSize: 21, fontWeight: '800' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  pillText: { ...rounded, fontSize: 16, fontWeight: '700' },
});
