"""Upcoming elections and government changes from Wikidata (CC0) for the Votum feed.

- Elections: future Bundestag/Landtag elections and the national parliamentary elections of the
  countries in config.json, with date precision (day, month or only year).
- Governments: heads of government and their start date; a change after the "_stand" date of
  data/governments.json is reported in alerts.md so the governing parties get checked.
"""
import datetime as dt
import time
import json
import re
import urllib.parse
import urllib.request

SPARQL = "https://query.wikidata.org/sparql"
UA = "VotumData/1.0 (+https://github.com/h3pdesign/votum-data)"

STATES = {"Q985": "1", "Q980": "2", "Q64": "3", "Q1208": "4", "Q1209": "5", "Q1055": "6", "Q1199": "7",
          "Q1196": "8", "Q1197": "9", "Q1198": "10", "Q1200": "11", "Q1201": "12", "Q1202": "13",
          "Q1206": "14", "Q1194": "15", "Q1205": "16"}
COUNTRIES = {"AT": "Q40", "GB": "Q145", "IT": "Q38", "ES": "Q29", "PL": "Q36", "SE": "Q34", "NL": "Q55",
             "CZ": "Q213", "FI": "Q33", "RO": "Q218", "GR": "Q41", "SK": "Q214", "IE": "Q27", "HU": "Q28",
             "PT": "Q45", "DK": "Q35", "FR": "Q142", "BG": "Q219", "HR": "Q224", "SI": "Q215", "LT": "Q37",
             "LV": "Q211", "EE": "Q191", "LU": "Q32", "BE": "Q31", "MT": "Q233", "CY": "Q229"}
GERMANY = "Q183"
# Only elections of the national parliament (English labels), not presidents, regions or towns.
NATIONAL = re.compile(r"(parliamentary|legislative|general|federal|national council|chamber of deputies|"
                      r"folketing|riksdag|sejm|storting|snap) election", re.I)
EXCLUDED = re.compile(r"presiden|local|regional|municipal|mayor|council|senate|by-election|primary|"
                      r"european parliament|state election|county|provincial|leadership|referendum", re.I)
# Next regular election year of each German parliament (feed ID → (year, name)), used only when
# Wikidata has no item yet, so every Land stays in the calendar. Update after each election.
REGULAR = {"0": (2029, "Bundestagswahl 2029"), "1": (2031, "Landtagswahl in Baden-Württemberg 2031"),
           "2": (2028, "Landtagswahl in Bayern 2028"), "3": (2031, "Wahl zum Abgeordnetenhaus von Berlin 2031"),
           "4": (2029, "Landtagswahl in Brandenburg 2029"), "5": (2027, "Bürgerschaftswahl in Bremen 2027"),
           "6": (2030, "Bürgerschaftswahl in Hamburg 2030"), "7": (2028, "Landtagswahl in Hessen 2028"),
           "8": (2031, "Landtagswahl in Mecklenburg-Vorpommern 2031"), "9": (2027, "Landtagswahl in Niedersachsen 2027"),
           "10": (2027, "Landtagswahl in Nordrhein-Westfalen 2027"), "11": (2031, "Landtagswahl in Rheinland-Pfalz 2031"),
           "12": (2027, "Landtagswahl im Saarland 2027"), "13": (2029, "Landtagswahl in Sachsen 2029"),
           "14": (2031, "Landtagswahl in Sachsen-Anhalt 2031"), "15": (2027, "Landtagswahl in Schleswig-Holstein 2027"),
           "16": (2029, "Landtagswahl in Thüringen 2029")}
GERMAN = re.compile(r"Landtag|Bürgerschaft|Abgeordnetenhaus|Bundestag", re.I)


