#!/usr/bin/env python3
"""USA part of Votum (docs/usa.json): polls, Congress and the last federal elections.

Sources
- Polls: VoteHub polling API (polling.votehub.com), CC BY 4.0. Presidential approval, generic congressional
  ballot and the national 2028 presidential primaries. Internal and party-sponsored polls are left out; when a
  poll lists several populations, likely voters win over registered voters over adults.
- Seats today: official member lists of the House Clerk (clerk.house.gov, MemberData.xml) and the Senate
  (senate.gov, senators_cfm.xml). Delegates without a vote are not counted.
- Last House and Senate elections: infobox of the English Wikipedia article on the election (CC BY-SA 4.0),
  which cites the state results; replaced by the certified numbers as Wikipedia updates.
- Presidential election 2024: Federal Election Commission, "Official 2024 Presidential General Election Results".

Every part fails on its own: when a source is down, its previous values in docs/usa.json stay.
Usage: python3 usa.py [docs]
"""
import datetime as dt, json, re, sys, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UA = "Mozilla/5.0 (compatible; VotumData/1.0; +https://h3pdesign.github.io/votum-data/)"
KEEP_DAYS = 3 * 365
VOTEHUB = "https://polling.votehub.com/polls"
HOUSE_XML = "https://clerk.house.gov/xml/lists/MemberData.xml"
SENATE_XML = "https://www.senate.gov/general/contact_information/senators_cfm.xml"
WIKI = "https://en.wikipedia.org/w/index.php?action=raw&title="
NON_VOTING = {"AQ", "AS", "DC", "GU", "MP", "PR", "VI"}
POPULATION_RANK = {"lv": 0, "rv": 1, "a": 2, "v": 3}

# Stable ids for the web and the app. Candidates get ids from 960000 on, kept by name across runs.
DEM, REP, IND, VACANT, APPROVE, DISAPPROVE = 950001, 950002, 950003, 950004, 950010, 950011
FIXED = {
    DEM: ("Dem.", "Demokraten", "2C6FD1"),
    REP: ("Rep.", "Republikaner", "D8323C"),
    IND: ("Unabh.", "Unabhängige", "8E8E93"),
    VACANT: ("Frei", "Unbesetzt", "C7C7CC"),
    APPROVE: ("Zustimmung", "Zustimmung", "2E9E6B"),
    DISAPPROVE: ("Ablehnung", "Ablehnung", "E07B39"),
}
NOT_A_CANDIDATE = re.compile(r"unsure|undecided|not sure|other|someone else|none|don.t know|refused|no one", re.I)
slug = lambda name: re.sub(r"[^a-z]", "", name.lower())
# Candidate colours stay clear of the party blue and red, so no candidate looks like the other party.
PALETTE = ["1BA3B8", "E0A100", "8E5BD6", "2E9E6B", "C2549D", "E07B39", "6B7A3A", "34495E", "8B5E3C", "7C8B9A"]

# Presidential election 2024, FEC (certified). Popular vote in %, electoral votes.
PRESIDENT_2024 = {
    "Office": "president", "Date": "2024-11-05",
    "Candidates": [
        {"Name": "Donald Trump", "Party": REP, "Pct": 49.8, "Votes": 77302580, "Electoral": 312},
        {"Name": "Kamala Harris", "Party": DEM, "Pct": 48.3, "Votes": 75017613, "Electoral": 226},
    ],
    "Source": "https://www.fec.gov/resources/cms-content/documents/2024presgeresults.pdf",
    "SourceName": "Federal Election Commission",
}
PRESIDENT = {"Name": "Donald Trump", "Party": REP, "Since": "2025-01-20", "Vice": "JD Vance"}


def get(url, timeout=60):
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def next_election(today):
    """General elections are on the Tuesday after the first Monday in November of even years."""
    year = today.year + (today.year % 2)
    while True:
        first = dt.date(year, 11, 1)
        day = first + dt.timedelta(days=(0 - first.weekday()) % 7 + 1)
        if day >= today:
            return day
        year += 2


