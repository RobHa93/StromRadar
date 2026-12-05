# API-Research – StromRadar

Stand: 05.12.2026. Alle Aussagen wurden mit echten Abfragen gegen die genannten Endpoints geprüft.

## 1. Kurzfazit

- Die ElCom veröffentlicht ihre Tarifdaten als RDF-Cubes auf **LINDAS**. Sie sind öffentlich, ohne API-Key und unter **«Open Use»** (opendata.swiss: freie Nutzung) abrufbar.
- Verfügbar sind die Tarifjahre **2011–2027**, 15 Verbrauchskategorien (H1–H8, C1–C7) und zwei Produkte (Standard, Günstigstes).
- Die Tarife sind **pro Netzbetreiber und Gemeinde** erfasst. Gemeinden werden über die **BFS-Gemeindenummer** identifiziert (`https://ld.admin.ch/municipality/{bfs}`).
- Der Gesamtpreis ist die Summe aus Energie, Netznutzung, Abgaben an das Gemeinwesen, Netzzuschlag und (ab 2026) Messtarif. Abweichung höchstens 0.001 Rp./kWh (Rundung).
- Schweizer und kantonale **Mediane** stellt die ElCom als eigene Cubes bereit. Sie werden übernommen und nicht selbst berechnet.
- Gemeinden mit mehreren Netzbetreibern: Die offizielle App gewichtet die Betreiber mit ihrem **Versorgungsanteil** (`coverageRatio`, Netzebene 7). Diese Methode wird übernommen.
- Die Preise sind **ohne MwSt.** angegeben.
- Gemeindegrenzen: Das npm-Paket **`swiss-maps`** (TopoJSON aus den generalisierten Gemeindegrenzen des BFS / swisstopo, BSD-3) nutzt auch die offizielle ElCom-App. Für das Tarifjahr *n* passen die Grenzen von *n − 1* vollständig.

## 2. Geprüfte Quellen

| Quelle | URL | Ergebnis |
|---|---|---|
| LINDAS (Entwicklung) | `https://ld.admin.ch/query` | SPARQL 1.1, POST, CSV/JSON. Funktioniert. |
| LINDAS (Produktion, gecacht) | `https://lindas-cached.cluster.ldbar.ch/query` | Antwortet mit **308** auf `https://cached.lindas.admin.ch/query`. Die ElCom-App nutzt direkt diese Ziel-URL. Wir tun das auch. |
| ElCom-App (Referenz, Open Source) | github.com/visualize-admin/electricity-prices-switzerland | Quelle für Aggregationsregeln, Farbskala und Geodaten-Strategie. |
| GeoAdmin SearchServer | `https://api3.geo.admin.ch/rest/services/ech/SearchServer` | Ortssuche. `origins=gg25` liefert die BFS-Nummer als `featureId`. |
| GeoAdmin Identify | `https://api3.geo.admin.ch/rest/services/api/MapServer/identify` | Koordinate → Gemeinde (für «Mein Standort»). |
| swiss-maps (npm) | npmjs.com/package/swiss-maps, v4.7.0 | TopoJSON 2010–2026, WGS84, Gemeinde-`id` = BFS-Nummer. |
| opendata.swiss | Datensatz «Strompreis per Stromnetzbetreiber» | Seite blockiert automatisierte Abrufe (403). Lizenz stattdessen aus den Cube-Metadaten (`dcterms:license`). |

## 3. ElCom-Datenmodell auf LINDAS

### 3.1 Cubes

| Cube | Inhalt |
|---|---|
| `https://energy.ld.admin.ch/elcom/electricityprice` | Tarif pro Gemeinde × Netzbetreiber × Kategorie × Produkt × Jahr |
| `https://energy.ld.admin.ch/elcom/electricityprice-canton` | Median pro Kanton × Kategorie × Produkt × Jahr |
| `https://energy.ld.admin.ch/elcom/electricityprice-swiss` | Schweizer Median pro Kategorie × Produkt × Jahr |

Zugriff: `<cube> cube:observationSet/cube:observation ?o`. Dimensionen haben den Präfix `https://energy.ld.admin.ch/elcom/electricityprice/dimension/`.

