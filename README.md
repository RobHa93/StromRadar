# StromRadar

Webapplikation zum Einsehen und Vergleichen der Strompreise aller Schweizer Gemeinden. Grundlage sind die offiziellen Tarifdaten der Eidgenössischen Elektrizitätskommission ElCom, die automatisch über LINDAS abgerufen werden. Die App braucht keine Datenbank, kein Login und keine API-Keys, und es gibt keine manuell gepflegten Daten.

- Recherche zu Datenquellen, Datenmodell und Methodik: [docs/API-RESEARCH.md](docs/API-RESEARCH.md)
- Plan, technische Entscheidungen und offene Punkte: [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md)

## Funktionen

- **Suche** nach PLZ, Ort oder Gemeinde, Autocomplete, «Meine Gemeinde finden» per Standort
- **Karte:** Choroplethenkarte aller Gemeinden mit der Farbskala der ElCom (Schweizer Median ±5 % / ±15 %), Kantonsfilter, Hover-Infos, Detailpanel, Bottom Sheet auf Mobile
- **Gemeindeseite** (`/gemeinde/:bfs`): Gesamtpreis, Zusammensetzung, Vergleich mit Kantons- und Schweizer Median, alle Netzbetreiber mit Tarifblatt, Preisentwicklung seit 2011, Kostenrechner
- **Vergleich** (`/vergleich?gemeinden=4163,4258`): 2 bis 4 Gemeinden mit Komponenten, Kosten, Differenzen und Historie, per Link teilbar
- Tarifjahr und Verbrauchsprofil (H1–H8, C1–C7) stehen in der URL. Bereits veröffentlichte Tarife des Folgejahres sind als «Vorschau» wählbar.

Alle Preise sind wie bei der ElCom **exkl. MwSt.** angegeben. Kosten sind Schätzungen.

## Aufbau

```text
client/   React + Vite + Tailwind + React Leaflet + Recharts
server/   Express: SPARQL-Templates, Aggregation, Cache, REST-API, liefert in Produktion den Client aus
shared/   API-Vertrag (Typen) und Rechenfunktionen, die Client und Server teilen
docs/     Recherche und Implementierungsplan
```

Datenquellen, alle öffentlich:

| Quelle | Wofür |
|---|---|
| ElCom-Cubes auf LINDAS (`cached.lindas.admin.ch`) | Tarife pro Gemeinde und Netzbetreiber, Mediane, Versorgungsanteile, Gemeinden, Kategorien |
| GeoAdmin SearchServer und Identify | Ortssuche, Standort → Gemeinde |
| npm-Paket `swiss-maps` (BFS/swisstopo) | Gemeindegrenzen als TopoJSON |
| swisstopo WMTS | Kartenhintergrund |

Der Server hält alle Daten im Speicher. Pro Tarifjahr und Kategorie gibt es eine SPARQL-Abfrage, die für Karte, Gemeindeseiten und Vergleiche wiederverwendet wird. Identische Abfragen laufen nie parallel. Fällt LINDAS aus, liefert der Server die letzten Daten weiter, und das Frontend kennzeichnet sie als veraltet.

## Voraussetzungen

- Node.js **22.12 oder neuer**. Der Server läuft direkt als TypeScript über das Type Stripping von Node, ohne Build-Schritt.
- npm 10 oder neuer

## Entwicklung

```bash
npm install
npm run dev
```

`npm run dev` startet den Express-Server auf Port 3100 und Vite auf <http://localhost:5180> (eigene Ports, damit StromRadar parallel zu ChargeRadar laufen kann). Vite leitet `/api` an den Server weiter. Beim Start lädt der Server Metadaten, Gemeindeverzeichnis, Versorgungsanteile und die Tarife des aktuellen Jahres (wenige Sekunden).

Konfiguration ist optional: `.env.example` nach `.env` kopieren und Werte anpassen. Alle Variablen haben Defaults, auch die Cache-Dauern.

