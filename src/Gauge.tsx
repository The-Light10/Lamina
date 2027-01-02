// Il tachimetro. Lancetta e arco si muovono fuori da React, così restano fluidi fra una posizione e l'altra.
import { memo, useEffect } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { scaleFor } from './profile.ts';
import { SPEED_BANDS } from './speed.ts';
import { rounded, useColors, useInk } from './ui';

const BOX = 300;
const C = BOX / 2;
const R = 126;
const FROM = 150; // gradi, da ore 3 in senso orario
const SWEEP = 240;
const HEIGHT = 226; // sotto i due estremi dell'arco non c'è niente

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

const point = (deg: number, r: number) => [C + r * Math.cos((deg * Math.PI) / 180), C + r * Math.sin((deg * Math.PI) / 180)];
function arc(a: number, b: number, r = R) {
  const [x0, y0] = point(a, r);
  const [x1, y1] = point(b, r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** Un colore dell'arco: si accende man mano che la lancetta lo attraversa. */
function Band({ from, to, color, width, value }: { from: number; to: number; color: string; width: number; value: SharedValue<number> }) {
  const length = (((to - from) * SWEEP * Math.PI) / 180) * R;
  const props = useAnimatedProps(() => {
    const part = Math.min(1, Math.max(0, (value.value - from) / (to - from)));
    return { strokeDashoffset: length * (1 - part), strokeOpacity: part > 0 ? 1 : 0 };
  });
  return <AnimatedPath d={arc(FROM + from * SWEEP, FROM + to * SWEEP)} stroke={color} strokeWidth={width} strokeDasharray={[length, length + 1]} fill="none" animatedProps={props} />;
}

const Dial = memo(({ top, text, dim }: { top: number; text: string; dim: string }) => {
  const step = top > 140 ? 20 : 10;
  return Array.from({ length: top / step + 1 }, (_, i) => {
    const deg = FROM + ((i * step) / top) * SWEEP;
    const big = i % 2 === 0;
    const [x0, y0] = point(deg, R - 16);
    const [x1, y1] = point(deg, R - (big ? 26 : 21));
    const [tx, ty] = point(deg, R - 39);
    return (
      <G key={i}>
        <Line x1={x0} y1={y0} x2={x1} y2={y1} stroke={big ? text : dim} strokeWidth={big ? 2.5 : 1.5} strokeLinecap="round" />
        {big && (
          <SvgText x={tx} y={ty + 4} fill={dim} fontSize={12} fontWeight="600" textAnchor="middle">
            {i * step}
          </SvgText>
        )}
      </G>
    );
  });
});

/** speed null: non si sa. Velocità in m/s. */
export function Gauge({ speed, max, size }: { speed: number | null; max: number; size: number }) {
  const c = useColors();
  const ink = useInk();
  const still = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const kmh = (speed ?? 0) * 3.6;
  const top = scaleFor(Math.max(kmh, max * 3.6));
  const value = useSharedValue(0);
  const target = Math.min(1, kmh / top);
  useEffect(() => {
    // Il GPS dà una posizione al secondo: la lancetta ci mette quasi altrettanto e non si ferma mai.
    value.value = still ? target : withTiming(target, { duration: 850, easing: Easing.out(Easing.quad) });
  }, [target, still, value]);
  const needle = useAnimatedProps(() => ({ rotation: FROM + value.value * SWEEP }));
  const bands = SPEED_BANDS.map((b, i) => ({ from: b.from / top, to: Math.min(1, (SPEED_BANDS[i + 1]?.from ?? top) / top), color: b.color }));
  const [mx, my] = point(FROM + Math.min(1, (max * 3.6) / top) * SWEEP, R + 15);
  const k = size / BOX;

  return (
    <View
      style={{ width: size, height: HEIGHT * k }}
      accessible
      accessibilityLabel={speed == null ? 'Velocità attuale sconosciuta' : `Velocità attuale: ${Math.round(kmh)} chilometri orari`}
    >
      <Svg width={size} height={HEIGHT * k} viewBox={`0 0 ${BOX} ${HEIGHT}`}>
        <Path d={arc(FROM, FROM + SWEEP)} stroke={c.track} strokeWidth={14} strokeLinecap="round" fill="none" />
        {/* L'alone: gli stessi colori, larghi e trasparenti. */}
        <G opacity={0.22}>
          {bands.map((b) => (
            <Band key={b.from} {...b} width={28} value={value} />
          ))}
        </G>
        {bands.map((b) => (
          <Band key={b.from} {...b} width={14} value={value} />
        ))}
        <Dial top={top} text={c.text} dim={c.dim} />
        {max > 0 && <Circle cx={mx} cy={my} r={4} fill={ink(max)} />}
        <AnimatedG originX={C} originY={C} animatedProps={needle}>
          <Line x1={C + R - 13} y1={C} x2={C + R + 9} y2={C} stroke={c.text} strokeWidth={5} strokeLinecap="round" />
        </AnimatedG>
      </Svg>
      <View style={[StyleSheet.absoluteFill, s.center, { paddingTop: 84 * k }]}>
        {/* Il numero riempie già il quadrante: con i caratteri ingranditi uscirebbe. */}
        <Text allowFontScaling={false} style={[s.number, { color: c.text, fontSize: 84 * k, lineHeight: 90 * k }]}>
          {speed == null ? '--' : Math.round(kmh)}
        </Text>
        <Text allowFontScaling={false} style={[s.unit, { color: c.dim, fontSize: Math.max(15, 18 * k * Math.min(fontScale, 1.2)) }]}>
          km/h
        </Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center' },
  number: { ...rounded, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -3 },
  unit: { ...rounded, fontWeight: '800', marginTop: -6 },
});
