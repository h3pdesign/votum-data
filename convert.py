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
                                               "augusti", "september", "oktober", "november", "december"])},
          **{m: i + 1 for i, m in enumerate(["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca",
                                               "sierpnia", "września", "października", "listopada", "grudnia"])},
          **{m: i + 1 for i, m in enumerate(["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
                                               "agosto", "septiembre", "octubre", "noviembre", "diciembre"])}}
STATE = {}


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


def pdf_text(url):
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(fetch(url, binary=True)); f.flush()
        return subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, text=True, check=True).stdout


def try_fetch_pdf(url):
    try:
        return pdf_text(url)
    except Exception:
        return None


def pl_cbos():
    """CBOS Flash „Preferencje partyjne“ (monthly), found by probing the next Flash numbers."""
    year = dt.date.today().year
    state = STATE.setdefault("cbos", {})
    polls = []
    for y in (year - 1, year):
        last = state.get(str(y), 0)
        misses = 0
        n = last + 1
        while misses < 4 and n < last + 30:
            url = f"https://www.cbos.pl/PL/publikacje/flashe/pliki/{y}/fl_{n:03d}_{y}.pdf"
            t = try_fetch_pdf(url)
            if t is None:
                misses += 1; n += 1; continue
            misses = 0
            state[str(y)] = n
            if "Preferencje partyjne" in t[:4000]:
                poll = parse_cbos(t, url)
                if poll:
                    polls.append(poll)
            n += 1
    return polls


def parse_cbos(t, url):
    chart = t.split("Odmowa odpowiedzi")[0]
    raw = {}
    for name, value in re.findall(r"^\s*([A-ZŁŚŻŹĆ][^%\n]{2,60}?)\s{2,}(\d{1,2},\d)%\s*$", chart, flags=re.M):
        raw.setdefault(name.strip(), number(value))
    undecided = raw.pop("Trudno powiedzieć", 0)
    period = re.search(r"w okresie\s+(\d+)\s*(?:([a-ząćęłńóśźż]+)\s*)?[–-]\s*(\d+)\s+([a-ząćęłńóśźż]+)\s+(\d{4})", re.sub(r"\s+", " ", t))
    sample = re.search(r"\(N=(\d[\d ]*)\)", t)
    if len(raw) < 6 or not period:
        return None
    total = sum(raw.values())
    results = {k: round(v * 100 / total, 1) for k, v in raw.items() if v > 0}
    year = int(period.group(5))
    end = dt.date(year, MONTHS[period.group(4)], int(period.group(3)))
    start_month = MONTHS[period.group(2)] if period.group(2) else end.month
    start = dt.date(year if start_month <= end.month else year - 1, start_month, int(period.group(1)))
    return {"country": "PL", "institute": "CBOS", "date": end.isoformat(), "start": start.isoformat(), "end": end.isoformat(),
            "sample": int(sample.group(1).replace(" ", "")) if sample else None, "results": results, "source": url,
            "note": f"ohne {undecided:.1f} % Unentschlossene, auf 100 % umgerechnet"}


def es_cis():
    """CIS barómetro (monthly), „Estimación de voto CIS“ from the study PDF; studies are numbered."""
    state = STATE.setdefault("cis", {"last": 3570})
    polls = []
    last = state["last"]
    for n in range(last + 1, last + 21):
        t = None
        for variant in (f"guest/es{n}marMT_a-pdf", f"guest/es{n}mar_a-pdf", f"cis/es{n}mar_a-pdf"):
            t = try_fetch_pdf(f"https://www.cis.es/documents/d/{variant}")
            if t:
                url = f"https://www.cis.es/documents/d/{variant}"
                break
        if not t:
            continue
        state["last"] = max(state["last"], n)
        upper = t.rfind("ESTIMACIÓN DE VOTO")
        if upper < 0 or "barómetro" not in t[:3000].lower():
            continue
        block = t[upper:].split("Voto Nulo")[0]
        results = {}
        for name, value in re.findall(r"^\s*(\S.*?)[\s*]*\s{2,}[\d,]+\s+±[\d,]+\s+([\d,]+)(?:\s+[\d,]+\s*[–-]\s*[\d,]+)?\s*$",
                                      block, flags=re.M):
            name = name.strip(" *")
            if name != "En blanco":
                results[name] = number(value)
        flat = re.sub(r"\s+", " ", t)
        period = re.search(r"Del (\d+)(?: de ([a-z]+))? al (\d+) de ([a-z]+) de (\d{4})", flat)
        sample = re.search(r"\(N\)\s*\((\d[\d.]*)\)", t[upper:])
        if len(results) < 5 or not period:
            continue
        year = int(period.group(5))
        end = dt.date(year, MONTHS[period.group(4)], int(period.group(3)))
        start = dt.date(year, MONTHS[period.group(2) or period.group(4)], int(period.group(1)))
        polls.append({"country": "ES", "institute": "CIS", "date": end.isoformat(), "start": start.isoformat(), "end": end.isoformat(),
                      "sample": int(sample.group(1).replace(".", "")) if sample else None, "results": results, "source": url})
    return polls


