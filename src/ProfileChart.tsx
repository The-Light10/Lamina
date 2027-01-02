// Il profilo del tragitto: l'altezza è la quota, il colore è la velocità. Si scorre con il dito.
import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { kmh } from './format.ts';
import type { Point } from './profile.ts';
import { speedColor } from './speed.ts';
import type { Run } from './track.ts';
import { rounded, tick, useColors } from './ui';

const H = 150;
const TOP = 14;
const BASE = 34; // spazio sotto il punto più basso
const hour = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });

/** Le risalite sono grigie, come sulla mappa. */
export const colorOf = (p: Point, runs: Run[]) => (runs.some((r) => p.t >= r.start && p.t <= r.end) ? speedColor(p.speed) : '#6B7A88');

export function Profile({ points, runs, at, onScrub }: { points: Point[]; runs: Run[]; at: number | null; onScrub: (i: number | null) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const { line, area, xy, stops } = useMemo(() => {
    const lo = points.reduce((m, p) => Math.min(m, p.alt), Infinity);
    const hi = points.reduce((m, p) => Math.max(m, p.alt), -Infinity);
    const t0 = points[0].t;
    const span = points.at(-1)!.t - t0 || 1;
    const part = (p: Point) => (p.t - t0) / span;
    const xy = points.map((p) => [part(p) * w, TOP + (1 - (p.alt - lo) / Math.max(hi - lo, 30)) * (H - TOP - BASE)] as const);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    return { xy, line, area: `${line}L${w} ${H}L0 ${H}Z`, stops: points.map((p) => ({ offset: part(p), color: colorOf(p, runs) })) };
  }, [points, runs, w]);

  // PanResponder nasce una volta sola: legge da qui i valori aggiornati.
  const live = useRef({ xy, onScrub, at });
  live.current = { xy, onScrub, at };
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: (_, g) => Math.abs(g.dy) > Math.abs(g.dx), // in verticale scorre la pagina
      onPanResponderGrant: (e) => move(e.nativeEvent.locationX),
      onPanResponderMove: (e) => move(e.nativeEvent.locationX),
    }),
  ).current;
  function move(x: number) {
    const { xy, onScrub, at } = live.current;
    let best = 0;
    for (let i = 1; i < xy.length; i++) if (Math.abs(xy[i][0] - x) < Math.abs(xy[best][0] - x)) best = i;
    if (best === at) return;
    tick();
    onScrub(best);
  }

  const p = at == null ? null : points[at];
  const step = (by: number) => onScrub(Math.min(points.length - 1, Math.max(0, (at ?? 0) + by)));
  return (
    <View style={[s.card, { backgroundColor: c.soft }]}>
      <View style={s.head}>
        {p ? (
          <>
            <Text style={[s.now, { color: c.text }]}>
              {kmh(p.speed)} <Text style={[s.unit, { color: c.dim }]}>km/h</Text>
            </Text>
            <Text style={{ color: c.dim, fontSize: 15, fontVariant: ['tabular-nums'] }}>
              {Math.round(p.alt)} m, alle {hour.format(p.t)}
            </Text>
          </>
        ) : (
          <>
            <Text style={[s.title, { color: c.text }]}>Profilo</Text>
            <Text style={{ color: c.dim, fontSize: 15 }}>Scorri per rivivere il tragitto</Text>
          </>
        )}
      </View>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: H }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Profilo del tragitto"
        accessibilityValue={{ text: p ? `${kmh(p.speed)} chilometri orari, ${Math.round(p.alt)} metri` : 'Nessun punto scelto' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 5 : -5)}
        {...pan.panHandlers}
      >
        {w > 0 && (
          <Svg width={w} height={H} pointerEvents="none">
            <Defs>
              <LinearGradient id="speed" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={w} y2={0}>
                {stops.map((x, i) => (
                  <Stop key={i} offset={x.offset} stopColor={x.color} />
                ))}
              </LinearGradient>
            </Defs>
            <Path d={area} fill="url(#speed)" fillOpacity={0.28} />
            <Path d={line} stroke="url(#speed)" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
            {p && (
              <>
                <Line x1={xy[at!][0]} x2={xy[at!][0]} y1={0} y2={H} stroke={c.text} strokeWidth={1.5} strokeOpacity={0.5} />
                <Circle cx={xy[at!][0]} cy={xy[at!][1]} r={8} fill={colorOf(p, runs)} stroke="#FFFFFF" strokeWidth={3} />
              </>
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, borderCurve: 'continuous', overflow: 'hidden', paddingTop: 14 },
  head: { minHeight: 34, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...rounded, fontSize: 18, fontWeight: '800' },
  now: { ...rounded, fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 14, fontWeight: '600' },
});
