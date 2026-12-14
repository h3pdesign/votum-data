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
| Italien | Supermedia YouTrend/Agi (14-tägig) | AGI-Politik-RSS und News-Sitemap |
| Österreich | recherchierte Einzelumfragen | `data/curated.json` – keine maschinenlesbare Quelle gefunden |

Probleme (fehlgeschlagene Quelle, Land länger ohne neue Umfrage) meldet die Action als Issue mit dem Label `feed-alert`; es schließt sich wieder, wenn alles aktuell ist.

Weitere Länder: Funktion in `convert.py` ergänzen und in `SOURCES` eintragen, Parteien in `config.json`.

## Regeln

- Umfragen sammeln sich in `data/polls.json`; eine kaputte Quelle löscht nie Daten.
- IDs sind stabil (`data/ids.json`): Parlamente ab 1001, Institute ab 20 000, Parteien ab 100 000, Umfragen ab 500 000.
- Jede Umfrage wird geprüft (Summe 90–101,5 %, gültiges Datum), sonst verworfen.
- Lokal testen: `python3 convert.py` (benötigt `pdftotext` aus poppler).
