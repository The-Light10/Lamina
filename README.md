# Tachiclaude

Uno "Strava" per chi scia, su iPhone: velocità attuale, massima e media, distanza, dislivello, numero di discese e il percorso sulle Mappe di Apple. Tutto resta sul telefono.

## Provarla subito (da Windows)

1. Installa **Expo Go** dall'App Store.
2. In questa cartella: `npm start`
3. Inquadra il codice QR con la fotocamera. PC e iPhone devono essere sullo stesso Wi-Fi. Se non si collega: `npx expo start --tunnel`.

In Expo Go il GPS funziona **solo a schermo acceso** e il PC deve essere raggiungibile. Va bene per provarla, non per andare in pista.

## Installarla davvero (GPS anche con il telefono in tasca)

Serve compilarla su un Mac. Senza averne uno:

1. Carica la cartella in un repository GitHub.
2. *Actions > iOS > Run workflow*, poi scarica `Tachiclaude.ipa`.
3. Installalo con [Sideloadly](https://sideloadly.io) e il tuo Apple ID. Con un Apple ID gratuito va reinstallata ogni 7 giorni; con l'Apple Developer Program (a pagamento) dura un anno.
4. Al primo avvio scegli **Consenti mentre usi l'app**, poi **Sempre**, e lascia attiva **Posizione esatta**.

## Come conta

- **Massima e media** valgono solo in discesa e in movimento: impianti e soste sono esclusi. In piano conta come discesa.
- Discesa e risalita si distinguono dopo 15 metri di dislivello, poi il conto viene corretto all'indietro. In auto in salita vedrai quindi "In risalita".
- Scendere in funivia conta come discesa: dal GPS non si distingue.
- La massima richiede due misure vicine concordi, così un errore del GPS non diventa un record.

## File

- `src/track.ts`: dai punti GPS alle statistiche (`npm test`)
- `src/recorder.ts`: registrazione, GPS in background, ripresa dopo una chiusura
- `src/db.ts`: tragitti salvati (SQLite)
- `src/MainScreen.tsx`, `src/Trips.tsx`, `src/ui.tsx`: schermate
