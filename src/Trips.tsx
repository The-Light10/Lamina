import { useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView from 'react-native-maps';

import { deleteTrip, listTrips, loadFixes, type Trip } from './db.ts';
import { duration, km, kmh } from './format.ts';
import { replay } from './track.ts';
import { StatGrid, TrackLines, useColors } from './ui';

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
        <Detail key={trip.id} trip={trip} onDelete={() => remove(trip.id)} />
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(t) => String(t.id)}
          contentContainerStyle={{ padding: 20, gap: 12 }}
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

function Detail({ trip, onDelete }: { trip: Trip; onDelete: () => void }) {
  const c = useColors();
  const map = useRef<MapView>(null);
  const lines = useMemo(() => {
    const t = replay(loadFixes(trip.id));
    return [...t.lines, ...t.tail()];
  }, [trip.id]);
  const fit = () =>
    map.current?.fitToCoordinates(
      lines.flatMap((l) => l.coords),
      { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false },
    );
  return (
    <View style={{ flex: 1 }}>
      <MapView ref={map} style={{ flex: 1 }} showsBuildings onMapReady={fit}>
        <TrackLines lines={lines} />
      </MapView>
      <View style={{ padding: 20, paddingBottom: 36, gap: 14 }}>
        <View>
          <Text style={{ color: c.text, fontSize: 22, fontWeight: '800' }}>{dayOf(trip)}</Text>
          <Text style={{ color: c.dim, fontSize: 16 }}>
            Dalle {hour.format(trip.start)} alle {hour.format(trip.stop)}, durata {duration(trip.stop - trip.start)}
          </Text>
        </View>
        <StatGrid stats={trip.stats} />
        <Link title="Elimina tragitto" color={c.stop} onPress={onDelete} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 10 },
  title: { fontSize: 24, fontWeight: '800' },
  link: { minHeight: 44, justifyContent: 'center' },
  card: { padding: 16, borderRadius: 14, gap: 4 },
});
