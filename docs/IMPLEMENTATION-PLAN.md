# Implementation Plan – StromRadar

Grundlage: [API-RESEARCH.md](API-RESEARCH.md). Architektur und Konventionen folgen ChargeRadar. Es gibt keine technische Abhängigkeit zwischen den beiden Projekten: Bewährte Bausteine (Cache, HTTP-Helfer, Fehlerformat, Suchfeld) wurden kopiert und angepasst.

## 1. Grundsätze

- Nur offizielle Daten. Keine erfundenen Preise, auch nicht als Lückenfüller in Charts.
- Stateless: Alle Daten liegen im Speicher-Cache, nichts wird persistiert.
- Der Server hält eine kleine, feste Menge an SPARQL-Templates. Das Frontend schickt nie SPARQL, nur validierte Parameter (Jahr, Kategorie, BFS-Nummer).
- Gemeindewerte, Mediane und Farbskala folgen der offiziellen ElCom-Methodik.
- Einheiten: Rp./kWh als Zahl der Quelle, CHF erst bei der Anzeige gerundet.
- Keine unnötigen Abstraktionen: Services und Domain-Funktionen, keine Controller-/Repository-Schichten ohne Zweck.

## 2. Architektur

```text
client/  React 19 + Vite + Tailwind 4 + React Router + React Leaflet + Recharts
  pages/        HomePage, MapPage, MunicipalityPage, ComparePage
  features/     search, map, tariffs (Charts, Zusammensetzung), calculator, comparison
  components/   kleine UI-Bausteine (Selects, KPI, Skeleton, Quellenhinweis)
server/  Express 5, läuft direkt als TypeScript (Node Type Stripping)
  queries/      SPARQL-Templates (einzige Stelle mit SPARQL)
  services/     sparqlClient, elcomService, geoService, geocodingService
  domain/       reine Funktionen: Aggregation, Mediane, Farbskala, Vergleich
  cache/        CachedResource (Stale-while-error), KeyedResource (pro Schlüssel)
  routes/       REST-Endpoints mit zod-Validierung
shared/  API-Vertrag (nur Typen) + reine Rechenfunktionen, die beide Seiten brauchen
```

Datenfluss pro Anfrage `GET /api/tariffs?year=2027&category=H4`:

1. `elcomService.snapshot(2027, 'H4')`: gecachter `KeyedResource`, eine SPARQL-Abfrage (~2'300 Zeilen).
2. Gemeindeverzeichnis und Versorgungsanteile kommen aus eigenen Caches.
3. `domain/aggregate.ts` gruppiert pro Gemeinde, filtert Anteile < 0.25 und bildet das gewichtete Mittel.
4. Antwort: kompakte Liste `{ id, name, canton, total }` plus Mediane, Skala und Metadaten.

## 3. Abhängigkeiten

| Paket | Wo | Zweck |
|---|---|---|
| express, compression, helmet, express-rate-limit, zod | server | wie ChargeRadar |
| swiss-maps | server | Gemeindegrenzen (TopoJSON), siehe Research 4 |
| react, react-dom, react-router | client | |
| leaflet, react-leaflet | client | Karte |
| topojson-client | client | TopoJSON → GeoJSON (3 KB) |
| recharts | client | Line-, Bar-Charts |
| lucide-react | client | Icons |
| @fontsource-variable/instrument-sans | client | Schrift, selbst gehostet |

Keine SPARQL-Bibliothek: Die Abfragen sind SELECTs, `fetch` mit `application/sparql-results+json` genügt.

## 4. Konfiguration (Environment Variables)

| Variable | Default | Zweck |
|---|---|---|
| `PORT` | 3000 | |
| `TRUST_PROXY` | 0 | Proxy-Hops für Rate Limiting |
| `STATIC_DIR` | client/dist | gebautes Frontend |
| `SPARQL_ENDPOINT` | https://cached.lindas.admin.ch/query | LINDAS |
| `GEOCODING_URL` | …/SearchServer | Ortssuche |
| `IDENTIFY_URL` | …/MapServer/identify | Standort → Gemeinde |
| `TARIFF_TTL_SECONDS` | 86400 | Tarife des aktuellen und künftigen Jahres |
| `HISTORY_TTL_SECONDS` | 604800 | Tarife vergangener Jahre, Historie |
| `METADATA_TTL_SECONDS` | 86400 | Jahre, Kategorien, Gemeindeverzeichnis, Anteile, Mediane |
| `GEO_TTL_SECONDS` | 604800 | Browser-Cache der Grenzen |
| `GEOCODING_TTL_SECONDS` | 86400 | Ortssuche |
| `UPSTREAM_TIMEOUT_MS` | 20000 | |
| `RATE_LIMIT_PER_MINUTE` | 120 | |
| `TILE_URL`, `TILE_ATTRIBUTION`, `TILE_MAX_ZOOM` | swisstopo grau | Kartenhintergrund |

## 5. REST-API

| Endpoint | Inhalt |
|---|---|
| `GET /api/health` | Status, Alter der Caches |
| `GET /api/config` | Kachel-Konfiguration |
| `GET /api/metadata` | Jahre (mit Markierung «künftig»), Kategorien, Komponenten, Kantone, Datenstand |
| `GET /api/locations?q=` | Ortssuche → Gemeinden mit BFS-Nr. |
| `GET /api/locations/reverse?lat=&lng=` | Koordinate → Gemeinde |
| `GET /api/municipalities?year=&canton=` | Gemeinden mit Tarif im Jahr |
| `GET /api/municipalities/:id?year=&category=` | Detail: Gemeindewert, Betreiber, Mediane, Vorjahr |
| `GET /api/municipalities/:id/history?category=` | Alle Jahre: Gemeindewert + Mediane |
| `GET /api/tariffs?year=&category=` | Kartendaten aller Gemeinden + Farbskala |
| `GET /api/tariffs/compare?municipalities=&year=&category=` | 2–4 Gemeinden inkl. Historie |
| `GET /api/geo/municipalities?year=` | TopoJSON (Gemeinden, Kantone, Seen) passend zum Tarifjahr |

Fehlerformat wie ChargeRadar: `{ "error": { "code", "message" } }`. Jede Datenantwort trägt `meta: { fetchedAt, stale, sourceModified }`.

## 6. Phasen

### Phase 1 – Research und API-Validierung ✅

- LINDAS-Endpoints, Cubes, Dimensionen, Summenregel, Jahre, Kategorien geprüft
- Aggregationsmethodik der ElCom-App analysiert (Versorgungsanteile, Farbskala)
- Geodaten evaluiert, Gemeinde-Abgleich je Jahr gemacht
- Nutzungsbedingungen geklärt
- Ergebnisse in `docs/API-RESEARCH.md`

### Phase 2 – Projektinitialisierung ✅

- Monorepo mit npm Workspaces (`shared`, `server`, `client`), gleiche Tooling-Basis wie ChargeRadar (TS strict, ESLint, Prettier, Vitest)

### Phase 3 – Backend ✅

- SPARQL-Client (POST, Timeout, JSON-Results-Parsing, Fehlerklassen)
- Query-Templates mit validierten Parametern
- Domain: Aggregation nach Versorgungsanteil, Vorjahresvergleich, Farbskala, Vergleich
- ElCom-Service mit Caches, In-flight-Deduplizierung und Stale-Fallback
- Geo- und Geocoding-Service
- Routen, Fehlerbehandlung, Rate Limiting, Logging
- Unit-Tests (Domain, Mapping, Cache) und Integrationstests (Endpoints gegen gefakte Upstreams)

### Phase 4 – Frontend ✅

- Designsystem (Tokens, Typografie, Komponenten)
- Startseite mit Suche, Jahr, Kategorie, Standort
- Choroplethenkarte mit Legende, Kantonsfilter, Hover, Detail-Panel / Bottom Sheet
- Gemeindeseite: KPIs, Zusammensetzung, Betreiber, Historie, Rechner
- Vergleich (URL-teilbar), Rechner
- Responsive, Loading-, Empty- und Error-States

### Phase 5 – Qualitätssicherung und Deployment

- [x] Stichproben gegen die ElCom-Daten (siehe 8)
- [x] Einheiten- und Rundungstests
- [x] Visuelle Prüfung aller Seiten (Desktop 1280–1440 px, Mobile 390 px) per Playwright-Screenshots gegen den Produktions-Build
- [x] Chart-Paletten mit dem Dataviz-Validator geprüft (Helligkeit, Chroma, CVD-Abstand)
- [x] Dockerfile (Multi-Stage, ein Container) geschrieben
- [ ] Docker-Image bauen und starten (auf der Entwicklungsmaschine war kein Docker installiert)
- [x] README
- [ ] Manuelle Prüfung auf echten Mobilgeräten und mit Screenreader

## 7. Technische Entscheidungen

| Entscheidung | Begründung |
|---|---|
| `cached.lindas.admin.ch` direkt statt `lindas-cached.cluster.ldbar.ch` | Die alte URL antwortet mit 308 auf die neue. Die ElCom-App nutzt die neue. |
| Ein Snapshot pro (Jahr, Kategorie) | Eine Abfrage reicht für Karte, Liste, Detail und Vergleich. Interaktionen lösen keine neuen SPARQL-Abfragen aus. |
| Historie pro Gemeinde als eigene kleine Abfrage | Lädt nur bei Bedarf, ~17 Jahre × wenige Betreiber. |
| Gewichtetes Mittel nach Versorgungsanteil | Offizielle Methodik der ElCom-App. Keine eigenen Durchschnitte. |
| Mediane aus den ElCom-Cubes | Werden nicht selbst berechnet. |
| Farbskala: Median × 0.85 / 0.95 / 1.05 / 1.15, 5 Klassen | Wie die ElCom-Karte. Die Grenzen sind nachvollziehbar und jahresübergreifend vergleichbar. Die Legende zeigt Rp./kWh und die Abweichung in %. |
| TopoJSON vom Server, Umwandlung im Client | ~3× kleiner als GeoJSON. Leaflet zeichnet mit dem Canvas-Renderer flüssig. |
| Grenzen = Tarifjahr − 1 | Abgleich in Research 4.2, wie ElCom. |
| Kostenrechner linear, als Schätzung gekennzeichnet | Die Fixkosten sind nicht sauber zerlegbar (Research 3.5). |
| Preise exkl. MwSt. kennzeichnen | So publiziert die ElCom. |
| Server ohne Build (Node Type Stripping) | Wie ChargeRadar. `--experimental-strip-types` im Startbefehl, damit es auch auf Node 22.12–22.17 läuft. |

## 8. Stichproben (manuell geprüft)

| Gemeinde | Jahr/Kat. | LINDAS-Rohwert | App |
|---|---|---|---|
| Münchwilen AG (4172), AEW | 2027 H4 | Total 29.855 = 10.37 + 14.95 + 0.942 + 2.3 + 1.293 | identisch (Integrationstest mit diesem Datensatz) |
| Frick (4163), AEW | 2027 H4 | 29.513, Vorjahr 27.892 | identisch (Live-Abfrage) |
| Herznach-Ueken (4186), 2 Betreiber ohne publizierte Anteile | 2027 H4 | AEW 29.563, Gemeinde Ueken 24.4 | Gemeindewert 26.98 = Mittel mit Gewicht 1 je Betreiber (ElCom-Regel) |
| Schweiz Median | 2027 H4 | 26.557 | identisch |
| Kanton AG Median | 2027 H4 | 26.883 | identisch |

## 9. Offene Punkte

- Docker-Image auf einem System mit Docker bauen und testen
- Dark Mode (bisher wie ChargeRadar nur hell; Tokens sind zentral in `client/src/index.css`)
- Historie über Fusionen hinweg: Eine neue Gemeinde (z. B. Herznach-Ueken, ab 2024) zeigt nur ihre eigenen Jahre

- Produkt «Günstigstes» als Option
- Link zur Nachfolgegemeinde bei Fusionen
- Französisch/Italienisch (Texte sind zentral gehalten, aber nur Deutsch umgesetzt)
- E2E-Tests (Playwright) für die Hauptflüsse
