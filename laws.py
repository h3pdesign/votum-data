"""Gesetzgebung für die Votum-App → docs/laws.json

- Bundestag: alle Gesetzgebungsvorgänge der laufenden Wahlperiode aus der DIP-API
  (Deutscher Bundestag/Bundesrat, https://dip.bundestag.de, freie Nutzung).
- Landtag Sachsen-Anhalt: Gesetzgebungsvorgänge der laufenden Wahlperiode aus der
  Parlamentsdokumentation PADOKA (https://padoka.landtag.sachsen-anhalt.de).
- Europäische Union: ordentliche Gesetzgebungsverfahren (COD) der laufenden Wahlperiode aus der
  Open-Data-API des Europäischen Parlaments (https://data.europarl.europa.eu, freie Nutzung mit Quellenangabe),
  verlinkt auf das Legislative Observatory (OEIL).

Fehler einer Quelle lassen deren letzten Stand stehen und landen in der Rückgabe (→ alerts.md).
"""
import ast
import concurrent.futures
import datetime as dt
import http.cookiejar
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UA = "VotumData/1.0 (+https://github.com/h3pdesign/votum-data)"
# Öffentlicher DIP-API-Schlüssel (gültig bis Ende Mai 2027); ein eigener Schlüssel kann als Secret DIP_API_KEY gesetzt werden.
DIP_KEY = os.environ.get("DIP_API_KEY") or "R2BZaee.DjdCyihKZMf8AOjtScubP2EVydegzjmBIQ"
DIP = "https://search.dip.bundestag.de/api/v1"
BT_PERIOD = 21
CACHE_VERSION = 2  # raise when the stored step fields change
PADOKA = "https://padoka.landtag.sachsen-anhalt.de"
ST_PERIOD = 9
EP_API = "https://data.europarl.europa.eu/api/v2"
EP_TERM = 10
EP_TERM_START = "2024-07-16"
OEIL = "https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference="

# Status groups shown as filters in the app.
GROUPS = {
    "Verkündet": "verkuendet",
    "Verabschiedet": "beschlossen",
    "Bundesrat hat Vermittlungsausschuss nicht angerufen": "beschlossen",
    "Bundesrat hat zugestimmt": "beschlossen",
    "Abgelehnt": "gescheitert",
    "Für erledigt erklärt": "gescheitert",
    "Zurückgezogen": "gescheitert",
    "Erledigt durch Ablauf der Wahlperiode": "gescheitert",
    "Für nichtig erklärt": "gescheitert",
    "Überwiesen": "beratung",
    "Den Ausschüssen zugewiesen": "beratung",
    "Beschlussempfehlung liegt vor": "beratung",
    "Im Vermittlungsverfahren": "beratung",
    "Vermittlungsvorschlag liegt vor": "beratung",
}


def group(status):
    return GROUPS.get(status, "eingebracht")


def request(url, data=None, headers=None, opener=None):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with (opener.open if opener else urllib.request.urlopen)(req, timeout=60) as r:
        return r.read().decode("utf-8", "replace")


def slug(text):
    s = text.lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:80] or "vorgang"


# ---------------------------------------------------------------- Bundestag (DIP)

def dip(path, **params):
    url = f"{DIP}/{path}?" + urllib.parse.urlencode(params)
    return json.loads(request(url, headers={"Authorization": f"ApiKey {DIP_KEY}", "Accept": "application/json"}))


