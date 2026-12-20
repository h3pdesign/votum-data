# votum-data

Automatischer Feed mit Umfragen aus dem Ausland für die iOS-App **Votum – Politik & Umfragen**.

- Feed: https://h3pdesign.github.io/votum-data/international.json (DAWUM-Format + `Votum`-Block)
- Änderungsmarke: https://h3pdesign.github.io/votum-data/last_update.txt
- Aktualisierung: GitHub Action zweimal täglich (`.github/workflows/feed.yml`)
- Website mit Web-Version der App: https://h3pdesign.github.io/votum-data/ (`docs/index.html`, `docs/app/`)

## Web-Version (docs/app)

Statische Seite ohne Build-Schritt: `app.js` rechnet Wahltrend, Sitzverteilung, Koalitionen, Momentum und Hauseffekte mit denselben Regeln wie die App (`Sources/Core`). Deutsche Umfragen kommen aus `docs/germany.json`, einer Kopie der letzten drei Jahre von DAWUM, die `germany.py` bei jedem Lauf der Action schreibt; danach versucht die Seite, frischere Daten direkt von api.dawum.de zu laden. Ausland, Ergebnisse und Wahltermine kommen aus `international.json`. Karten, Parteiprofile und die Europawahl 2024 liegen als Kopie der App-Ressourcen in `docs/app/data/`. Lokal testen: `python3 -m http.server -d docs` und http://localhost:8000/app/ öffnen.

## Quellen

Es werden ausschließlich die Veröffentlichungen der Institute selbst gelesen – keine Wikipedia-Daten.

| Land | Quelle | Weg |
|---|---|---|
| Vereinigtes Königreich | YouGov (wöchentlich) | RSS → Artikel |
| Schweden | Novus (monatlich) | „Senaste väljarbarometern“ → PDF |
| Niederlande | Ipsos I&O, Verian/EenVandaag | Quelltabelle der Peilingwijzer (Tom Louwerse) |
| Polen | CBOS (monatlich) | CBOS-Flash-PDFs „Preferencje partyjne“ (ohne Unentschlossene umgerechnet) |
| Spanien | CIS (monatlich) | Barómetro-PDF, „Estimación de voto CIS“ |
| Italien, Österreich | recherchierte Einzelumfragen | `data/curated.json` – keine frei nutzbare, maschinenlesbare Quelle gefunden (die Supermedia von YouTrend/Agi ist ein abgeleitetes Produkt und wird bewusst nicht verwendet) |
| Tschechien, Finnland, Rumänien, Griechenland, Slowakei, Irland, Ungarn, Portugal | recherchierte Einzelumfragen (STEM, Taloustutkimus/Yle, INSCOP, GPO, NMS, Ireland Thinks, Závecz, Pitagórica) | `data/curated.json`, je Umfrage mit Link auf die Veröffentlichung; das Alert-Issue meldet, wenn ein Land veraltet |

Probleme (fehlgeschlagene Quelle, Land länger ohne neue Umfrage) meldet die Action als Issue mit dem Label `feed-alert`; es schließt sich wieder, wenn alles aktuell ist.

Frankreich und Belgien fehlen bewusst: In Frankreich werden derzeit nur Präsidentschafts-, keine Parlamentsumfragen veröffentlicht; in Belgien gibt es nur Umfragen je Region. Dänemark folgt, sobald eine vollständige Veröffentlichung einer Umfrage vorliegt.

Weitere Länder: Funktion in `convert.py` ergänzen und in `SOURCES` eintragen, Parteien in `config.json`.

## USA (docs/usa.json)

`usa.py` schreibt bei jedem Lauf der Action `docs/usa.json` für den USA-Tab (Präsident, Senat, Repräsentantenhaus):