| Befehl | Zweck |
|---|---|
| `npm test` | Unit- und Integrationstests (Vitest) für shared, server, client |
| `npm run typecheck` | TypeScript-Prüfung aller Workspaces |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run build` | Produktions-Build des Clients nach `client/dist` |
| `npm start` | Server im Produktionsmodus, liefert `client/dist` mit aus |

Die Integrationstests starten die echte Express-App gegen einen nachgebauten LINDAS-Endpoint ([server/src/testing/fakeLindas.ts](server/src/testing/fakeLindas.ts)). Sie brauchen kein Netzwerk.

## API

| Endpoint | Beschreibung |
|---|---|
| `GET /api/metadata` | Tarifjahre (mit Status), Kategorien, Komponenten, Kantone, Datenstand |
| `GET /api/locations?q=5070 Frick` | Ortssuche → Gemeinden mit BFS-Nummer |
| `GET /api/locations/reverse?lat=&lng=` | Koordinate → Gemeinde |
| `GET /api/municipalities?year=2027&canton=AG` | Gemeinden mit Tarif im Jahr |
| `GET /api/municipalities/4163?year=2027&category=H4` | Gemeindewert, Komponenten, Netzbetreiber, Mediane, Vorjahr |
| `GET /api/municipalities/4163/history?category=H4` | Alle Jahre mit Medianen |
| `GET /api/tariffs?year=2027&category=H4` | Kartendaten aller Gemeinden mit Farbskala |
| `GET /api/tariffs/compare?municipalities=4163,4258&year=2027&category=H4` | Vergleich von 2–4 Gemeinden |
| `GET /api/geo/municipalities?year=2027` | Gemeindegrenzen (TopoJSON) passend zum Tarifjahr |
| `GET /api/health` | Health Check mit Cache-Stand |
| `GET /api/config` | Kartenkonfiguration für den Client |

Fehler haben immer die Form `{ "error": { "code": "…", "message": "…" } }`. Das Frontend kann keine eigenen SPARQL-Abfragen schicken. Der Server füllt nur validierte Parameter (Jahr, Kategorie, BFS-Nummer) in feste Templates ([server/src/queries/elcom.ts](server/src/queries/elcom.ts)).

## Deployment mit Docker

Ein einzelner Container enthält den Server und den gebauten Client. Eine Datenbank ist nicht nötig.

```bash
docker build -t stromradar .
docker run -d --name stromradar -p 3000:3000 --restart unless-stopped stromradar
```

Der Container läuft als Benutzer `node`, prüft sich über `/api/health` selbst (`HEALTHCHECK`) und beendet sich bei `SIGTERM` sauber.

### Hinter einem Reverse Proxy

TLS terminiert der Reverse Proxy. Damit das Rate Limit die echte Client-IP sieht, `TRUST_PROXY` auf die Anzahl Proxy-Hops setzen, meist `1`:

```bash
docker run -d -p 127.0.0.1:3000:3000 -e TRUST_PROXY=1 stromradar
```

Beispiel für Caddy:

```text
strom.example.ch {
  reverse_proxy 127.0.0.1:3000
}
```

### Kartenhintergrund

Standard sind die grauen Landeskarten-Kacheln von swisstopo. Sie sind kostenlos und brauchen keine Registrierung. Fair Use gilt bis durchschnittlich 20'000 Nutzende pro Tag (BGDI-Nutzungsbedingungen). Für mehr Verkehr lässt sich über `TILE_URL` und `TILE_ATTRIBUTION` ein anderer Anbieter einsetzen. Die Content Security Policy übernimmt dessen Domain automatisch.

## Daten und Lizenzen

- Tarifdaten: ElCom, «Open Use» (opendata.swiss). Quellenangabe auf jeder Seite.
- Geodienste und Kartenkacheln: swisstopo / BGDI, kostenlos mit Quellenangabe.
- Gemeindegrenzen: `swiss-maps` (BSD-3-Clause, Interactive Things), aufbereitet aus den generalisierten Gemeindegrenzen von BFS/swisstopo.

StromRadar ist ein Informationstool. Haushalte in der Grundversorgung können ihren Stromlieferanten nicht frei wählen.