def bundestag(cache):
    docs, cursor = [], None
    while True:
        params = {"f.vorgangstyp": "Gesetzgebung", "f.wahlperiode": BT_PERIOD}
        if cursor:
            params["cursor"] = cursor
        page = dip("vorgang", **params)
        docs += page.get("documents", [])
        if not page.get("documents") or page.get("cursor") == cursor or len(docs) >= page.get("numFound", 0):
            break
        cursor = page["cursor"]
    items = []
    for v in docs:
        key = f'BT:{v["id"]}'
        cached = cache.get(key)
        if cached and cached.get("updated") == v.get("aktualisiert") and cached.get("v") == CACHE_VERSION:
            steps = cached["steps"]
        else:
            positions = dip("vorgangsposition", **{"f.vorgang": v["id"]}).get("documents", [])
            time.sleep(0.1)
            steps = []
            for p in sorted(positions, key=lambda p: (p.get("datum", ""), p.get("id", ""))):
                results = [b.get("beschlusstenor") for b in p.get("beschlussfassung", []) if b.get("beschlusstenor")]
                tally = None
                for b in p.get("beschlussfassung", []):
                    m = re.fullmatch(r"\s*(\d+)\s*:\s*(\d+)\s*:\s*(\d+)\s*", b.get("abstimm_ergebnis_bemerkung") or "")
                    if m:
                        tally = [int(m[1]), int(m[2]), int(m[3])]
                fund = p.get("fundstelle") or {}
                steps.append({"date": p.get("datum"), "title": p.get("vorgangsposition", ""),
                              "body": {"BT": "Bundestag", "BR": "Bundesrat", "BV": "Bundesversammlung",
                                       "EK": "Europäische Kommission"}.get(p.get("zuordnung"), p.get("zuordnung", "")),
                              "result": "; ".join(results) or None, "url": fund.get("pdf_url"), "tally": tally})
            cache[key] = {"updated": v.get("aktualisiert"), "steps": steps, "v": CACHE_VERSION}
        status = v.get("beratungsstand") or "Noch nicht beraten"
        # Final Bundestag vote: roll-call numbers (yes, no, abstain) if there was one, else the decision text.
        final = [s for s in steps if s.get("body") == "Bundestag" and re.match(r"[23]\. Beratung", s.get("title", ""))
                 and s.get("result")]
        vote = None
        if final:
            last = final[-1]
            tallies = [s["tally"] for s in final if s.get("tally")]
            vote = {"result": last["result"].split("; ")[-1], "date": last.get("date"),
                    "tally": tallies[-1] if tallies else None}
        promulgation = None
        for entry in v.get("verkuendung") or []:
            promulgation = entry.get("fundstelle") or entry.get("einleitungstext") or promulgation
        items.append({
            "id": key, "title": v.get("titel", ""), "abstract": clean(v.get("abstract")) or None,
            "status": status, "group": group(status), "initiative": v.get("initiative") or [],
            "areas": v.get("sachgebiet") or [], "date": v.get("datum"), "updated": (v.get("aktualisiert") or "")[:10],
            "consent": (v.get("zustimmungsbeduerftigkeit") or [None])[0], "promulgation": promulgation, "vote": vote,
            "url": f'https://dip.bundestag.de/vorgang/{slug(v.get("titel", ""))}/{v["id"]}',
            "steps": [{k: val for k, val in s.items() if val} for s in steps],
        })
    return items


# ---------------------------------------------------------------- Sachsen-Anhalt (PADOKA)

def perl_dump(s):
    """Data::Dumper output (as embedded in PADOKA's report HTML) → Python objects."""
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c in "'\"":
            j, buf = i + 1, []
            while s[j] != c:
                if s[j] == "\\":
                    n = s[j + 1]
                    if c == '"' and n == "x" and s[j + 2] == "{":
                        k = s.index("}", j)
                        buf.append(chr(int(s[j + 3:k], 16)))
                        j = k + 1
                        continue
                    buf.append({"n": "\n", "t": "\t"}.get(n, n) if c == '"' else n)
                    j += 2
                else:
                    buf.append(s[j])
                    j += 1
            out.append(repr("".join(buf)))
            i = j + 1
        elif s.startswith("=>", i):
            out.append(":")
            i += 2
        elif s.startswith("undef", i):
            out.append("None")
            i += 5
        else:
            out.append(c)
            i += 1
    return ast.literal_eval("".join(out))


def clean(text):
    text = re.sub(r"<br\s*/?>", "\n", text or "")
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"[ \t]+", " ", re.sub(r"\s*\n\s*", "\n", text)).strip()