### 3.2 Dimensionen einer Beobachtung (Auszug)

Beispiel: Observation `…/observation/4172-5-H4-standard-2027` (Münchwilen AG, AEW Energie AG):

| Dimension | Beispiel | Bedeutung |
|---|---|---|
| `period` | `2027` (`xsd:gYear`) | Tarifjahr |
| `municipality` | `https://ld.admin.ch/municipality/4172` | Gemeinde (BFS-Nr.) |
| `operator` | `…/operator/5` | Netzbetreiber (`schema:name` = «AEW Energie AG») |
| `category` | `…/category/H4` | Verbrauchskategorie |
| `product` | `…/product/standard` | `standard` oder `cheapest` |
| `total` | 29.855 | Gesamtpreis Rp./kWh |
| `energy` | 10.37 | Energie Rp./kWh |
| `gridusage` | 14.95 | Netznutzung Rp./kWh |
| `charge` | 0.942 | Abgaben an das Gemeinwesen Rp./kWh |
| `aidfee` | 2.3 | Netzzuschlag gem. Art. 35 EnG Rp./kWh |
| `meteringrate` | 1.293 | Messtarif Rp./kWh (ab 2026) |
| `annualmeteringcost` | 58.2 | Messtarif CHF/Jahr (ab 2026) |
| `energyname`, `gridusagename` | «AEW Classic» | Produktname des Betreibers |
| `urltr` | `https://www.aew.ch/json-2027` | Link zum Tarifblatt des Betreibers |
| `fixcosts`, `energyworkingprice`, `gridworkingprice`, … | | Detailtarife. Siehe 3.5. |

### 3.3 Tarifkomponenten und Summenregel

Geprüft über alle H4-Standard-Beobachtungen 2011–2027:

```
total = energy + gridusage + charge + aidfee + meteringrate
```

- Die Abweichung liegt bei allen Beobachtungen bei höchstens ±0.001 Rp./kWh (Rundung der Quelle).
- `meteringrate` ist **bis 2025 leer** (Literal `""` mit Datentyp `cube:Undefined`). Ab 2026 ist es ein `xsd:decimal`. Die ElCom-App: «Separate Tarife für Messdienstleistungen (werden erst ab 2026 ausgewiesen)». Bis 2025 sind die Messkosten in der Netznutzung enthalten.
- Bei den **Medianen** gilt die Summenregel nicht. Jede Komponente ist ein eigener Median (Schweiz 2027 H4: Total 26.557, Summe der Komponenten-Mediane 27.392). Die App zeigt deshalb beim Median nur das Total als Vergleichswert und erklärt das.

Erklärungen (übernommen aus der ElCom-App):

| Komponente | Erklärung |
|---|---|
| Energie | Preis für die gelieferte elektrische Energie. |
| Netznutzung | Preis für den Stromtransport vom Kraftwerk bis ins Haus. |
| Abgaben an das Gemeinwesen | Kommunale und kantonale Abgaben und Gebühren, z. B. Konzessionsabgaben oder lokalpolitische Energieabgaben. |
| Netzzuschlag | Zuschlag zur Förderung erneuerbarer Energien und für Gewässersanierungen. Er wird vom Bundesrat schweizweit einheitlich festgelegt. |
| Messtarif | Separate Tarife für Messdienstleistungen, ab 2026 ausgewiesen. |

### 3.4 Verbrauchskategorien

Aus dem SKOS-Konzeptschema `…/category/conceptscheme` (`schema:name`, `schema:size` in kWh/Jahr, `schema:description`):

