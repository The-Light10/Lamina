import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import MapView from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listTrips } from './db.ts';
import { duration, km, kmh } from './format.ts';
import { Gauge } from './Gauge';
import { PermissionError, type Recording, start, stop, useRecorder } from './recorder.ts';
import { season } from './season.ts';
import type { Stats } from './track.ts';
import { Trips } from './Trips';
import { Button, cheer, Icon, Pill, PisteCredit, Pistes, Round, rounded, Stat, StatGrid, TrackLines, useColors, useInk } from './ui';

const LOST = 6000; // ms senza una velocità misurata: quella mostrata non vale più
const ZOOM = 2500; // altezza della camera, m
const OVERLAP = 28; // il pannello arrotondato copre il fondo della mappa

/** Si aggiorna ogni secondo da sola, senza ridisegnare la mappa. */
function Live({ rec, stats, size, record }: { rec: Recording; stats: Stats; size: number; record: boolean }) {
  const c = useColors();
  const ink = useInk();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const { last, heard } = rec.track;
  const still = stats.current === 0;
  // Arrivano posizioni, ma nessuna con una velocità di cui fidarsi.
  const weak = heard - (last?.t ?? rec.start) > LOST;
  // Da fermi iOS smette di mandare posizioni: lì il silenzio è normale.
  const lost = !last || weak || (!still && now - last.t > LOST);
  const lift = stats.kind === 'lift';
  const color = lost ? c.dim : lift ? c.accent : ink(stats.current);
  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View style={s.top}>
        <View style={[s.chip, { backgroundColor: c.soft }]}>
          {lost || still ? <View style={[s.dot, { backgroundColor: color }]} /> : <Icon name={lift ? 'cablecar.fill' : 'figure.skiing.downhill'} size={18} color={color} />}
          <Text style={[s.chipText, { color: c.text }]}>{weak ? 'Segnale GPS debole' : !last ? 'Cerco il GPS' : lost ? 'Segnale GPS perso' : still ? 'Fermo' : lift ? 'In risalita' : 'In discesa'}</Text>
        </View>
        <Text style={[s.clock, { color: c.text }]}>{duration(now - rec.start)}</Text>
      </View>
      <Gauge speed={lost ? null : stats.current} max={stats.max} size={size} />
      {weak && (
        <Text style={[s.note, { alignSelf: 'stretch', backgroundColor: c.soft, color: c.text }]}>
          Qui il GPS non riesce a misurare la velocità: succede al chiuso. All'aperto bastano pochi secondi.
        </Text>
      )}
      {record && (
        <View style={s.record}>
          <Icon name="trophy.fill" size={16} color={c.hot} />
          <Text style={[s.recordText, { color: c.hot }]}>Nuovo record: {kmh(stats.max)} km/h</Text>
        </View>
      )}
    </View>
  );
}

/** Solo il tachimetro, grande: si legge al volo in seggiovia o su un supporto. */
function Cockpit({ rec, stats, record, onClose }: { rec: Recording; stats: Stats; record: boolean; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16), paddingHorizontal: 20 }}>
      <View style={{ alignItems: 'flex-end' }}>
        <Round icon="arrow.down.right.and.arrow.up.left" label="Torna alla mappa" onPress={onClose} />
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Live rec={rec} stats={stats} record={record} size={Math.min(width - 24, height * 0.52)} />
      </View>
      <StatGrid stats={stats} />
    </View>
  );
}

function Welcome({ busy, onStart }: { busy: boolean; onStart: () => void }) {
  const c = useColors();
  const totals = season(listTrips(), Date.now());
  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={[s.hello, { color: c.text }]}>Pronto a scendere?</Text>
        <Text style={{ color: c.dim, fontSize: 16, lineHeight: 22 }}>Premi Inizia e metti il telefono in tasca. Le risalite in impianto non contano nella velocità.</Text>
      </View>
      {totals && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat label="Record" value={kmh(totals.max)} unit="km/h" color={c.hot} />
          <Stat label="Stagione" value={km(totals.distance)} unit="km" />
          <Stat label="Discese" value={String(totals.runs)} />
        </View>
      )}
      <Button title={busy ? 'Un momento' : 'Inizia'} icon="figure.skiing.downhill" disabled={busy} onPress={onStart} />
    </>
  );
}