def query(sparql):
    url = SPARQL + "?" + urllib.parse.urlencode({"query": sparql, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    with urllib.request.urlopen(req, timeout=90) as response:
        return json.loads(response.read().decode())["results"]["bindings"]


def qid(binding, key):
    return binding.get(key, {}).get("value", "").rsplit("/", 1)[-1]


def precision(value):
    return {"11": "day", "10": "month"}.get(value, "year")


def elections(country_ids):
    """country_ids: country code → parliament ID of the feed. One query per country keeps each one fast."""
    places = [GERMANY] + [COUNTRIES[c] for c in country_ids if c in COUNTRIES]
    rows, failed = [], []
    for place in places:
        for attempt in range(2):
          try:
            rows += query(f"""
SELECT ?e ?eLabel ?time ?country ?jur WHERE {{
  VALUES ?country {{ wd:{place} }}
  ?e wdt:P17 ?country ; wdt:P585 ?time .
  FILTER(?time > NOW() && ?time < "2033-12-31T00:00:00Z"^^xsd:dateTime)
  ?e wdt:P31/wdt:P279* wd:Q40231 .
  OPTIONAL {{ ?e wdt:P1001 ?jur }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "de,en". }}
}}""")
            break
          except Exception:
            if attempt:
                failed.append(place)
            time.sleep(3)
        time.sleep(1)
    if len(failed) == len(places):
        raise RuntimeError("keine Antwort von Wikidata")
    by_code = {COUNTRIES[c]: c for c in COUNTRIES}
    found = {}
    rows = [r for r in rows if r.get("time")]
    precisions = precisions_of({qid(r, "e") for r in rows})
    english = english_labels({qid(r, "e") for r in rows})
    for row in rows:
        row["precision"] = {"value": precisions.get(qid(row, "e"), "9")}
        de = row.get("eLabel", {}).get("value", "")
        en = english.get(qid(row, "e"), de)
        country, jur = qid(row, "country"), qid(row, "jur")
        parliament = None
        if country == GERMANY:
            if jur in STATES and GERMAN.search(de or en) and not re.search(r"Kommunal|Bürgermeister|Kreistag", de):
                parliament = STATES[jur]
            elif jur in ("", GERMANY) and re.search(r"Bundestagswahl|Wahl zum \d+\. Deutschen Bundestag|German federal election", de + " " + en):
                parliament = "0"
        else:
            code = by_code.get(country)
            if code and jur in ("", country) and NATIONAL.search(en) and not EXCLUDED.search(en):
                parliament = str(country_ids[code])
        if not parliament:
            continue
        entry = {"Parliament_ID": parliament, "Date": row["time"]["value"][:10],
                 "Precision": precision(row["precision"]["value"]), "Name": de or en,
                 "Source": row["e"]["value"]}
        # Keep the earliest election per parliament; prefer the more precise date on a tie.
        old = found.get(parliament)
        rank = {"day": 0, "month": 1, "year": 2}
        if (not old or entry["Date"][:4] < old["Date"][:4]
                or (entry["Date"][:4] == old["Date"][:4] and rank[entry["Precision"]] < rank[old["Precision"]])):
            found[parliament] = entry
    if GERMANY not in failed:
        for parliament, (year, name) in REGULAR.items():
            if parliament not in found and year > dt.date.today().year:
                found[parliament] = {"Parliament_ID": parliament, "Date": f"{year}-01-01", "Precision": "year",
                                     "Name": name, "Source": "regulärer Wahltermin"}
    return sorted(found.values(), key=lambda e: (e["Date"], int(e["Parliament_ID"])))


def precisions_of(items):
    """Date precision (9 year, 10 month, 11 day) of P585 for a small set of items."""
    result = {}
    items = sorted(items)
    for start in range(0, len(items), 150):
        values = " ".join(f"wd:{q}" for q in items[start:start + 150])
        for row in query(f"SELECT ?e ?p WHERE {{ VALUES ?e {{ {values} }} ?e p:P585/psv:P585/wikibase:timePrecision ?p }}"):
            result[qid(row, "e")] = max(result.get(qid(row, "e"), "0"), row["p"]["value"], key=int)
    return result


def english_labels(items):
    result = {}
    items = sorted(items)
    for start in range(0, len(items), 150):
        values = " ".join(f"wd:{q}" for q in items[start:start + 150])
        for row in query(f'SELECT ?e ?l WHERE {{ VALUES ?e {{ {values} }} ?e rdfs:label ?l FILTER(LANG(?l) = "en") }}'):
            result[qid(row, "e")] = row["l"]["value"]
    return result


def government_changes(stand, codes):
    """Heads of government that took office after `stand` (YYYY-MM-DD) → alert lines."""
    places = " ".join(f"wd:{COUNTRIES[c]}" for c in codes if c in COUNTRIES)
    rows = query(f"""
SELECT ?country ?hogLabel ?start WHERE {{
  VALUES ?country {{ {places} }}
  ?country p:P6 ?statement . ?statement ps:P6 ?hog ; pq:P580 ?start .
  FILTER NOT EXISTS {{ ?statement pq:P582 ?end }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "de,en". }}
}}""")
    by_code = {COUNTRIES[c]: c for c in COUNTRIES}
    alerts = []
    for row in rows:
        start = row["start"]["value"][:10]
        if start > stand:
            code = by_code.get(qid(row, "country"), "?")
            alerts.append(f"Regierungswechsel? {code}: {row['hogLabel']['value']} im Amt seit {start} "
                          f"(data/governments.json, Stand {stand}, prüfen)")
    return alerts


def build(countries, governments):
    """countries: code → parliament ID. Returns (elections, failures)."""
    failures = []
    found = []
    try:
        found = elections(countries)
        print(f"Wahltermine aus Wikidata: {len(found)}")
    except Exception as error:
        failures.append(f"Wahltermine (Wikidata): {error}")
    try:
        stand = governments.get("_stand", dt.date.today().isoformat())
        failures += government_changes(stand, [c for c in countries if c in governments])
    except Exception as error:
        failures.append(f"Regierungsabgleich (Wikidata): {error}")
    return found, failures
