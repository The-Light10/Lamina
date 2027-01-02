# Lamina

La lamina è il bordo d'acciaio dello sci, quello che incide la neve in curva.

Uno "Strava" per chi scia, su iPhone: velocità attuale, massima e media, distanza, dislivello, numero di discese e il percorso sulle Mappe di Apple, colorato in base alla velocità, con piste e impianti. In più: dati di ogni discesa, totali della stagione, record e un'immagine da condividere.

I tragitti restano sul telefono. Le piste si scaricano da OpenSnowMap (dati OpenStreetMap), che quindi vede quale zona della mappa guardi; si possono nascondere.

## Provarla subito (da Windows)

1. Installa **Expo Go** dall'App Store.
2. In questa cartella: `npm start`
3. Inquadra il codice QR con la fotocamera. PC e iPhone devono essere sullo stesso Wi-Fi. Se non si collega: `npx expo start --tunnel`.

In Expo Go il GPS funziona **solo a schermo acceso** e il PC deve essere raggiungibile. Va bene per provarla, non per andare in pista.

## Installarla davvero (GPS anche con il telefono in tasca)

Serve compilarla su un Mac. Senza averne uno:

1. Nel repository GitHub: *Actions > iOS > Run workflow*.
2. A build finita (circa 5 minuti) scarica `Lamina` in fondo alla pagina e apri lo zip: dentro c'è `Lamina.ipa`.
3. Installalo con [Sideloadly](https://sideloadly.io) e il tuo Apple ID. Con un Apple ID gratuito va reinstallata ogni 7 giorni; con l'Apple Developer Program (a pagamento) dura un anno.
4. Al primo avvio scegli **Consenti mentre usi l'app**, poi **Sempre**, e lascia attiva **Posizione esatta**.

## Come conta

- **Massima e media** valgono solo in discesa e in movimento: impianti e soste sono esclusi. In piano conta come discesa.
- Discesa e risalita si distinguono dopo 15 metri di dislivello, poi il conto viene corretto all'indietro. In auto in salita vedrai quindi "In risalita".
- Scendere in funivia conta come discesa: dal GPS non si distingue.
- La velocità è quella misurata dal GPS, mai ricavata dalla distanza fra due posizioni: al chiuso sarebbe inventata, e l'app dice "Segnale GPS debole". Le misure più incerte pesano di meno.
- La massima vale se la misura dopo la conferma, così un errore del GPS non diventa un record.

## File

- `src/track.ts`: dai punti GPS alle statistiche (`npm test`)
- `src/recorder.ts`: registrazione, GPS in background, ripresa dopo una chiusura
- `src/db.ts`: tragitti salvati (SQLite)
- `src/season.ts`, `src/speed.ts`: totali della stagione e colori
- `src/ShareCard.tsx`: immagine da condividere
- `test/simulatore`: giro completo nel simulatore iPhone (*Actions > Simulatore*)
- `src/MainScreen.tsx`, `src/Trips.tsx`, `src/ui.tsx`: schermate
- `src/Gauge.tsx`, `src/ProfileChart.tsx`: tachimetro e profilo da scorrere con il dito
- `src/live.ts`, `modules/live-activity`, `targets/live`: Dynamic Island e schermata di blocco (non ci sono in Expo Go)

Prima di pubblicarla sull'App Store: chiedi a OpenSnowMap se il traffico di un'app va bene, e pubblicala come "Lamina Ski", perché altre app si chiamano già "Lamina".
