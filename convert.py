#!/usr/bin/env python3
"""Builds the Votum international feed (DAWUM format + Votum block) from pollster publications.

Each source fetches the pollster's own publication, extracts the vote shares and returns normalized polls.
Polls accumulate in data/polls.json; a failing source never removes data. No Wikipedia data is used.
Usage: python3 convert.py [--out docs] [--offline]
"""
import argparse, datetime as dt, html, json, re, subprocess, sys, tempfile, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UA = "Mozilla/5.0 (compatible; VotumData/1.0; +https://h3pdesign.github.io/votum-data/)"
MONTHS = {**{m: i + 1 for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july",
                                               "august", "september", "october", "november", "december"])},
          **{m: i + 1 for i, m in enumerate(["januari", "februari", "mars", "april", "maj", "juni", "juli",
                                               "augusti", "september", "oktober", "november", "december"])}}


def fetch(url, binary=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en,de;q=0.8"})
    with urllib.request.urlopen(req, timeout=40) as r:
        data = r.read()
    return data if binary else data.decode("utf-8", errors="replace")


def text_of(page):
    page = re.sub(r"<script.*?</script>|<style.*?</style>", "", page, flags=re.S)
    return html.unescape(re.sub(r"<[^>]+>", "\n", page))


def number(s):
    return float(s.replace(",", ".").replace("−", "-"))


# ---------------------------------------------------------------- sources

def gb_yougov():
    """YouGov Westminster voting intention (weekly), discovered via the YouGov RSS feed."""
    rss = fetch("https://yougov.com/en-gb/rss")
    links = sorted(set(re.findall(r"https://yougov\.com/en-gb/articles/\d+-voting-intention-[a-z0-9-]+", rss)))
    polls = []
    for url in links[-6:]:
        t = text_of(fetch(url))
        results = {}
        for name, value in re.findall(r"^\s*([A-Z][A-Za-z ]{1,30}):\s*(\d+(?:\.\d+)?)%", t, flags=re.M):
            results.setdefault(name.strip(), float(value))
        fw = re.search(r"Fieldwork:\s*(\d+)(?:\s*(?:to|-|–)\s*(\d+))?\s+([A-Za-z]+)\s+(\d{4})", t)
        sample = re.search(r"survey of ([\d,]+) adults", t)
        if len(results) < 4 or not fw:
            continue
        month, year = MONTHS[fw.group(3).lower()], int(fw.group(4))
        end = dt.date(year, month, int(fw.group(2) or fw.group(1)))
        polls.append({"country": "GB", "institute": "YouGov", "tasker": "The Times / Sky News", "date": end.isoformat(),
                      "start": dt.date(year, month, int(fw.group(1))).isoformat(), "end": end.isoformat(),
                      "sample": int(sample.group(1).replace(",", "")) if sample else None,
                      "results": results, "source": url})
    return polls


def se_novus():
    """Novus väljarbarometer (monthly PDF linked from novus.se/senaste-valjarbarometern/)."""
    page = fetch("https://novus.se/senaste-valjarbarometern/")
    pdfs = re.findall(r"https://novus\.se/wp-content/uploads/[^\"'\s]+valjarbarometer[^\"'\s]*\.pdf", page)
    if not pdfs:
        return []
    url = sorted(set(pdfs))[-1]
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(fetch(url, binary=True)); f.flush()
        t = subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, text=True, check=True).stdout
    t = re.sub(r"\s+", " ", t)
    results = {name: number(v) for name, v in re.findall(
        r"(Moderaterna|Liberalerna|Centerpartiet|Kristdemokraterna|Socialdemokraterna|Vänsterpartiet|Miljöpartiet|Sverigedemokraterna)"
        r" har ett väljarstöd på (\d+,\d) procent", t)}
    other = re.search(r"rösta på annat parti är (\d+,\d) procent", t)
    if other:
        results["Övriga"] = number(other.group(1))
    period = re.search(r"Fältperiod:\s*(\d+)\s*[–-]\s*(\d+)\s+([a-zåäö]+)\s+(\d{4})", t)
    sample = re.search(r"Antal intervjuer:\s*([\d ]+\d)", t)
    if len(results) < 8 or not period:
        return []
    month, year = MONTHS[period.group(3).lower()], int(period.group(4))
    end = dt.date(year, month, int(period.group(2)))
    return [{"country": "SE", "institute": "Novus", "date": end.isoformat(),
             "start": dt.date(year, month, int(period.group(1))).isoformat(), "end": end.isoformat(),
             "sample": int(sample.group(1).replace(" ", "")) if sample else None, "results": results, "source": url}]