def st_status(steps):
    texts = [s["title"] for s in steps]
    joined = " ".join(texts)
    if re.search(r"Gesetz- und Verordnungsblatt|GVBl", joined):
        return "Verkündet"
    if re.search(r"zurückgezogen", texts[0] if texts else "", re.I):
        return "Zurückgezogen"
    for s in reversed(steps):
        t = s["title"]
        if re.search(r"abgelehnt", t, re.I):
            return "Abgelehnt"
        if re.search(r"angenommen|Beschluss Landtag", t, re.I):
            return "Verabschiedet"
        m = re.search(r",\s*(\d\. Beratung)", t)
        if m:
            planned = "(Tagesordnung)" in t and s.get("date", "") >= dt.date.today().isoformat()
            return ("Geplant: " if planned else "") + m.group(1)
        if t.startswith("Beschlussempfehlung"):
            return "Beschlussempfehlung liegt vor"
        if t.startswith("Ausschussprotokoll"):
            return "Im Ausschuss"
    return "Eingebracht"


def st_group(status):
    if status in ("Verkündet", "Verabschiedet"):
        return "verkuendet" if status == "Verkündet" else "beschlossen"
    if status in ("Zurückgezogen", "Abgelehnt"):
        return "gescheitert"
    if status in ("Eingebracht", "Geplant: 1. Beratung"):
        return "eingebracht"
    return "beratung"


def sachsen_anhalt():
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    request(f"{PADOKA}/portal/browse.tt.html", opener=opener)
    parsed = (f'((/WP {ST_PERIOD} OR WP="") AND ((/1VTYPF ("Gesetzgebung")))) '
              'AND TYP=DOKDBE NOT (1SPERI,SPERI=JA)')
    body = {"action": "SearchAndDisplay", "sources": ["lsa.lissh"],
            "report": {"rhl": "main", "rhlmode": "add", "format": "generic1-full", "mime": "html",
                       "sort": "WEVSO1/D WEVSO2 WEVSO3"},
            "search": {"lines": {"2": str(ST_PERIOD), "22.1": "1VTYPF", "23.1": "Gesetzgebung"},
                       "serverrecordname": "sr_generic1", "parsed": parsed, "sref": parsed,
                       "json": [{"t": "\"true\"", "tn": "term", "sf": "NOJSON", "op": "eq"}]},
            "dataSet": "1"}
    answer = json.loads(request(f"{PADOKA}/portal/browse.tt.json", data=json.dumps(body).encode(),
                                headers={"Content-Type": "application/json"}, opener=opener))
    count = int(answer.get("item_count") or 0)
    if not answer.get("report_id"):
        raise RuntimeError(f"PADOKA: keine Trefferliste ({answer.get('merged_hits')} Treffer)")
    html = request(f"{PADOKA}/portal/report.tt.html?report_id={answer['report_id']}&start=0&chunksize={max(count, 50)}",
                   opener=opener)
    records = [perl_dump(b) for b in re.findall(r"\$VAR1 = (\{.*?\n        \});", html, flags=re.S)]
    if count and not records:
        raise RuntimeError("PADOKA: Trefferliste ohne Datensätze (Format geändert?)")

    def first(record, field):
        return clean((record.get(field) or [{}])[0].get("main", ""))

    items = []
    for r in records:
        steps = []
        for s in r.get("WEV32") or []:
            text = clean(s.get("main", "")).replace("\n", " ")
            path = s.get("5") or s.get("1")
            date = re.search(r"(\d\d)\.(\d\d)\.(\d{4})", text)
            steps.append({"date": f"{date[3]}-{date[2]}-{date[1]}" if date else None, "title": text,
                          "url": f"{PADOKA}/files/{path}" if path else None})
        steps.sort(key=lambda s: s["date"] or "")
        origin = re.match(r"Gesetzentwurf\s+(.*?)\s+\d\d\.\d\d\.\d{4}", steps[0]["title"]) if steps else None
        initiative = [p.strip() for p in origin[1].split(",")] if origin else []
        status = st_status(steps)
        vid = first(r, "WEV09") or (r.get("VID") or [{}])[0].get("main", "")
        items.append({
            "id": f"ST:{vid}", "title": first(r, "WEV01") or first(r, "WEV06"),
            "abstract": first(r, "WEV20") or None, "status": status, "group": st_group(status),
            "initiative": initiative, "areas": [clean(a.get("main", "")) for a in r.get("WEV27") or []],
            "date": steps[0]["date"] if steps else None, "updated": max((s["date"] or "" for s in steps), default=None),
            "url": next((s["url"] for s in steps if s["url"]), f"{PADOKA}/portal/browse.tt.html"),
            "steps": [{k: v for k, v in s.items() if v} for s in steps],
        })
    return items