# MARK: - Polls

def votehub_polls():
    polls, offset = [], 0
    while True:
        page = json.loads(get(f"{VOTEHUB}?limit=500&offset={offset}"))
        polls += page["items"]
        offset += 500
        if offset >= page.get("total", 0) or not page["items"]:
            return polls


def pick(polls, kind, subject, start):
    """One entry per poll (best population), without internal and party-sponsored polls."""
    best = {}
    for p in polls:
        if p.get("poll_type") != kind or p.get("subject") != subject or p.get("internal") or p.get("partisan"):
            continue
        if not p.get("end_date") or p["end_date"] < start or not p.get("answers"):
            continue
        pollster = (p.get("pollster") or "").strip()
        key = (pollster, p.get("start_date"), p["end_date"])
        rank = POPULATION_RANK.get(p.get("population"), 9)
        if key not in best or rank < best[key][0]:
            best[key] = (rank, p)
    return [p for _, p in sorted(best.values(), key=lambda x: (x[1]["end_date"], x[1]["id"]))]


def entry(p, results):
    n = p.get("sample_size")
    try:
        n = int(n) if n else None
    except (TypeError, ValueError):
        n = None
    return {"Date": p["end_date"], "Start": p.get("start_date"), "Pollster": (p.get("pollster") or "").strip(),
            "Sponsors": [s for s in (p.get("sponsors") or []) if s], "N": n, "Population": p.get("population"),
            "Url": p.get("url"), "Results": {str(k): v for k, v in results.items()}}


def choice_map(answers, mapping):
    out = {}
    for a in answers:
        key = mapping.get((a.get("choice") or "").strip().lower())
        if key and a.get("pct") is not None:
            out[key] = out.get(key, 0) + float(a["pct"])
    return out


def build_polls(old, today, ids):
    start = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    polls = votehub_polls()
    out = {}

    approval = [entry(p, r) for p in pick(polls, "approval", "Donald Trump", max(start, PRESIDENT["Since"]))
                if len(r := choice_map(p["answers"], {"approve": APPROVE, "disapprove": DISAPPROVE, "dissaprove": DISAPPROVE})) == 2]
    out["approval"] = {"Title": "Zustimmung zu Präsident Trump", "Polls": approval}

    # Generic ballot of the coming House election, or the last one until the first polls for the next appear.
    cycle = next_election(today).year
    subject = str(cycle) if any(p.get("poll_type") == "generic-ballot" and p.get("subject") == str(cycle) for p in polls) else str(cycle - 2)
    generic = [entry(p, r) for p in pick(polls, "generic-ballot", subject, start)
               if len(r := choice_map(p["answers"], {"dem": DEM, "rep": REP})) == 2]
    out["generic"] = {"Title": f"Generic Ballot {subject}", "Cycle": int(subject), "Polls": generic}

    for key, party in (("primaryD", "Democratic"), ("primaryR", "Republican")):
        year = cycle if cycle % 4 == 0 else cycle + 2
        chosen = pick(polls, "presidential-primary", f"{year} {party}", start)
        recent = (today - dt.timedelta(days=365)).isoformat()
        names, spelled, listed = {}, {}, 0
        for p in chosen:
            listed += p["end_date"] >= recent
            for a in p["answers"]:
                name = (a.get("choice") or "").strip()
                if not name or a.get("pct") is None or NOT_A_CANDIDATE.search(name):
                    continue
                spelled.setdefault(slug(name), name if "-" in name or slug(name) not in spelled else spelled[slug(name)])
                names.setdefault(slug(name), []).append((p["end_date"], float(a["pct"])))
        # Candidates named in at least a fifth of last year's polls with 2 % on average there; the rest is left to
        # "Sonstige/unentschieden". At most ten, so the colours stay apart.
        avg = {}
        for k, v in names.items():
            last = [x for d, x in v if d >= recent]
            if len(last) * 5 >= listed and last and sum(last) / len(last) >= 2:
                avg[k] = sum(last) / len(last)
        keep = sorted(avg, key=lambda k: -avg[k])[:10]
        shorts = [spelled[k].split()[-1] if spelled[k].split()[-1] not in ("Jr.", "Sr.", "III") else " ".join(spelled[k].split()[-2:]) for k in keep]
        series = {}
        for i, k in enumerate(keep):
            name = spelled[k]
            cid = ids.setdefault(f"{party}:{k}", max([959999, *ids.values()]) + 1)
            series[str(cid)] = {"Short": shorts[i] if shorts.count(shorts[i]) == 1 else name, "Name": name, "Color": PALETTE[i]}
        rows = []
        for p in chosen:
            r = {}
            for a in p["answers"]:
                k = slug((a.get("choice") or "").strip())
                if k in keep and a.get("pct") is not None:
                    r[ids[f"{party}:{k}"]] = r.get(ids[f"{party}:{k}"], 0) + float(a["pct"])
            if r:
                rows.append(entry(p, r))
        out[key] = {"Title": f"Vorwahlen {year}: {'Demokraten' if party == 'Democratic' else 'Republikaner'}",
                    "Party": DEM if party == "Democratic" else REP, "Year": year, "Series": series, "Polls": rows}
    for key, value in out.items():
        if not value["Polls"] and old.get(key):
            out[key] = old[key]
    return out


