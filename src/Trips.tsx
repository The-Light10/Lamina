import { shareAsync } from 'expo-sharing';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentRef, memo, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import Svg, { Path } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { deleteTrip, listTrips, loadFixes, type Trip } from './db.ts';
import { duration, km, kmh } from './format.ts';
import { colorOf, Profile } from './ProfileChart';
import { profile } from './profile.ts';
import { isRecord, season, type Season } from './season.ts';
import { paths, ShareCard } from './ShareCard';
import { speedColor } from './speed.ts';
import { replay, type Line } from './track.ts';
import { Button, HEAT, Icon, PisteCredit, Pistes, rounded, SpeedLegend, StatGrid, tick, TrackLines, useColors } from './ui';

const day = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const hour = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });
const dayOf = (t: Trip) => day.format(t.start).replace(/^./, (x) => x.toUpperCase());

function Link({ title, onPress, color }: { title: string; onPress: () => void; color: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10} style={s.link}>
      <Text style={{ color, fontSize: 17, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function Trips({ initial, onClose }: { initial: number | null; onClose: () => void }) {
  const c = useColors();
  const [trips, setTrips] = useState(listTrips);
  const [open, setOpen] = useState(initial);
  const trip = trips.find((t) => t.id === open);
  const totals = useMemo(() => season(trips, Date.now()), [trips]);

  const remove = (id: number) =>
    Alert.alert('Eliminare questo tragitto?', 'Non si può recuperare.', [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: () => {
          deleteTrip(id);
          setTrips(listTrips());
          setOpen(null);
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={s.bar}>
        {trip ? <Link title="Tutti i tragitti" color={c.accent} onPress={() => setOpen(null)} /> : <Text style={[s.title, { color: c.text }]}>I miei tragitti</Text>}
        <Link title="Chiudi" color={c.accent} onPress={onClose} />
      </View>
      {trip ? (
        <Detail key={trip.id} trip={trip} record={isRecord(trips, trip.id)} onDelete={() => remove(trip.id)} />
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(t) => String(t.id)}
          contentContainerStyle={{ padding: 20, gap: 12 }}
          ListHeaderComponent={totals ? <SeasonCard data={totals} trips={trips} /> : undefined}
          ListEmptyComponent={<Text style={{ color: c.dim, fontSize: 17 }}>Ancora nessun tragitto. Il primo comparirà qui quando premi Termina.</Text>}
          renderItem={({ item: t }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                tick();
                setOpen(t.id);
              }}
              style={({ pressed }) => [s.card, { backgroundColor: c.soft, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
            >
              <Thumb id={t.id} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[s.day, { color: c.text }]}>{dayOf(t)}</Text>
                <Text style={{ color: c.dim, fontSize: 15, lineHeight: 20 }}>
                  {km(t.stats.distance)} km, {Math.round(t.stats.drop)} m di dislivello
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }} accessible accessibilityLabel={`Massima ${kmh(t.stats.max)} chilometri orari`}>
                <Text style={[s.top, { color: c.text }]}>{kmh(t.stats.max)}</Text>
                <View style={[s.under, { backgroundColor: speedColor(t.stats.max) }]} />
                <Text style={{ color: c.dim, fontSize: 12, fontWeight: '600' }}>km/h</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const THUMB = 64;
const drawn = new Map<number, ReturnType<typeof paths>>();

/** La forma del tragitto. Rileggere migliaia di punti costa: si fa una volta, dopo aver mostrato la lista. */
const Thumb = memo(({ id }: { id: number }) => {
  const c = useColors();
  const [track, setTrack] = useState(drawn.get(id));
  useEffect(() => {
    if (drawn.has(id)) return setTrack(drawn.get(id));
    const t = setTimeout(() => {
      const r = replay(loadFixes(id));
      drawn.set(id, paths([...r.lines, ...r.tail()], THUMB, THUMB, 8));
      setTrack(drawn.get(id));
    }, 30);
    return () => clearTimeout(t);
  }, [id]);
  return (
    <View style={[s.thumb, { backgroundColor: c.bg }]} accessibilityElementsHidden>
      <Svg width={THUMB} height={THUMB}>
        {track?.map((p, i) => <Path key={i} d={p.d} stroke={p.color} strokeWidth={p.lift ? 1 : 2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
      </Svg>
    </View>
  );
});

const BARS = 14;

function SeasonCard({ data, trips }: { data: Season; trips: Trip[] }) {
  const last = trips.slice(0, BARS).reverse();
  const most = last.reduce((m, t) => Math.max(m, t.stats.drop), 1);
  const cell = (label: string, value: string, unit = '') => (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${label}: ${value} ${unit}`}>
      <Text style={s.white} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit !== '' && <Text style={s.small}> {unit}</Text>}
      </Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
  return (
    <View style={s.season}>
      <LinearGradient colors={HEAT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Text style={[s.small, { fontSize: 16 }]}>Stagione {data.name}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View accessible accessibilityLabel={`Record: ${kmh(data.max)} chilometri orari`}>
          <Text style={s.huge}>{kmh(data.max)}</Text>
          <Text style={s.small}>km/h, il tuo record</Text>
        </View>
        {last.length > 1 && (
          <View style={s.bars} accessible accessibilityLabel={`Dislivello degli ultimi ${last.length} tragitti`}>
            {last.map((t, i) => (
              <View key={t.id} style={{ width: 7, borderRadius: 4, height: Math.max(7, (t.stats.drop / most) * 64), backgroundColor: i === last.length - 1 ? '#FFFFFF' : '#FFFFFF80' }} />
            ))}
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {cell('Giorni', String(data.days))}
        {cell('Discese', String(data.runs))}
        {cell('Distanza', km(data.distance), 'km')}
        {cell('Dislivello', Math.round(data.drop).toString(), 'm')}
      </View>
    </View>
  );
}

function Detail({ trip, record, onDelete }: { trip: Trip; record: boolean; onDelete: () => void }) {
  const c = useColors();
  const map = useRef<MapView>(null);
  const card = useRef<ComponentRef<typeof View>>(null);
  const [run, setRun] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const { lines, runs, points } = useMemo(() => {
    const fixes = loadFixes(trip.id);
    const t = replay(fixes);
    return { lines: [...t.lines, ...t.tail()], runs: t.runs(), points: profile(fixes) };
  }, [trip.id]);
  const shown = run == null ? lines : lines.filter((l) => l.run === run);
  const fit = (which: Line[], animated: boolean) =>
    map.current?.fitToCoordinates(
      which.flatMap((l) => l.coords),
      { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated },
    );
  const pick = (i: number) => {
    tick();
    const next = run === i ? null : i;
    setRun(next);
    fit(next == null ? lines : lines.filter((l) => l.run === next), true);
  };
  const share = async () => {
    setSharing(true);
    try {
      const file = await captureRef(card, { format: 'png' });
      await shareAsync(file, { mimeType: 'image/png', UTI: 'public.png' });
    } catch (e) {
      Alert.alert('Immagine non creata', e instanceof Error ? e.message : String(e));
    }
    setSharing(false);
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Fuori dallo schermo: serve solo per fotografarla. */}
      <View style={{ position: 'absolute', left: -2000 }} accessibilityElementsHidden>
        <ShareCard ref={card} title={dayOf(trip)} lines={lines} stats={trip.stats} />
      </View>
      <View style={{ flex: 1 }}>
        <MapView ref={map} style={{ flex: 1 }} showsBuildings onMapReady={() => fit(lines, false)}>
          <Pistes />
          <TrackLines lines={shown} />
          {at != null && (
            <Marker coordinate={points[at]} anchor={{ x: 0.5, y: 0.5 }}>
              <View style={[s.pin, { backgroundColor: colorOf(points[at], runs) }]} />
            </Marker>
          )}
        </MapView>
        <PisteCredit />
      </View>
      <ScrollView style={{ flex: 1.3 }} contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 16 }}>
        <View>
          <Text style={{ ...rounded, color: c.text, fontSize: 26, fontWeight: '900' }}>{dayOf(trip)}</Text>
          <Text style={{ color: c.dim, fontSize: 16 }}>
            Dalle {hour.format(trip.start)} alle {hour.format(trip.stop)}, durata {duration(trip.stop - trip.start)}
          </Text>
          {record && (
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 6 }}>
              <Icon name="trophy.fill" size={18} color={c.hot} />
              <Text style={{ ...rounded, color: c.hot, fontSize: 17, fontWeight: '800' }}>Nuovo record di velocità</Text>
            </View>
          )}
        </View>
        {points.length > 1 && <Profile points={points} runs={runs} at={at} onScrub={setAt} />}
        <SpeedLegend />
        <StatGrid stats={trip.stats} />
        <Button title={sharing ? 'Un momento' : 'Condividi'} icon="square.and.arrow.up" disabled={sharing} onPress={share} />
        {runs.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={{ ...rounded, color: c.text, fontSize: 20, fontWeight: '800' }}>Discese</Text>
            <Text style={{ color: c.dim, fontSize: 15 }}>Toccane una per vederla da sola sulla mappa.</Text>
            {runs.map((r, i) => (
              <Pressable
                key={r.start}
                accessibilityRole="button"
                accessibilityState={{ selected: run === i }}
                onPress={() => pick(i)}
                style={[s.run, { backgroundColor: c.soft, borderColor: run === i ? c.hot : c.soft }]}
              >
                <View style={[s.badge, { backgroundColor: speedColor(r.max) }]}>
                  <Text style={s.badgeText}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>
                    {kmh(r.max)} km/h di massima, {kmh(r.avg)} di media
                  </Text>
                  <Text style={{ color: c.dim, fontSize: 15 }}>
                    Alle {hour.format(r.start)}, {km(r.distance)} km, {Math.round(r.drop)} m, durata {duration(r.end - r.start)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
        <Link title="Elimina tragitto" color={c.stop} onPress={onDelete} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
  title: { ...rounded, fontSize: 28, fontWeight: '900' },
  link: { minHeight: 44, justifyContent: 'center' },
  run: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderCurve: 'continuous', borderWidth: 2 },
  badge: { minWidth: 34, height: 34, borderRadius: 17, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#07121E22' },
  badgeText: { ...rounded, color: '#FFFFFF', fontSize: 16, fontWeight: '900', textShadowColor: '#00000066', textShadowRadius: 3 },
  card: { padding: 12, borderRadius: 22, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', gap: 12 },
  day: { ...rounded, fontSize: 17, fontWeight: '800' },
  top: { ...rounded, fontSize: 28, lineHeight: 32, fontWeight: '900', fontVariant: ['tabular-nums'] },
  under: { alignSelf: 'stretch', height: 4, borderRadius: 2, marginBottom: 2 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' },
  season: { borderRadius: 28, borderCurve: 'continuous', overflow: 'hidden', padding: 20, gap: 14, marginBottom: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 64, marginBottom: 6 },
  huge: { ...rounded, color: '#FFFFFF', fontSize: 72, lineHeight: 76, fontWeight: '900', letterSpacing: -3, fontVariant: ['tabular-nums'] },
  white: { ...rounded, color: '#FFFFFF', fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  small: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  pin: { width: 22, height: 22, borderRadius: 11, borderWidth: 4, borderColor: '#FFFFFF' },
});