# ---------------------------------------------------------------- Europäische Union (EP Open Data)

# Key events of an ordinary legislative procedure, as shown in the timeline (others are left out).
EP_STEPS = {
    "REFERRAL": ("Europäisches Parlament", "Vorschlag der Kommission an den Ausschuss überwiesen"),
    "COMMITTEE_ADOPTING_REPORT": ("Europäisches Parlament", "Bericht im Ausschuss angenommen"),
    "PLENARY_REFER_COMMITTEE_INTERINSTITUTIONAL_NEGOTIATIONS": ("Europäisches Parlament", "Mandat für Verhandlungen mit dem Rat (Trilog)"),
    "PLENARY_ENDORSE_COMMITTEE_INTERINSTITUTIONAL_NEGOTIATIONS": ("Europäisches Parlament", "Mandat für Verhandlungen mit dem Rat (Trilog)"),
    "PLENARY_REJECT_COMMITTEE_INTERINSTUTIONAL_NEGOTIATIONS": ("Europäisches Parlament", "Verhandlungsmandat im Plenum abgelehnt"),
    "INTERINSTITUTIONAL_NEGOTIATION": ("Parlament, Rat, Kommission", "Trilogverhandlung"),
    "COMMITTEE_APPROVE_PROVISIONAL_AGREEMENT": ("Europäisches Parlament", "Ausschuss billigt vorläufige Einigung mit dem Rat"),
    "PLENARY_DEBATE": ("Europäisches Parlament", "Aussprache im Plenum"),
    "PLENARY_AMEND": ("Europäisches Parlament", "Änderungen im Plenum angenommen, zurück an den Ausschuss"),
    "PLENARY_REFER_COMMITTEE_RECONSIDERATION": ("Europäisches Parlament", "Zurück an den Ausschuss"),
    "PLENARY_ADOPT_POSITION": ("Europäisches Parlament", "Standpunkt in 1. Lesung festgelegt"),
    "PLENARY_AMEND_PROPOSAL": ("Europäisches Parlament", "Standpunkt in 1. Lesung festgelegt"),
    "PLENARY_APPROVE_COUNCIL_POSITION": ("Europäisches Parlament", "Standpunkt des Rates in 2. Lesung gebilligt"),
    "PLENARY_AMEND_COUNCIL_POSITION": ("Europäisches Parlament", "Standpunkt des Rates in 2. Lesung geändert"),
    "SIGNATURE": ("Parlament und Rat", "Rechtsakt unterzeichnet"),
    "PUBLICATION_OFFICIAL_JOURNAL": ("Amtsblatt der EU", "Im Amtsblatt veröffentlicht"),
}
EP_POSITION = ("PLENARY_ADOPT_POSITION", "PLENARY_AMEND_PROPOSAL", "PLENARY_AMEND_COUNCIL_POSITION")
EP_COMMITTEES = {
    "AFCO": "Konstitutionelle Fragen", "AFET": "Auswärtige Angelegenheiten", "AGRI": "Landwirtschaft",
    "BUDG": "Haushalt", "CONT": "Haushaltskontrolle", "CULT": "Kultur und Bildung", "DEVE": "Entwicklung",
    "DROI": "Menschenrechte", "ECON": "Wirtschaft und Währung", "EMPL": "Beschäftigung und Soziales",
    "ENVI": "Umwelt, Klima und Lebensmittelsicherheit", "FEMM": "Frauenrechte und Gleichstellung",
    "FISC": "Steuerfragen", "IMCO": "Binnenmarkt und Verbraucherschutz", "INTA": "Internationaler Handel",
    "ITRE": "Industrie, Forschung und Energie", "JURI": "Recht", "LIBE": "Bürgerliche Freiheiten, Justiz und Inneres",
    "PECH": "Fischerei", "PETI": "Petitionen", "REGI": "Regionale Entwicklung", "SANT": "Öffentliche Gesundheit",
    "SEDE": "Sicherheit und Verteidigung", "TRAN": "Verkehr und Tourismus",
}