# MARK: - Congress

def house_seats():
    root = ET.fromstring(get(HOUSE_XML))
    counts = {DEM: 0, REP: 0, IND: 0, VACANT: 0}
    for m in root.find("members").findall("member"):
        district = m.findtext("statedistrict") or ""
        if district[:2] in NON_VOTING:
            continue
        party = (m.findtext("member-info/party") or "").strip()
        counts[{"D": DEM, "R": REP}.get(party, IND if party else VACANT)] += 1
    total = sum(counts.values())
    if total != 435:
        raise ValueError(f"House: {total} Sitze statt 435")
    title = root.find("title-info")
    return {"Total": 435, "Majority": 218, "Seats": {str(k): v for k, v in counts.items() if v},
            "Congress": int(title.findtext("congress-num")), "AsOf": root.get("publish-date"),
            "Source": "https://clerk.house.gov/Members", "SourceName": "Clerk of the U.S. House of Representatives"}


def senate_seats():
    root = ET.fromstring(get(SENATE_XML))
    counts = {DEM: 0, REP: 0, IND: 0}
    for m in root.findall("member"):
        party = (m.findtext("party") or "").strip()
        counts[{"D": DEM, "R": REP}.get(party, IND)] += 1
    total = sum(counts.values())
    if not 95 <= total <= 100:
        raise ValueError(f"Senat: {total} Mitglieder")
    if total < 100:
        counts[VACANT] = 100 - total
    return {"Total": 100, "Majority": 51, "Seats": {str(k): v for k, v in counts.items() if v},
            "AsOf": (root.findtext("last_updated") or "")[:10] or None,
            # Both independents (King, Sanders) caucus with the Democrats.
            "Caucus": {"Ind": "Dem"},
            "Source": "https://www.senate.gov/senators/", "SourceName": "United States Senate"}


# MARK: - Last elections (Wikipedia infobox)

def num(text):
    m = re.search(r"[\d.,]+", re.sub(r"<ref.*?(</ref>|/>)|\{\{efn.*?\}\}", "", text or ""))
    return float(m.group(0).replace(",", "")) if m else None