def nl_peilingwijzer():
    """Ipsos I&O and Verian/EenVandaag percentages, as compiled in the Peilingwijzer source table."""
    page = fetch("https://peilingwijzer.tomlouwerse.nl/tabel_brongegevens.html")
    tables = []
    for m in re.finditer(r'<script type="application/json"[^>]*>(.*?)</script>', page, flags=re.S):
        try:
            data = json.loads(m.group(1))["x"]["tag"]["attribs"]["data"]
        except (ValueError, KeyError, TypeError):
            continue
        if isinstance(data, dict) and "Bureau" in data:
            tables.append(data)
    percent = next((t for t in tables if any(isinstance(v, float) for v in t.get("PVV", []))), None)
    if not percent:
        return []
    meta = {"Bureau", "Publicatiedatum", "Start veldwerk", "Eind veldwerk", "Link", "Opmerking"}
    polls = []
    for i, bureau in enumerate(percent["Bureau"]):
        results = {k: float(v[i]) for k, v in percent.items() if k not in meta and v[i] is not None}
        institute = "Verian" if bureau.startswith("Verian") else bureau
        polls.append({"country": "NL", "institute": institute, "tasker": "EenVandaag" if institute == "Verian" else None,
                      "date": percent["Eind veldwerk"][i], "start": percent["Start veldwerk"][i],
                      "end": percent["Eind veldwerk"][i], "sample": None, "results": results,
                      "source": percent["Link"][i]})
    return polls


SOURCES = {"GB/YouGov": gb_yougov, "SE/Novus": se_novus, "NL/Peilingwijzer": nl_peilingwijzer}

# ---------------------------------------------------------------- feed