def as_list(value):
    return value if isinstance(value, list) else [] if value is None else [value]


def ep(path, **params):
    url = f"{EP_API}/{path}?" + urllib.parse.urlencode({"format": "application/ld+json", **params})
    for attempt in range(3):
        try:
            return json.loads(request(url, headers={"Accept": "application/ld+json"})).get("data", [])
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return []
            if attempt == 2:
                raise
        except OSError:
            if attempt == 2:
                raise
        time.sleep(2 * (attempt + 1))


def ep_votes(meeting, cache):
    """Final result per agenda item of one plenary day: {vote activity id: [outcome, [yes, no, abstain] or None]}.
    The last roll call on the item wins (usually the legislative resolution); without one, the last decision."""
    key = f"EPVOTES:{meeting}"
    if key not in cache:
        items = {}
        for d in ep(f"meetings/{meeting}/decisions", limit=5000):
            outcome = str(d.get("decision_outcome", "")).rsplit("/", 1)[-1]
            if not outcome:
                continue
            rollcall = d.get("number_of_votes_favor") is not None
            rank = (rollcall, d.get("activity_start_date") or "", float(d.get("activity_order") or 0))
            tally = [d.get("number_of_votes_favor", 0), d.get("number_of_votes_against", 0),
                     d.get("number_of_votes_abstention", 0)] if rollcall else None
            for parent in as_list(d.get("inverse_consists_of")):
                item = parent.rsplit("/", 1)[-1]
                if item not in items or rank >= items[item][0]:
                    items[item] = (rank, [outcome, tally])
        cache[key] = {k: v[1] for k, v in items.items()}
        time.sleep(0.2)
    return cache[key]


def ep_slim(proc, pid):
    """The parts of a procedure record that the feed uses (keeps the cache small)."""
    titles = proc.get("process_title") or {}
    label = proc.get("label") or pid.replace("-", "/", 1) + "(COD)"
    events = []
    for a in as_list(proc.get("consists_of")):
        if isinstance(a, dict) and a.get("activity_date"):
            for t in as_list(a.get("had_activity_type")):
                events.append([a["activity_date"], str(t).rsplit("/", 1)[-1], a.get("activity_id", "")])
    lead = [o.rsplit("/", 1)[-1] for p in as_list(proc.get("had_participation")) if isinstance(p, dict)
            and str(p.get("participation_role", "")).endswith("COMMITTEE_LEAD")
            for o in as_list(p.get("had_participant_organization"))]
    return {"label": label, "title": " ".join((titles.get("de") or titles.get("en") or label).split()),
            "lead": lead, "events": sorted(events)}