def infobox(title):
    raw = get(WIKI + urllib.parse.quote(title)).decode("utf-8")
    start = raw.find("{{Infobox election")
    if start < 0:
        raise ValueError(f"kein Infobox in {title}")
    depth, i = 0, start
    while i < len(raw):
        if raw.startswith("{{", i): depth += 1; i += 2; continue
        if raw.startswith("}}", i):
            depth -= 1; i += 2
            if not depth: break
            continue
        i += 1
    box, fields = raw[start:i], {}
    for line in box.split("\n|"):
        if "=" in line:
            k, v = line.split("=", 1)
            fields[k.strip().lstrip("|").strip()] = v.strip()
    return fields


def congress_result(chamber, year):
    title = f"{year} United States {'House of Representatives' if chamber == 'house' else 'Senate'} elections"
    f = infobox(title)
    date = dt.datetime.strptime(re.sub(r"<.*", "", f["election_date"]).strip(), "%B %d, %Y").date().isoformat()
    parties = []
    for k in range(1, 8):
        party = f.get(f"party{k}", "")
        if not party:
            continue
        pid = DEM if "Democratic" in party else REP if "Republican" in party else IND if "Independent" in party else None
        if pid is None:
            continue
        seats = num(f.get(f"seats{k}") or f.get(f"seats_after{k}"))
        share = num(f.get(f"percentage{k}"))
        votes = num(f.get(f"popular_vote{k}"))
        if seats is None and share is None:
            continue
        parties.append({"Party": pid, "Seats": int(seats) if seats is not None else None, "Pct": share,
                        "Votes": int(votes) if votes else None,
                        "Won": int(num(f.get(f"2data{k}"))) if chamber == "senate" and num(f.get(f"2data{k}")) is not None else None})
    if not any(p["Party"] == DEM for p in parties) or not any(p["Party"] == REP for p in parties):
        raise ValueError(f"{title}: Parteien nicht gefunden")
    return {"Office": chamber, "Date": date, "Parties": parties,
            "Up": num(f.get("seats_for_election")) if chamber == "senate" else 435,
            "Source": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"),
            "SourceName": "Wikipedia (CC BY-SA 4.0)"}


STATE_CODES = {"Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO",
    "Connecticut": "CT", "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL",
    "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD",
    "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT",
    "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
    "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT",
    "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY"}


def governors():
    """Governors of the 50 states from the Wikipedia list (which cites the National Governors Association)."""
    title = "List of current United States governors"
    raw = get(WIKI + urllib.parse.quote(title)).decode("utf-8")
    table = raw[raw.find("{|"):]
    table = table[:table.find("\n|}")]
    out = {}
    for row in re.split(r"\n\|-[^\n]*", table)[1:]:
        state = re.search(r"\[\[Governor of ([^|\]]+)", row)
        if not state or state.group(1) not in STATE_CODES:
            continue
        name = re.search(r"\{\{sortname\|([^|}]+)\|([^|}]+)", row)
        party = re.search(r"\{\{party color\|([^}]+)\}\}", row)
        if not name:  # plain link instead of {{sortname}}
            link = re.search(r'scope="row"\s*\|\s*\[\[(?:[^|\]]+\|)?([^\]]+)\]\]', row)
            name = link and re.match(r"(.*?)()$", link.group(1).strip())
        start = re.search(r"\{\{dts\|(\d{4})\|(\d{1,2})\|(\d{1,2})", row)
        if not (name and party):
            continue
        p = party.group(1)
        out[STATE_CODES[state.group(1)]] = {
            "Name": f"{name.group(1)} {name.group(2)}".strip(), "State": state.group(1),
            "Party": DEM if "Democratic" in p else REP if "Republican" in p else IND,
            "Since": f"{start.group(1)}-{int(start.group(2)):02d}-{int(start.group(3)):02d}" if start else None}
    if len(out) != 50:
        raise ValueError(f"Gouverneure: {len(out)} statt 50 Bundesstaaten")
    return {"States": out, "Source": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"),
            "SourceName": "Wikipedia (CC BY-SA 4.0), nach der National Governors Association"}


def last_midterm_or_general(today):
    year = today.year - (today.year % 2)
    return year if next_election(dt.date(year, 1, 1)) < today else year - 2