| Kat. | kWh/Jahr | Beschreibung |
|---|---|---|
| H1 | 1'600 | 2-Zimmerwohnung mit Elektroherd |
| H2 | 2'500 | 4-Zimmerwohnung mit Elektroherd |
| H3 | 4'500 | 4-Zimmerwohnung mit Elektroherd und Elektroboiler |
| H4 | 4'500 | 5-Zimmerwohnung mit Elektroherd und Tumbler (ohne Elektroboiler) |
| H5 | 7'500 | 5-Zimmer-Einfamilienhaus mit Elektroherd, Elektroboiler und Tumbler |
| H6 | 25'000 | 5-Zimmer-Einfamilienhaus mit Elektroherd, Elektroboiler, Tumbler und elektrischer Widerstandsheizung |
| H7 | 13'000 | 5-Zimmer-Einfamilienhaus mit Elektroherd, Elektroboiler, Tumbler, Wärmepumpe 5 kW |
| H8 | 7'500 | Grosse, hoch elektrifizierte Eigentumswohnung |
| C1 | 8'000 | Kleinstbetrieb, max. 8 kW |
| C2 | 30'000 | Kleinbetrieb, max. 15 kW |
| C3 | 150'000 | Mittlerer Betrieb, max. 50 kW |
| C4 | 500'000 | Grosser Betrieb, max. 150 kW, Niederspannung |
| C5 | 500'000 | Grosser Betrieb, max. 150 kW, Mittelspannung, eigene Trafostation |
| C6 | 1'500'000 | Grosser Betrieb, max. 400 kW, Mittelspannung, eigene Trafostation |
| C7 | 7'500'000 | Grosser Betrieb, max. 1'630 kW, Mittelspannung, eigene Trafostation |