def it_supermedia():
    """Supermedia YouTrend/Agi (weighted average of Italian polls, every two weeks), via the AGI politics feeds."""
    links = set()
    for feed in ("https://www.agi.it/politica/rss", "https://www.agi.it/sitemap_news.xml"):
        try:
            links |= set(re.findall(r"https://www\.agi\.it/politica/news/\d{4}-\d{2}-\d{2}/[a-z0-9-]+-\d+/?", fetch(feed)))
        except Exception:
            pass
    polls = []
    for url in sorted(links):
        if not re.search(r"supermedia|sondagg", url):
            continue
        t = re.sub(r"\s+", " ", text_of(fetch(url)))
        m = re.search(r"Supermedia [Ll]iste\s*:?(.*?)(?:Questa|NB:|\* Non rilevato)", t)
        if not m:
            continue
        results = {name.strip(): number(v) for name, v in
                   re.findall(r"([A-Za-z+/'’ ]{2,30}?)\s+(\d{1,2},\d)\s*\((?:[+\-−]?\d+,\d|=)\)", m.group(1))}
        if len(results) < 6:
            continue
        day = re.search(r"/news/(\d{4}-\d{2}-\d{2})/", url).group(1)
        polls.append({"country": "IT", "institute": "YouTrend (Supermedia)", "tasker": "Agi", "date": day,
                      "start": day, "end": day, "sample": None, "results": results, "source": url})
    return polls


# Only pollsters' own publications (or a source table that links them). The Supermedia of YouTrend/Agi is a
# derived product of a commercial firm and is therefore not used (App Store guideline 5.2.2).
SOURCES = {"GB/YouGov": gb_yougov, "SE/Novus": se_novus, "NL/Peilingwijzer": nl_peilingwijzer,
           "PL/CBOS": pl_cbos, "ES/CIS": es_cis}

# Days after which a country counts as stale (usual publication rhythm plus a buffer).
STALE_DAYS = {"GB": 21, "NL": 45, "SE": 45, "PL": 45, "ES": 50, "IT": 60, "AT": 60}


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
        key = aliases.get(name, name)
        key = "0" if name in others or key in others else key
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
            "Surveys": {}, "Votum": {"Countries": {}, "PartyColors": {}, "SurveySources": {}}}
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
        if p.get("source", "").startswith("https://"):
            feed["Votum"]["SurveySources"][sid] = p["source"]
        used.add(code)
    feed["Parliaments"] = {k: v for k, v in feed["Parliaments"].items()
                           if feed["Votum"]["Countries"][k]["Code"] in used}
    feed["Votum"]["Countries"] = {k: v for k, v in feed["Votum"]["Countries"].items() if k in feed["Parliaments"]}
    return feed


def write_alerts(failures, polls):
    """Writes data/alerts.md; the workflow opens or updates a GitHub issue when it is not empty."""
    today = dt.date.today()
    latest = {}
    for p in polls:
        latest[p["country"]] = max(latest.get(p["country"], ""), p["date"])
    lines = [f"- Quelle fehlgeschlagen: {f}" for f in failures]
    for country, days in STALE_DAYS.items():
        last = latest.get(country)
        age = (today - dt.date.fromisoformat(last)).days if last else None
        if age is None or age > days:
            lines.append(f"- {country}: letzte Umfrage {last or 'keine'} ({age if age is not None else '–'} Tage) – Quelle prüfen"
                         + (" oder data/curated.json ergänzen" if country == "AT" else ""))
    (ROOT / "data" / "alerts.md").write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")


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
    STATE.update(load("state.json", {}))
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
    save("polls.json", sorted(store.values(), key=poll_key))
    save("state.json", STATE)
    write_alerts(failures, polls)
    ids = load("ids.json", {})
    out = ROOT / args.out
    out.mkdir(exist_ok=True)
    feed_path = out / "international.json"
    feed = build_feed(polls, config, ids)
    save("ids.json", ids)
    def content(f):
        return json.dumps({k: v for k, v in f.items() if k != "Database"}, sort_keys=True, ensure_ascii=False)
    old = json.loads(feed_path.read_text(encoding="utf-8")) if feed_path.exists() else None
    if old is None or content(old) != content(feed):
        feed_path.write_text(json.dumps(feed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        (out / "last_update.txt").write_text(feed["Database"]["Last_Update"] + "\n", encoding="utf-8")
        print(f"Feed geschrieben: {len(feed['Surveys'])} Umfragen, {len(feed['Parliaments'])} Länder")
    else:
        print("Feed unverändert.")
    if failures and len(failures) == len(SOURCES):
        sys.exit("Alle Quellen fehlgeschlagen: " + "; ".join(failures))


if __name__ == "__main__":
    main()