def ep_status(types, rejected):
    """Status text and group from the procedure's event types (in date order)."""
    last_position = max((i for i, t in enumerate(types) if t in EP_POSITION), default=-1)
    if "PUBLICATION_OFFICIAL_JOURNAL" in types:
        return "Im Amtsblatt veröffentlicht", "verkuendet"
    if "SIGNATURE" in types:
        return "Unterzeichnet", "beschlossen"
    if "PLENARY_APPROVE_COUNCIL_POSITION" in types:
        return "In 2. Lesung angenommen", "beschlossen"
    if rejected:
        return "Vom Parlament abgelehnt", "gescheitert"
    if last_position >= 0:
        agreed = "COMMITTEE_APPROVE_PROVISIONAL_AGREEMENT" in types[:last_position]
        if agreed:
            return "Vom Parlament angenommen, Rat stimmt noch zu", "beschlossen"
        if types[last_position] == "PLENARY_AMEND_COUNCIL_POSITION":
            return "2. Lesung: Rat am Zug", "beratung"
        return "1. Lesung abgeschlossen, Rat am Zug", "beratung"
    for event, status in (("COMMITTEE_APPROVE_PROVISIONAL_AGREEMENT", "Vorläufige Einigung mit dem Rat"),
                          ("INTERINSTITUTIONAL_NEGOTIATION", "Trilogverhandlungen"),
                          ("PLENARY_REFER_COMMITTEE_INTERINSTITUTIONAL_NEGOTIATIONS", "Trilogverhandlungen"),
                          ("PLENARY_ENDORSE_COMMITTEE_INTERINSTITUTIONAL_NEGOTIATIONS", "Trilogverhandlungen"),
                          ("COMMITTEE_ADOPTING_REPORT", "Bericht im Ausschuss angenommen"),
                          ("PLENARY_AMEND", "Im Ausschuss")):
        if event in types:
            return status, "beratung"
    if "REFERRAL" in types:
        return "Im Ausschuss", "eingebracht"
    return "Vorschlag der Kommission", "eingebracht"


def europe(cache):
    year = dt.date.today().year
    ids = []
    for y in range(int(EP_TERM_START[:4]) - 6, year + 1):
        ids += [p["process_id"] for p in ep("procedures", **{"process-type": "COD", "year": y, "limit": 1000})]
    if not ids:
        raise RuntimeError("EP Open Data: keine Verfahren gefunden")
    # Finished procedures don't change any more; everything else is fetched again (a few requests in parallel).
    todo = [pid for pid in ids if not (cache.get(f"EP:{pid}", {}).get("final") and cache[f"EP:{pid}"].get("v") == CACHE_VERSION)]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        for pid, data in zip(todo, pool.map(lambda pid: ep(f"procedures/{pid}"), todo)):
            if data:
                proc = ep_slim(data[0], pid)
                final = any(k == "PUBLICATION_OFFICIAL_JOURNAL" for _, k, _ in proc["events"])
                cache[f"EP:{pid}"] = {"proc": proc, "final": final, "v": CACHE_VERSION}
    items, missing = [], 0
    for pid in ids:
        if f"EP:{pid}" not in cache:
            missing += 1
            continue
        proc = cache[f"EP:{pid}"]["proc"]
        events = [tuple(e) for e in proc["events"]]
        # Only procedures of the current term: proposed in it, or with any activity since it began.
        if (events[-1][0] if events else pid[:4]) < EP_TERM_START[:len(events[-1][0]) if events else 4]:
            continue
        # Plenary vote results: the last roll call on the agenda item (usually the legislative resolution).
        results = {}
        for date, kind, aid in events:
            if kind == "PLENARY_VOTE_RESULTS" and aid.startswith("MTG-PL-"):
                vote = ep_votes(aid.split("-VOT-")[0], cache).get(aid)
                if vote:
                    results[date] = vote
        steps, seen = [], set()
        for date, kind, aid in events:
            if kind not in EP_STEPS or (date, EP_STEPS[kind][1]) in seen:
                continue
            seen.add((date, EP_STEPS[kind][1]))
            body, title = EP_STEPS[kind]
            if kind == "REFERRAL" and steps:  # a later referral is the Council's position at second reading
                title = "Standpunkt des Rates an den Ausschuss überwiesen"
            step = {"date": date, "title": title, "body": body}
            if kind in EP_POSITION + ("PLENARY_APPROVE_COUNCIL_POSITION", "PLENARY_AMEND") and date in results:
                outcome, tally = results[date]
                # These events already say that Parliament adopted its position (or approved the Council's).
                # If the last roll call on the item went the other way, it was a side vote (an amendment or a
                # motion to reject), so its numbers aren't yes/no to the law.
                if kind != "PLENARY_AMEND" and outcome != "ADOPTED" or kind == "PLENARY_APPROVE_COUNCIL_POSITION":
                    outcome, tally = "ADOPTED", None
                step["result"] = "Angenommen" if outcome == "ADOPTED" else "Abgelehnt" if outcome == "REJECTED" else None
                step["tally"] = tally
            steps.append(step)
        types = [k for _, k, _ in events]
        positions = [s for s in steps if s["title"].startswith("Standpunkt") and s.get("result")]
        rejected = bool(positions) and positions[-1]["result"] == "Abgelehnt" and not any(
            t in types for t in ("SIGNATURE", "PUBLICATION_OFFICIAL_JOURNAL"))
        status, grp = ep_status(types, rejected)
        vote = None
        if positions:
            last = positions[-1]
            vote = {"result": "Annahme im Europäischen Parlament" if last["result"] == "Angenommen"
                    else "Ablehnung im Europäischen Parlament", "date": last["date"], "tally": last.get("tally")}
        label, lead = proc["label"], proc["lead"]
        published = next((d for d, k, _ in events if k == "PUBLICATION_OFFICIAL_JOURNAL"), None)
        items.append({
            "id": f"EU:{pid}", "title": proc["title"],
            "abstract": None, "status": status, "group": grp, "initiative": ["Europäische Kommission"],
            "areas": [EP_COMMITTEES.get(c, c) for c in lead], "date": events[0][0] if events else None,
            "updated": events[-1][0] if events else None,
            "procedure": label, "promulgation": f"Amtsblatt der EU, {published[8:10]}.{published[5:7]}.{published[:4]}" if published else None,
            "vote": vote, "url": OEIL + urllib.parse.quote(label, safe="/()"),
            "steps": [{k: v for k, v in s.items() if v} for s in steps],
        })
    if missing > len(ids) // 4:
        raise RuntimeError(f"EP Open Data: {missing} von {len(ids)} Verfahren nicht abrufbar")
    return items