**Datenfehler in der Quelle:** In den Beschreibungen steht ein Apostroph statt eines Kommas («Kleinstbetrieb' max.»). Der Server ersetzt `' ` (Apostroph und Leerzeichen) durch `, `. Der Tausender-Apostroph («8'000») folgt keinem Leerzeichen und bleibt erhalten.

H4 ist das Referenzprofil der ElCom (FAQ: «typischer Haushalt … 4'500 kWh (Verbrauchsprofil H4)») und wird Standard.

### 3.5 Fixkosten – warum der Rechner linear schätzt

Die Felder `fixcosts`, `gridworkingprice`, `energyfixcost` usw. lassen sich nicht zuverlässig auf `gridusage` und `energy` zurückrechnen. Bei H4 2027 geht `gridusage − gridworkingprice − fixcosts/4500` nur in 409 von 2242 Fällen auf. Ursachen sind Leistungspreise und Hoch-/Niedertarif-Mischungen. Der Kostenrechner rechnet deshalb linear mit dem Profilpreis. Er kennzeichnet das Ergebnis als **Schätzung** und weist darauf hin, dass Grundgebühren im Rp./kWh-Preis enthalten sind.

### 3.6 Jahre und Datenmenge

| Jahr | Beobachtungen (alle Kategorien/Produkte) | H4-Standard |
|---|---|---|
| 2011 | 42'927 | 2'862 |
| 2020 | 58'560 | 2'378 |
| 2026 | 41'303 | 2'267 |
| 2027 | 41'531 | 2'242 |

- Die verfügbaren Jahre werden zur Laufzeit aus dem Schweizer-Median-Cube gelesen (`SELECT DISTINCT ?period`). Es gibt keine fest codierten Jahreszahlen.
- **Publikation:** Die Netzbetreiber müssen ihre Tarife bis Ende August für das Folgejahr bekanntgeben. Die ElCom veröffentlicht sie Anfang September (ElCom-FAQ). Ab September ist also das Folgejahr verfügbar. Die App kennzeichnet es als «Vorschau», solange es in der Zukunft liegt.
- Der Cube führt `schema:dateModified` (heute `2026-12-05`). Die App zeigt das als Datenstand der Quelle an.

### 3.7 Mehrere Netzbetreiber pro Gemeinde

Die ElCom-App (Code `src/rdf/coverage-ratio.ts`, `src/domain/aggregate-observations.ts`) rechnet so:

1. Versorgungsanteile kommen aus `schema:Offer`-Ressourcen im Graph `<https://lindas.admin.ch/elcom/electricityprice>`: `schema:areaServed` (Gemeinde), `schema:offeredBy` (Betreiber), `:coverageRatio` (0–1), `:networkLevel` (NE2–NE7), `schema:temporalCoverage` (Jahr).
2. Massgebend ist **Netzebene 7** (Haushalte).
3. Offers gibt es erst **ab 2025**. Frühere Jahre verwenden die Anteile von 2025.
4. Gibt es für eine Gemeinde Offers auf NE7, aber keines für einen Betreiber, ist dessen Anteil 0. Hat die Gemeinde gar keine NE7-Offers, ist der Anteil 1.
5. Betreiber mit Anteil **< 0.25** werden ausgeblendet.
6. Gemeindewert = **nach Anteil gewichtetes Mittel** der verbleibenden Betreiber. Das gewichtete Mittel ist linear. Darum bleibt die Summenregel auch für die Komponenten des Gemeindewerts erhalten.

2027 haben 51 von 2245 NE7-Offers einen Anteil < 1.

Die App zeigt immer **alle Betreiber mit ihren eigenen Tarifen** und daneben den gewichteten Gemeindewert. Für die Karte und für Vergleiche wird der Gemeindewert verwendet.

### 3.8 Gemeinden, Kantone, PLZ, Fusionen

- Gemeinde-Ressourcen (`https://ld.admin.ch/municipality/{bfs}`) haben `schema:name`, `schema:identifier`, `schema:postalCode` (mehrfach) und `schema:containedInPlace` (Kanton).
- Kanton-Ressourcen haben `schema:alternateName` = Kürzel (`AG`).
- Eine einzige Abfrage liefert alle **3297** Gemeinden inklusive aufgelöster (in 0.3 s). Aufgelöste Gemeinden (z. B. 4179 Ueken) behalten Name und Kanton, haben aber keine PLZ mehr.
- **Fusionen:** Die Tarifdaten verwenden den Gemeindestand des jeweiligen Jahres. Historische Werte einer fusionierten Gemeinde stehen unter der alten BFS-Nummer. Die Detailseite einer aufgelösten Gemeinde zeigt ihre Historie und weist darauf hin, dass sie im gewählten Jahr nicht mehr existiert. Eine Nachfolger-Verknüpfung liefert LINDAS nicht direkt (siehe offene Punkte).

### 3.9 Abfragezeiten (Cached-Endpoint)

| Abfrage | Zeilen | Dauer |
|---|---|---|
| Gemeindeverzeichnis | 3'297 | ~0.3 s |
| Versorgungsanteile NE7, alle Jahre | ~6'800 | < 1 s |
| Tarife 1 Jahr × 1 Kategorie, Standard | ~2'300 | ~1–2 s |
| Schweizer Mediane, alle Jahre/Kategorien | ~255 | < 0.5 s |

## 4. Geodaten

### 4.1 Evaluierte Varianten

| Variante | Bewertung |
|---|---|
| **swiss-maps (npm, TopoJSON)** | Aus den generalisierten BFS/swisstopo-Grenzen, jährlich, WGS84, BFS-Nr. als `id`, ~750 KB pro Jahr (gzip ~250 KB). Gleiche Quelle wie die ElCom-App. **Gewählt.** |
| LINDAS GeoSPARQL (`geo.ld.admin.ch/boundaries/…/geometry-g1`) | Referenzen vorhanden, die WKT-Geometrien sind aber über den Cached-Endpoint nicht abfragbar. Zudem müssten sie selbst generalisiert und konvertiert werden. |
| swissBOUNDARIES3D (Download) | Nicht generalisiert, Hunderte MB, braucht eine eigene Aufbereitungspipeline. Zu aufwendig. |
| WMS-Layer `ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill` | Nur Raster, keine Einfärbung nach eigenen Werten möglich. |
| Vector Tiles von swisstopo | Keine Gemeindegrenzen-Tiles mit BFS-Attributen für eine eigene Einfärbung verfügbar. |

### 4.2 Abgleich Tarif-Gemeinden ↔ Grenzen

| Tarifjahr | Grenzen | Tarif ohne Geometrie | Geometrie ohne Tarif |
|---|---|---|---|
| 2027 | 2026 | 0 | 4 (u. a. 2391, 5391, 5394: Staatswälder/Kommunanzen) |
| 2026 | 2025 | 5 | 7 |
| 2026 | 2026 | 17 | 8 |
| 2020 | 2019 | 0 | 4 |

Regel (wie in der ElCom-App): **Grenzen = Tarifjahr − 1**, begrenzt auf die im Paket vorhandenen Jahre. Gebiete ohne Tarif werden neutral («keine Daten») dargestellt.

### 4.3 Kartenhintergrund

Wie bei ChargeRadar: `wmts.geo.admin.ch` mit `ch.swisstopo.pixelkarte-grau`. Der graue Hintergrund konkurriert nicht mit den Farben der Choroplethenkarte. Nutzung gemäss BGDI-Nutzungsbedingungen: kostenlos, ohne Registrierung. Fair Use gilt bis durchschnittlich 20'000 Nutzende pro Tag. Quellenangabe «© swisstopo». Über `TILE_URL` austauschbar.

## 5. Ortssuche

- `origins=gg25` (Gemeinden): Label `<b>Frick (AG)</b>`, `featureId` = BFS-Nummer (4163).
- `origins=zipcode`: Label `<b>5070 - Frick</b>`. `featureId` ist **keine** BFS-Nummer. Die PLZ wird deshalb über das LINDAS-Gemeindeverzeichnis (`schema:postalCode`) auf eine oder mehrere Gemeinden abgebildet.
- Gemischte Eingaben («5070 Frick») werden wie bei ChargeRadar in PLZ und Name zerlegt.
- Reverse Geocoding: `identify` auf `ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill` liefert mehrere historische Stände. Verwendet wird der Eintrag mit `is_current_jahr = true`, sonst der mit dem höchsten `jahr`. Das Ergebnis ist `gde_nr` (BFS).

## 6. Nutzungsbedingungen und Attribution

| Quelle | Bedingungen | Umsetzung |
|---|---|---|
| ElCom-Tarifdaten | `dcterms:license` = `https://ld.admin.ch/vocabulary/TermsOfUse/Open-Use` (opendata.swiss «Freie Nutzung»). | Quellenangabe trotzdem auf jeder Seite: «Daten: Eidgenössische Elektrizitätskommission ElCom», mit Link auf strompreis.elcom.admin.ch. |
| GeoAdmin-Dienste, Kartenkacheln | BGDI-Nutzungsbedingungen: kostenlos, Fair Use, Quellenangabe «© swisstopo». | Attribution in der Karte und im Footer. Ortssuche wird gecacht und debounced. |
| swiss-maps | BSD-3-Clause (Interactive Things), Daten BFS/swisstopo. | Erwähnung in README und Quellenhinweis. |

Die App stellt klar: Haushalte in der Grundversorgung können ihren Stromlieferanten **nicht frei wählen**. Der Vergleich dient der Information.

## 7. Datenmodell der eigenen API (Kern)

```ts
type ComponentKey = 'energy' | 'gridusage' | 'charge' | 'aidfee' | 'meteringrate';
type Components = Record<ComponentKey, number | null>; // Rp./kWh, null = nicht ausgewiesen

interface PriceBreakdown { total: number; components: Components }

interface OperatorTariff extends PriceBreakdown {
  operatorId: string; name: string; coverage: number; // 0–1
  productName: string | null; tariffSheetUrl: string | null;
}

interface MunicipalityTariff {           // Gemeindewert (gewichtet)
  municipality: MunicipalityRef; year: number; category: string;
  price: PriceBreakdown | null; operators: OperatorTariff[];
}
```

Einheiten: Preise immer in **Rp./kWh** mit den Nachkommastellen der Quelle. Kosten in **CHF**, erst bei der Anzeige gerundet. Prozentwerte als Zahl (12.3 = 12.3 %).

## 8. Offene Punkte

- **Produkt «Günstigstes»:** Wird vorerst nicht angeboten. Standard ist das Produkt der Grundversorgung, das ohne Zutun gilt.
- **Nachfolgegemeinde bei Fusionen:** Für einen direkten Link zur neuen Gemeinde braucht es eine weitere Quelle (BFS-Gemeindeverzeichnis / AGVCH). Bisher nur ein Hinweistext.
- **Aktualisierung swiss-maps:** Neue Grenzjahre kommen per Paket-Update (Renovate/Dependabot). Fehlt ein Jahr, nimmt der Server das nächstältere.
- **MwSt.:** Die Preise sind exkl. MwSt. Ein Schalter «inkl. MwSt.» würde einen Steuersatz im Code voraussetzen. Bewusst weggelassen, nur gekennzeichnet.
