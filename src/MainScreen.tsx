import { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Modal, StyleSheet, Text, View } from 'react-native';
import MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { duration } from './format.ts';
import { PermissionError, start, stop, useRecorder } from './recorder.ts';
import { Trips } from './Trips';
import { BigSpeed, Button, Pill, PisteCredit, Pistes, StatGrid, TrackLines, useColors } from './ui';

function Clock({ start: from }: { start: number }) {
  const c = useColors();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <Text style={[s.clock, { color: c.text }]}>{duration(now - from)}</Text>;
}

export function MainScreen() {
  const { rec, error } = useRecorder();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const [satellite, setSatellite] = useState(false);
  const [pistes, setPistes] = useState(true);
  const [follow, setFollow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [trips, setTrips] = useState<{ open: number | null } | null>(null);
  const stats = rec?.track.stats();
  const last = rec?.track.last;

  useEffect(() => {
    if (follow && last) map.current?.animateCamera({ center: { latitude: last.lat, longitude: last.lon } }, { duration: 600 });
  }, [follow, last]);

  const recentre = () => {
    setFollow(true);
    if (last) map.current?.animateCamera({ center: { latitude: last.lat, longitude: last.lon }, altitude: 2000 });
  };

  const begin = async () => {
    setBusy(true);
    try {
      await start();
      setFollow(true);
    } catch (e) {
      const settings = e instanceof PermissionError ? [{ text: 'Apri Impostazioni', onPress: () => void Linking.openSettings() }] : [];
      Alert.alert('Non posso partire', e instanceof Error ? e.message : String(e), [{ text: 'Chiudi', style: 'cancel' }, ...settings]);
    }
    setBusy(false);
  };

  const end = () =>
    Alert.alert('Terminare il tragitto?', undefined, [
      { text: 'Continua a sciare', style: 'cancel' },
      {
        text: 'Termina e salva',
        style: 'destructive',
        onPress: async () => {
          const id = await stop();
          if (id != null) setTrips({ open: id });
          else Alert.alert('Niente da salvare', 'Il GPS non ha registrato nessuno spostamento.');
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1 }}>
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          mapType={satellite ? 'hybrid' : 'standard'}
          showsUserLocation
          followsUserLocation={follow && !rec}
          showsBuildings
          showsCompass={false}
          onPanDrag={() => follow && setFollow(false)}
        >
          {pistes && <Pistes />}
          {rec && <TrackLines lines={rec.track.lines} />}
          {rec && <TrackLines lines={rec.track.tail()} />}
        </MapView>
        <View style={[s.pills, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Pill title="I miei tragitti" onPress={() => setTrips({ open: null })} />
          <View style={{ gap: 8, alignItems: 'flex-end' }}>
            <Pill title={satellite ? 'Mappa' : 'Satellite'} onPress={() => setSatellite(!satellite)} />
            <Pill title={pistes ? 'Nascondi piste' : 'Mostra piste'} onPress={() => setPistes(!pistes)} />
          </View>
        </View>
        {pistes && <PisteCredit />}
        {!follow && (
          <View style={s.recentre} pointerEvents="box-none">
            <Pill title="Torna a me" onPress={recentre} />
          </View>
        )}
      </View>

      <View style={[s.panel, { backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 16) }]}>
        {rec && stats ? (
          <>
            <View style={s.top}>
              <BigSpeed stats={stats} />
              <View style={{ alignItems: 'flex-end' }}>
                <Clock start={rec.start} />
                <Text style={{ color: c.dim, fontSize: 15 }}>{!last ? 'Cerco il GPS' : stats.current < 1 ? 'Fermo' : stats.kind === 'lift' ? 'In risalita' : 'In discesa'}</Text>
              </View>
            </View>
            <StatGrid stats={stats} />
            {error ? (
              <Text style={[s.note, { backgroundColor: c.soft, color: c.text }]}>Problema con il GPS: {error}</Text>
            ) : (
              !rec.background && (
                <Text style={[s.note, { backgroundColor: c.soft, color: c.text }]}>
                  Tieni lo schermo acceso: ora il GPS si ferma se blocchi il telefono. Serve l'app installata e la posizione su "Sempre".
                </Text>
              )
            )}
            <Button title="Termina" color={c.stop} onPress={end} />
          </>
        ) : (
          <>
            <Text style={[s.hello, { color: c.text }]}>Pronto a scendere?</Text>
            <Text style={{ color: c.dim, fontSize: 16 }}>Premi Inizia e metti il telefono in tasca. Le risalite in impianto non contano nella velocità.</Text>
            <Button title={busy ? 'Un momento' : 'Inizia'} color={c.accent} disabled={busy} onPress={begin} />
          </>
        )}
      </View>

      <Modal visible={trips != null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setTrips(null)}>
        {trips && <Trips initial={trips.open} onClose={() => setTrips(null)} />}
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  pills: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  recentre: { position: 'absolute', bottom: 16, right: 16 },
  panel: { padding: 20, gap: 14 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clock: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { fontSize: 15, padding: 12, borderRadius: 12, overflow: 'hidden' },
  hello: { fontSize: 26, fontWeight: '800' },
});