| Teil | Quelle |
|---|---|
| Umfragen: Zustimmung zum Präsidenten, Generic Ballot, nationale Vorwahlen 2028 | [VoteHub Polling API](https://votehub.com/polls/) (CC BY 4.0), je Umfrage mit Link auf die Veröffentlichung; ohne interne und von Parteien beauftragte Umfragen; bei mehreren Grundgesamtheiten gilt LV vor RV vor A |
| Sitze heute | amtliche Mitgliederlisten von [House Clerk](https://clerk.house.gov/Members) und [Senat](https://www.senate.gov/senators/); Delegierte ohne Stimmrecht zählen nicht |
| Kongresswahl (letzte) | Infobox des Wikipedia-Artikels zur Wahl (CC BY-SA 4.0), der die Ergebnisse der Bundesstaaten belegt |
| Gouverneure (Karte) | Wikipedia „List of current United States governors“ (CC BY-SA 4.0, belegt mit der National Governors Association); Kartenumrisse: U.S. Census Bureau 2017 über us-atlas (gemeinfrei), `tools/build_us_map.js` |
| Präsidentschaftswahl 2024 | [FEC](https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf), fest eingetragen |

Der Wahltrend nutzt dieselbe Regel wie alle Parlamente (neueste Umfrage je Institut in 45 Tagen, Halbwertszeit 14 Tage). Kandidaten der Vorwahlen: in mindestens einem Fünftel der Umfragen des letzten Jahres genannt und dort im Schnitt ab 2 %, höchstens zehn. Fällt eine Quelle aus, bleiben ihre bisherigen Werte stehen (`Problems` in der Datei nennt sie).

## Wahlergebnisse

`Votum.Results` im Feed enthält die amtlichen Ergebnisse der letzten Wahl je Parlament (Parteianteile in %, Quelle je Ergebnis):

- **Landtage aller 16 Länder:** bei jedem Lauf automatisch von den Übersichtsseiten der Bundeswahlleiterin gelesen (Zweit-/Landes-/Listenstimme, in Bremen „Zusammen“). Neue Landtagswahlen erscheinen dort nach dem amtlichen Endergebnis und kommen so ohne Zutun in den Feed; gespeichert in `data/official.json`.
- **Ausland:** aus den Veröffentlichungen der Wahlbehörden übernommen (`data/results.json`, je Eintrag mit Quelle; vorläufige Ergebnisse mit `note`). Für diese Länder gibt es keine einheitliche maschinenlesbare Quelle; nach einer Wahl wird der Eintrag ergänzt.

Schlägt eine Ergebnisquelle fehl, bleibt das bisherige Ergebnis stehen und die Action meldet es im `feed-alert`-Issue.

## Wikipedia als Ersatzquelle

Für alle EU-Länder ohne eigene, maschinenlesbare Veröffentlichung der Institute (alle außer GB, SE, NL, PL, ES) liest `wiki.py` bei jedem Lauf die Tabelle „Opinion polling for the next … election“ der englischen Wikipedia. Je Umfrage bleiben Institut, Auftraggeber, Feldzeit und Stichprobe erhalten; zitiert die Tabelle die Veröffentlichung, verlinkt der Feed diese, sonst den Wikipedia-Artikel. Parteinamen und -farben stammen aus dem Tabellenkopf, neue Parteien erscheinen ohne Konfiguration. Findet sich nach einer Wahl der Artikel unter neuem Titel, sucht `wiki.py` ihn selbst. `data/wiki-report.md` zeigt das Ergebnis des letzten Laufs.

Lizenz der so übernommenen Daten: Wikipedia, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) – die Zusammenstellung in diesem Feed steht für diese Länder unter derselben Lizenz.

## Nutzungsrechte

Umfragewerte sind Tatsachenangaben. Jede Umfrage im Feed verlinkt die Veröffentlichung des Instituts (`Votum.SurveySources`), die App zeigt diesen Link an. CIS (Spanien) stellt seine Daten offen bereit, CBOS (Polen) erlaubt die Nutzung empirischer Daten mit Quellenangabe. Ein Institut, das widerspricht, wird aus `SOURCES` entfernt.

## Regeln

- Umfragen sammeln sich in `data/polls.json`; eine kaputte Quelle löscht nie Daten.
- IDs sind stabil (`data/ids.json`): Parlamente ab 1001, Institute ab 20 000, Parteien ab 100 000, Umfragen ab 500 000.
- Jede Umfrage wird geprüft (Summe 90–101,5 %, gültiges Datum), sonst verworfen.
- Lokal testen: `python3 convert.py` (benötigt `pdftotext` aus poppler).

## Gesetzgebung (docs/laws.json)

`laws.py` (läuft mit `convert.py`) schreibt alle Gesetzgebungsvorgänge der laufenden Wahlperiode:

- **Bundestag** – DIP-API von Bundestag und Bundesrat (dip.bundestag.de), Vorgänge und Vorgangspositionen. Genutzt wird der öffentliche API-Schlüssel (gültig bis Ende Mai 2027); ein eigener Schlüssel kann als Repository-Secret `DIP_API_KEY` hinterlegt werden.
- **Landtag Sachsen-Anhalt** – Parlamentsdokumentation PADOKA (padoka.landtag.sachsen-anhalt.de), Vorgangstyp „Gesetzgebung“.

Jeder Vorgang hat Titel, Kurzbeschreibung, Beratungsstand, Statusgruppe (`eingebracht`, `beratung`, `beschlossen`, `verkuendet`, `gescheitert`), Initiatoren, Sachgebiete, Link und die einzelnen Beratungsschritte. `data/laws_cache.json` hält die Schritte, damit nur geänderte Vorgänge neu abgefragt werden.

## Regierungsparteien

`data/governments.json` listet je Land die Regierungsparteien (Kurznamen wie in den Umfragen) mit Stand. Der Feed gibt sie als `Government` (Partei-IDs) und `GovernmentNote` aus; unbekannte Kurznamen erscheinen in `alerts.md`.

## Wahltermine und Regierungswechsel (Wikidata)

`elections.py` fragt bei jedem Lauf Wikidata (CC0) ab: künftige Bundestags- und Landtagswahlen sowie die nationalen Parlamentswahlen der Feed-Länder, mit Genauigkeit des Datums (Tag, Monat oder nur Jahr). Der Feed gibt sie als `Votum.Elections` aus. Außerdem wird der Amtsbeginn der Regierungschefs mit dem Stand von `data/governments.json` verglichen; ein neuer Regierungschef erscheint in `alerts.md`, damit die Regierungsparteien geprüft werden.

## Parteien (docs/parties.json)

`parties.py` (läuft mit `convert.py`) sammelt Daten für die Parteiseiten der App:

- **Eckdaten aus Wikidata (CC0)** – Gründungsjahr, Website, Social Media, Logo, Ausrichtungen, Mitgliederzahl mit Jahr (nur wenn höchstens fünf Jahre alt) und europäische Partei mit der Fraktion im EU-Parlament. Gefunden wird jede Partei über ihren Wikipedia-Artikel; es zählt nur ein Eintrag, der in Wikidata zum richtigen Land gehört. Bündnisse und Sammelposten ohne eigenen Eintrag bleiben leer.
- **Vorsitz (nur Deutschland)** – Vorsitzende und Generalsekretariat aus der Infobox der deutschsprachigen Wikipedia, mit dem Titelbild des Personenartikels (Wikimedia Commons). Stellvertretungen bleiben außen vor.
- **Bundestag aus abgeordnetenwatch.de (CC0)** – Sitze je Fraktion und alle namentlichen Abstimmungen der laufenden Wahlperiode mit dem Stimmverhalten jeder Fraktion (Ja, Nein, Enthaltung, nicht abgegeben). Abstimmungen werden über die genannten Drucksachen den Vorgängen in `docs/laws.json` zugeordnet. `data/aw_cache.json` hält die Stimmen bereits abgeschlossener Abstimmungen.

Fehlt eine Quelle, bleibt ihr letzter Stand stehen und der Fehler landet in `alerts.md`. Spitzenkandidaten, Fraktionsvorsitz und Wahlprogramme gibt es nicht aus einer verlässlichen automatischen Quelle; sie fehlen deshalb.
