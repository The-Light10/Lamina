import { shareAsync } from 'expo-sharing';
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView from 'react-native-maps';
import { captureRef } from 'react-native-view-shot';

import { deleteTrip, listTrips, loadFixes, type Trip } from './db.ts';
import { duration, km, kmh } from './format.ts';
import { isRecord, season, type Season } from './season.ts';
import { ShareCard } from './ShareCard';
import { replay, type Line } from './track.ts';
import { Button, PisteCredit, Pistes, SpeedLegend, Stat, StatGrid, TrackLines, useColors } from './ui';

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
          ListHeaderComponent={totals ? <SeasonCard data={totals} /> : undefined}
          ListEmptyComponent={<Text style={{ color: c.dim, fontSize: 17 }}>Ancora nessun tragitto. Il primo comparirà qui quando premi Termina.</Text>}
          renderItem={({ item: t }) => (
            <Pressable accessibilityRole="button" onPress={() => setOpen(t.id)} style={({ pressed }) => [s.card, { backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 }]}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{dayOf(t)}</Text>
              <Text style={{ color: c.dim, fontSize: 16 }}>
                {km(t.stats.distance)} km, {Math.round(t.stats.drop)} m di dislivello, massima {kmh(t.stats.max)} km/h
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function SeasonCard({ data }: { data: Season }) {
  const c = useColors();
  return (
    <View style={{ gap: 10, paddingBottom: 12 }}>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>Stagione {data.name}</Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat label="Giorni" value={String(data.days)} />
        <Stat label="Discese" value={String(data.runs)} />
        <Stat label="Record" value={kmh(data.max)} unit="km/h" />
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stat label="Distanza" value={km(data.distance)} unit="km" />
        <Stat label="Dislivello" value={Math.round(data.drop).toString()} unit="m" />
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
  const { lines, runs } = useMemo(() => {
    const t = replay(loadFixes(trip.id));
    return { lines: [...t.lines, ...t.tail()], runs: t.runs() };
  }, [trip.id]);
  const shown = run == null ? lines : lines.filter((l) => l.run === run);
  const fit = (which: Line[], animated: boolean) =>
    map.current?.fitToCoordinates(
      which.flatMap((l) => l.coords),
      { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated },
    );
  const pick = (i: number) => {
    const next = run === i ? null : i;
    setRun(next);
    fit(next == null ? lines : lines.filter((l) => l.run === next), true);
  };
  const share = async () => {
    setSharing(true);
    try {
      const file = await captureRef(card, { format: 'png', fileName: 'Tachiclaude' });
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
        </MapView>
        <PisteCredit />
      </View>
      <ScrollView style={{ flex: 1.3 }} contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 16 }}>
        <SpeedLegend />
        <View>
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>{dayOf(trip)}</Text>
          <Text style={{ color: c.dim, fontSize: 16 }}>
            Dalle {hour.format(trip.start)} alle {hour.format(trip.stop)}, durata {duration(trip.stop - trip.start)}
          </Text>
          {record && <Text style={{ color: c.accent, fontSize: 16, fontWeight: '700', marginTop: 4 }}>Nuovo record di velocità</Text>}
        </View>
        <StatGrid stats={trip.stats} />
        <Button title={sharing ? 'Un momento' : 'Condividi'} color={c.accent} disabled={sharing} onPress={share} />
        {runs.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>Discese</Text>
            <Text style={{ color: c.dim, fontSize: 15 }}>Toccane una per vederla da sola sulla mappa.</Text>
            {runs.map((r, i) => (
              <Pressable
                key={r.start}
                accessibilityRole="button"
                accessibilityState={{ selected: run === i }}
                onPress={() => pick(i)}
                style={[s.run, { backgroundColor: c.soft, borderColor: run === i ? c.accent : c.soft }]}
              >
                <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', width: 28 }}>{i + 1}</Text>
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
  title: { fontSize: 24, fontWeight: '800' },
  link: { minHeight: 44, justifyContent: 'center' },
  run: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 2 },
  card: { padding: 16, borderRadius: 14, gap: 4 },
});