def load(name, default):
    path = ROOT / "data" / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def save(name, value):
    (ROOT / "data" / name).write_text(json.dumps(value, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")


def poll_key(p):
    return f"{p['country']}|{p['institute']}|{p['date']}"


def normalize(poll, config):
    country = config["countries"][poll["country"]]
    aliases, others = country.get("aliases", {}), set(config["others"])
    results = {}
    for name, value in poll["results"].items():
        key = "0" if name in others else aliases.get(name, name)
        results[key] = round(results.get(key, 0) + value, 2)
    named = sum(v for k, v in results.items() if k != "0")
    if "0" not in results and named < 99.5:
        results["0"] = round(100 - named, 2)
    return {**poll, "results": results}


def validate(poll):
    total = sum(poll["results"].values())
    if not 90 <= total <= 101.5:
        raise ValueError(f"{poll_key(poll)}: Summe {total:.1f} %")
    dt.date.fromisoformat(poll["date"])


def build_feed(polls, config, ids):
    def next_id(table, key, start):
        if key not in ids[table]:
            ids[table][key] = max(ids[table].values(), default=start - 1) + 1
        return ids[table][key]

    for t in ("parties", "institutes", "taskers", "surveys"):
        ids.setdefault(t, {})
    feed = {"Database": {"Last_Update": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                         "License": {"Name": config["license"]}, "Publisher": config["publisher"]},
            "Parliaments": {}, "Institutes": {}, "Taskers": {}, "Parties": {"0": {"Shortcut": "Sonstige", "Name": "Sonstige Parteien"}},
            "Surveys": {}, "Votum": {"Countries": {}, "PartyColors": {}}}
    for code, c in config["countries"].items():
        pid = str(c["parliament"])
        feed["Parliaments"][pid] = {"Shortcut": c["name"], "Name": c["name"], "Election": c["election"]}
        feed["Votum"]["Countries"][pid] = {"Code": code, "Seats": c["seats"], "Threshold": c["threshold"],
                                           "Source": "https://h3pdesign.github.io/votum-data/"}
        for short, (name, color) in c["parties"].items():
            party = str(next_id("parties", f"{code}:{short}", 100000))
            feed["Parties"][party] = {"Shortcut": short, "Name": name}
            feed["Votum"]["PartyColors"][party] = int(color, 16)
    used = set()
    for p in sorted(polls, key=lambda p: (p["date"], poll_key(p))):
        code = p["country"]
        institute = str(next_id("institutes", p["institute"], 20000))
        feed["Institutes"][institute] = {"Name": p["institute"]}
        results = {}
        for short, value in p["results"].items():
            if short == "0":
                results["0"] = value
                continue
            if short not in config["countries"][code]["parties"]:
                key = f"{code}:{short}"
                feed["Parties"][str(next_id("parties", key, 100000))] = {"Shortcut": short, "Name": short}
            results[str(ids["parties"][f"{code}:{short}"])] = value
        sid = str(next_id("surveys", poll_key(p), 500000))
        survey = {"Date": p["date"], "Survey_Period": {"Date_Start": p.get("start") or p["date"], "Date_End": p.get("end") or p["date"]},
                  "Surveyed_Persons": str(p["sample"]) if p.get("sample") else "",
                  "Parliament_ID": str(config["countries"][code]["parliament"]), "Institute_ID": institute, "Results": results}
        if p.get("tasker"):
            tid = str(next_id("taskers", p["tasker"], 30000))
            feed["Taskers"][tid] = {"Name": p["tasker"]}
            survey["Tasker_ID"] = tid
        feed["Surveys"][sid] = survey
        used.add(code)
    feed["Parliaments"] = {k: v for k, v in feed["Parliaments"].items()
                           if feed["Votum"]["Countries"][k]["Code"] in used}
    feed["Votum"]["Countries"] = {k: v for k, v in feed["Votum"]["Countries"].items() if k in feed["Parliaments"]}
    return feed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="docs")
    parser.add_argument("--offline", action="store_true", help="nur gespeicherte Umfragen neu ausgeben")
    args = parser.parse_args()
    config = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))
    store = {poll_key(p): p for p in load("polls.json", [])}
    for p in load("curated.json", []):
        store.setdefault(poll_key(p), p)
    before = json.dumps(store, sort_keys=True)
    failures = []
    if not args.offline:
        for name, source in SOURCES.items():
            try:
                found = [normalize(p, config) for p in source()]
                for p in found:
                    validate(p)
                    store[poll_key(p)] = p
                print(f"{name}: {len(found)} Umfragen")
            except Exception as error:  # a broken source must not break the feed
                failures.append(f"{name}: {error}")
                print(f"WARNUNG {name}: {error}", file=sys.stderr)
    polls = [normalize(p, config) for p in store.values()]
    if not polls:
        sys.exit("Keine Umfragen – Feed bleibt unverändert.")
    changed = json.dumps(store, sort_keys=True) != before
    save("polls.json", sorted(store.values(), key=poll_key))
    ids = load("ids.json", {})
    out = ROOT / args.out
    out.mkdir(exist_ok=True)
    feed_path = out / "international.json"
    if changed or not feed_path.exists():
        feed = build_feed(polls, config, ids)
        save("ids.json", ids)
        feed_path.write_text(json.dumps(feed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        (out / "last_update.txt").write_text(feed["Database"]["Last_Update"] + "\n", encoding="utf-8")
        print(f"Feed geschrieben: {len(feed['Surveys'])} Umfragen, {len(feed['Parliaments'])} Länder")
    else:
        print("Keine neuen Umfragen.")
    if failures and len(failures) == len(SOURCES):
        sys.exit("Alle Quellen fehlgeschlagen: " + "; ".join(failures))


if __name__ == "__main__":
    main()