export function MainScreen() {
  const { rec, error } = useRecorder();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const map = useRef<MapView>(null);
  const zoomed = useRef(false); // la prima volta ci si avvicina, poi lo zoom lo sceglie chi usa la mappa
  const [satellite, setSatellite] = useState(false);
  const [pistes, setPistes] = useState(true);
  const [follow, setFollow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cockpit, setCockpit] = useState(false);
  const [trips, setTrips] = useState<{ open: number | null } | null>(null);
  const stats = rec?.track.stats();
  const last = rec?.track.last;

  // Il record da battere è quello di prima di partire.
  const id = rec?.id;
  const best = useMemo(() => (id == null ? 0 : listTrips().reduce((m, t) => Math.max(m, t.stats.max), 0)), [id]);
  const record = best > 0 && !!stats && Math.round(stats.max * 3.6) > Math.round(best * 3.6);
  useEffect(() => {
    if (record) cheer();
  }, [record]);

  useEffect(() => {
    if (!follow || !last) return;
    const center = { latitude: last.lat, longitude: last.lon };
    map.current?.animateCamera(zoomed.current ? { center } : { center, altitude: ZOOM }, { duration: 600 });
    zoomed.current = true;
  }, [follow, last]);

  const recentre = () => {
    setFollow(true);
    if (last) map.current?.animateCamera({ center: { latitude: last.lat, longitude: last.lon }, altitude: ZOOM });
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
          if (id != null) {
            cheer();
            setTrips({ open: id });
          } else Alert.alert('Niente da salvare', 'Il GPS non ha registrato nessuno spostamento.');
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style="auto" />
      <View style={{ flex: 1, minHeight: 220, marginBottom: -OVERLAP }}>
        <MapView
          ref={map}
          style={StyleSheet.absoluteFill}
          mapType={satellite ? 'hybrid' : 'standard'}
          showsUserLocation
          onUserLocationChange={({ nativeEvent: { coordinate: p } }) => {
            if (zoomed.current || !p) return;
            zoomed.current = true;
            map.current?.animateCamera({ center: { latitude: p.latitude, longitude: p.longitude }, altitude: ZOOM });
          }}
          showsBuildings
          showsCompass={false}
          onPanDrag={() => follow && setFollow(false)}
        >
          {pistes && <Pistes />}
          {rec && <TrackLines lines={rec.track.lines} />}
          {rec && <TrackLines lines={rec.track.tail()} />}
        </MapView>
        <View style={[s.controls, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Pill title="I miei tragitti" icon="list.bullet" onPress={() => setTrips({ open: null })} />
          <View style={{ gap: 10 }}>
            <Round icon="globe.europe.africa.fill" label="Vista satellite" on={satellite} onPress={() => setSatellite(!satellite)} />
            <Round icon="mountain.2.fill" label="Piste e impianti" on={pistes} onPress={() => setPistes(!pistes)} />
            {!follow && <Round icon="location.fill" label="Torna a me" onPress={recentre} />}
          </View>
        </View>
        {pistes && <PisteCredit bottom={OVERLAP + 22} />}
      </View>

      <View style={[s.panel, { backgroundColor: c.bg, maxHeight: height - 220 + OVERLAP }]}>
        <ScrollView bounces={false} contentContainerStyle={[s.inside, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          {rec && stats ? (
            <>
              <Live rec={rec} stats={stats} record={record} size={250} />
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
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Button title="Termina" icon="stop.fill" color={c.stop} onPress={end} />
                </View>
                <Round icon="arrow.up.left.and.arrow.down.right" label="Tachimetro a schermo intero" onPress={() => setCockpit(true)} />
              </View>
            </>
          ) : (
            <Welcome busy={busy} onStart={begin} />
          )}
        </ScrollView>
      </View>

      <Modal visible={cockpit && !!rec} animationType="fade" onRequestClose={() => setCockpit(false)}>
        {rec && stats && <Cockpit rec={rec} stats={stats} record={record} onClose={() => setCockpit(false)} />}
      </Modal>
      <Modal visible={trips != null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setTrips(null)}>
        {trips && <Trips initial={trips.open} onClose={() => setTrips(null)} />}
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  controls: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  panel: { borderTopLeftRadius: OVERLAP, borderTopRightRadius: OVERLAP, borderCurve: 'continuous', overflow: 'hidden' },
  inside: { paddingHorizontal: 20, paddingTop: 20, gap: 14 },
  top: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', gap: 8, alignItems: 'center' },
  chipText: { ...rounded, fontSize: 16, fontWeight: '700' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  clock: { ...rounded, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  record: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  recordText: { ...rounded, fontSize: 16, fontWeight: '800' },
  note: { fontSize: 15, padding: 12, borderRadius: 14, overflow: 'hidden' },
  hello: { ...rounded, fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
});