# MARK: - Build

def build(out):
    path = Path(out) / "usa.json"
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    today = dt.date.today()
    ids = dict(old.get("CandidateIDs", {}))
    problems = []
    data = {"Updated": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()}

    def part(name, fn, fallback):
        try:
            return fn()
        except Exception as error:  # a broken source keeps the old values
            problems.append(f"{name}: {error}")
            return fallback

    data["Polls"] = part("Umfragen (VoteHub)", lambda: build_polls(old.get("Polls", {}), today, ids), old.get("Polls", {}))
    data["House"] = part("Repräsentantenhaus (Clerk)", house_seats, old.get("House"))
    data["Senate"] = part("Senat (senate.gov)", senate_seats, old.get("Senate"))
    data["Governors"] = part("Gouverneure (Wikipedia)", governors, old.get("Governors"))
    year = last_midterm_or_general(today)
    previous = {r["Office"]: r for r in old.get("Results", [])}
    data["Results"] = [PRESIDENT_2024,
                       part("Wahl Repräsentantenhaus", lambda: congress_result("house", year), previous.get("house")),
                       part("Wahl Senat", lambda: congress_result("senate", year), previous.get("senate"))]
    data["Results"] = [r for r in data["Results"] if r]
    data["President"] = PRESIDENT
    nxt = next_election(today)
    data["NextElection"] = {"Date": nxt.isoformat(), "President": nxt.year % 4 == 0, "House": 435,
                            # Senate classes rotate every two years: class 3 in 2028, class 1 in 2030, class 2 in 2032.
                            "SenateClass": {0: 2, 1: 3, 2: 1}[(nxt.year - 2026) // 2 % 3]}
    data["Series"] = {str(k): {"Short": s, "Name": n, "Color": c} for k, (s, n, c) in FIXED.items()}
    data["CandidateIDs"] = ids
    data["Sources"] = [
        {"Name": "VoteHub Polling API", "Url": "https://votehub.com/polls/", "License": "CC BY 4.0", "Use": "Umfragen"},
        {"Name": "Clerk of the U.S. House", "Url": "https://clerk.house.gov/Members", "Use": "Sitze Repräsentantenhaus"},
        {"Name": "U.S. Senate", "Url": "https://www.senate.gov/senators/", "Use": "Sitze Senat"},
        {"Name": "Federal Election Commission", "Url": PRESIDENT_2024["Source"], "Use": "Präsidentschaftswahl 2024"},
        {"Name": "Wikipedia", "Url": "https://en.wikipedia.org/", "License": "CC BY-SA 4.0", "Use": "Ergebnisse der Kongresswahl"},
        {"Name": "Wikipedia, List of current United States governors", "Url": "https://en.wikipedia.org/wiki/List_of_current_United_States_governors", "License": "CC BY-SA 4.0", "Use": "Gouverneure"},
        {"Name": "U.S. Census Bureau, Cartographic Boundary Files (us-atlas)", "Url": "https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html", "License": "gemeinfrei", "Use": "Karte der Bundesstaaten"},
    ]
    if problems:
        data["Problems"] = problems
        # Same alert issue as the rest of the feed (convert.py writes data/alerts.md first in the Action).
        alerts = ROOT / "data" / "alerts.md"
        with alerts.open("a", encoding="utf-8") as f:
            f.write("\n".join(["", "### USA (usa.py)", *[f"- {p}" for p in problems], ""]))
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    counts = {k: len(v["Polls"]) for k, v in data["Polls"].items()}
    print(f"usa.json: {counts}; Probleme: {problems or 'keine'}")
    return problems


if __name__ == "__main__":
    try:
        build(sys.argv[1] if len(sys.argv) > 1 else ROOT / "docs")
    except Exception as error:  # the USA part must never break the feed
        print(f"WARNUNG usa.json: {error}", file=sys.stderr)