# ---------------------------------------------------------------- main entry (called by convert.py)

def build(out_dir):
    path = Path(out_dir) / "laws.json"
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    cache_path = ROOT / "data" / "laws_cache.json"
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}
    failures = []
    parliaments = {p["ID"]: p for p in old.get("Parliaments", [])}
    sources = [
        ("0", "Bundestag", BT_PERIOD, "Deutscher Bundestag/Bundesrat – DIP (dip.bundestag.de)", bundestag, (cache,)),
        ("14", "Landtag Sachsen-Anhalt", ST_PERIOD, "Landtag von Sachsen-Anhalt – Parlamentsdokumentation PADOKA",
         sachsen_anhalt, ()),
        ("17", "Europäisches Parlament und Rat", EP_TERM,
         "Europäisches Parlament – Open Data Portal (data.europarl.europa.eu), Legislative Observatory", europe, (cache,)),
    ]
    for pid, name, period, source, fetch, args in sources:
        try:
            items = fetch(*args)
            items.sort(key=lambda i: (i.get("updated") or "", i.get("date") or ""), reverse=True)
            parliaments[pid] = {"ID": pid, "Name": name, "Period": period, "Source": source, "Items": items}
            print(f"Gesetzgebung {name}: {len(items)} Vorgänge")
        except Exception as error:
            failures.append(f"Gesetzgebung {name}: {error}")
            print(f"WARNUNG Gesetzgebung {name}: {error}")
    cache_path.write_text(json.dumps(cache, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    feed = {"Parliaments": [parliaments[k] for k in sorted(parliaments, key=int)]}
    if json.dumps(feed, sort_keys=True) != json.dumps({"Parliaments": old.get("Parliaments", [])}, sort_keys=True):
        feed["Last_Update"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        path.write_text(json.dumps(feed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return failures


if __name__ == "__main__":
    import sys
    problems = build(sys.argv[1] if len(sys.argv) > 1 else ROOT / "docs")
    print("\n".join(problems))
