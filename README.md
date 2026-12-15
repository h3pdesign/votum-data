# votum-data

Automatischer Feed mit Umfragen aus dem Ausland für die iOS-App **Votum – Politik & Umfragen**.

- Feed: https://h3pdesign.github.io/votum-data/international.json (DAWUM-Format + `Votum`-Block)
- Änderungsmarke: https://h3pdesign.github.io/votum-data/last_update.txt
- Aktualisierung: GitHub Action zweimal täglich (`.github/workflows/feed.yml`)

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

## Wahlergebnisse

`Votum.Results` im Feed enthält die amtlichen Ergebnisse der letzten Wahl je Parlament (Parteianteile in %, Quelle je Ergebnis):

- **Landtage aller 16 Länder:** bei jedem Lauf automatisch von den Übersichtsseiten der Bundeswahlleiterin gelesen (Zweit-/Landes-/Listenstimme, in Bremen „Zusammen“). Neue Landtagswahlen erscheinen dort nach dem amtlichen Endergebnis und kommen so ohne Zutun in den Feed; gespeichert in `data/official.json`.
- **Ausland:** aus den Veröffentlichungen der Wahlbehörden übernommen (`data/results.json`, je Eintrag mit Quelle; vorläufige Ergebnisse mit `note`). Für diese Länder gibt es keine einheitliche maschinenlesbare Quelle; nach einer Wahl wird der Eintrag ergänzt.

Schlägt eine Ergebnisquelle fehl, bleibt das bisherige Ergebnis stehen und die Action meldet es im `feed-alert`-Issue.

## Nutzungsrechte

Umfragewerte sind Tatsachenangaben. Jede Umfrage im Feed verlinkt die Veröffentlichung des Instituts (`Votum.SurveySources`), die App zeigt diesen Link an. CIS (Spanien) stellt seine Daten offen bereit, CBOS (Polen) erlaubt die Nutzung empirischer Daten mit Quellenangabe. Ein Institut, das widerspricht, wird aus `SOURCES` entfernt.

## Regeln

- Umfragen sammeln sich in `data/polls.json`; eine kaputte Quelle löscht nie Daten.
- IDs sind stabil (`data/ids.json`): Parlamente ab 1001, Institute ab 20 000, Parteien ab 100 000, Umfragen ab 500 000.
- Jede Umfrage wird geprüft (Summe 90–101,5 %, gültiges Datum), sonst verworfen.
- Lokal testen: `python3 convert.py` (benötigt `pdftotext` aus poppler).
