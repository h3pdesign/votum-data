"""Party pages of the Votum app → docs/parties.json

- Facts from Wikidata (CC0): founding year, website, social media, member count with its date,
  logo, ideologies and the European party (→ group in the European Parliament). Parties are found
  through their Wikipedia articles: German parties by title below, foreign parties by the English
  titles that wiki.py already keeps in data/wiki_parties.json.
- Bundestag from abgeordnetenwatch.de (CC0): seats per parliamentary group and every recorded
  (roll-call) vote of the current period with the positions of the groups. Votes are linked to the
  legislative procedures of docs/laws.json through the Drucksachen they name.

Only data with a source is written; missing values stay out instead of being guessed.
"""
import datetime as dt
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UA = "VotumData/1.0 (+https://github.com/h3pdesign/votum-data)"
WIKIDATA = "https://www.wikidata.org/w/api.php"
AW = "https://www.abgeordnetenwatch.de/api/v2/"

# Dawum party IDs of the app → German Wikipedia article.
GERMAN = {101: "Christlich Demokratische Union Deutschlands", 102: "Christlich-Soziale Union in Bayern",
          2: "Sozialdemokratische Partei Deutschlands", 3: "Freie Demokratische Partei",
          4: "Bündnis 90/Die Grünen", 5: "Die Linke", 7: "Alternative für Deutschland", 8: "Freie Wähler",
          10: "Südschleswigscher Wählerverband", 18: "Volt Deutschland", 23: "Bündnis Sahra Wagenknecht"}
# Parliamentary groups of the Bundestag (abgeordnetenwatch labels) → Dawum party ID.
FRACTIONS = [(r"^CDU/CSU", 1), (r"^SPD", 2), (r"^AfD", 7), (r"^BÜNDNIS 90|^Grüne", 4), (r"^Die Linke", 5),
             (r"^BSW", 23), (r"^FDP", 3)]
# European parties (English Wikidata labels) → political group in the European Parliament.
EUROPARTIES = [(r"European People's Party", "EVP"), (r"Party of European Socialists", "S&D"),
               (r"Alliance of Liberals and Democrats for Europe|European Democratic Party|Renew", "Renew"),
               (r"European Green Party|European Free Alliance", "Grüne/EFA"),
               (r"European Conservatives and Reformists", "EKR"), (r"Patriots", "PfE"),
               (r"Party of the European Left|European Left Alliance", "Linke"),
               (r"Europe of Sovereign Nations", "ESN")]
SOCIAL = {"P2002": "x", "P2003": "instagram", "P2013": "facebook", "P7085": "tiktok", "P2397": "youtube",
          "P12361": "bluesky"}


def get(url, params=None, timeout=60):
    if params:
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return json.loads(response.read().decode())
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 + attempt * 3)


# ---------------------------------------------------------------- Wikidata

def entities(site, titles):
    """Wikidata items of Wikipedia articles, keyed by the requested title (redirects followed)."""
    api = f"https://{site[:-4]}.wikipedia.org/w/api.php"
    qids = {}
    for start in range(0, len(titles), 40):
        chunk = titles[start:start + 40]
        data = get(api, {"action": "query", "prop": "pageprops", "ppprop": "wikibase_item", "titles": "|".join(chunk),
                         "redirects": 1, "format": "json", "formatversion": 2})
        query = data.get("query", {})
        renamed = {r["from"]: r["to"] for r in query.get("normalized", [])}
        renamed.update({r["from"]: r["to"] for r in query.get("redirects", [])})
        pages = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in query.get("pages", [])}
        for title in chunk:
            target = renamed.get(title, title)
            target = renamed.get(target, target)
            if pages.get(target):
                qids[title] = pages[target]
        time.sleep(0.3)
    found, ids = {}, sorted(set(qids.values()))
    for start in range(0, len(ids), 50):
        data = get(WIKIDATA, {"action": "wbgetentities", "ids": "|".join(ids[start:start + 50]),
                              "props": "claims|sitelinks", "sitefilter": "dewiki|enwiki", "format": "json"})
        for qid, entity in data.get("entities", {}).items():
            found[qid] = entity
        time.sleep(0.5)
    return {title: found[qid] for title, qid in qids.items() if qid in found}


def labels(qids, language):
    out, qids = {}, sorted(set(qids))
    for start in range(0, len(qids), 50):
        data = get(WIKIDATA, {"action": "wbgetentities", "ids": "|".join(qids[start:start + 50]),
                              "props": "labels", "languages": f"{language}|en", "format": "json"})
        for qid, entity in data.get("entities", {}).items():
            names = entity.get("labels", {})
            label = names.get(language) or names.get("en")
            if label:
                out[qid] = label["value"]
        time.sleep(0.3)
    return out


def statements(entity, prop):
    """Current statements: preferred ones if any, else normal ones; ended statements are skipped."""
    claims = [c for c in entity.get("claims", {}).get(prop, []) if c.get("rank") != "deprecated"
              and "P582" not in c.get("qualifiers", {}) and c["mainsnak"].get("datavalue")]
    preferred = [c for c in claims if c.get("rank") == "preferred"]
    return preferred or claims


def value(claim):
    return claim["mainsnak"]["datavalue"]["value"]


def year_of(time_value):
    match = re.match(r"[+-](\d{4})", time_value.get("time", ""))
    return int(match[1]) if match else None


def facts(entity, names, wiki_url):
    out = {"qid": entity["id"], "wiki": wiki_url}
    years = [year_of(value(c)) for c in statements(entity, "P571")]
    if years and years[0]:
        out["founded"] = years[0]
    sites = [value(c) for c in statements(entity, "P856")]
    if sites:
        out["website"] = sites[0]
    social = {name: value(statements(entity, prop)[0]) for prop, name in SOCIAL.items() if statements(entity, prop)}
    if social:
        out["social"] = social
    members = []
    for c in entity.get("claims", {}).get("P2124", []):
        dates = c.get("qualifiers", {}).get("P585", [])
        if c.get("rank") == "deprecated" or not dates or not c["mainsnak"].get("datavalue") \
                or not dates[0].get("datavalue"):
            continue
        year = year_of(dates[0]["datavalue"]["value"])
        if year:
            members.append((year, int(float(value(c)["amount"]))))
    if members:
        year, count = max(members)
        if year >= dt.date.today().year - 5:  # older counts would mislead
            out["members"] = {"count": count, "year": year}
    logos = [value(c) for c in statements(entity, "P154")]
    if logos:
        out["logo"] = ("https://commons.wikimedia.org/wiki/Special:FilePath/"
                       + urllib.parse.quote(logos[0].replace(" ", "_")) + "?width=240")
    ideologies = [names.get(value(c)["id"]) for c in statements(entity, "P1142")]
    ideologies = [i for i in ideologies if i and not re.match(r"Q\d+$", i)][:4]
    if ideologies:
        out["ideologies"] = ideologies
    for c in statements(entity, "P463"):
        name = names.get("en:" + value(c)["id"], "")
        group = next((g for pattern, g in EUROPARTIES if re.search(pattern, name)), None)
        if group:
            out["europarty"] = {"name": name, "group": group}
            break
    return out


COUNTRY_QIDS = {"DE": "Q183", "AT": "Q40", "GB": "Q145", "IT": "Q38", "ES": "Q29", "PL": "Q36", "SE": "Q34",
                "NL": "Q55", "CZ": "Q213", "FI": "Q33", "RO": "Q218", "GR": "Q41", "SK": "Q214", "IE": "Q27",
                "HU": "Q28", "PT": "Q45", "DK": "Q35", "FR": "Q142", "BG": "Q219", "HR": "Q224", "SI": "Q215",
                "LT": "Q37", "LV": "Q211", "EE": "Q191", "LU": "Q32", "BE": "Q31", "MT": "Q233", "CY": "Q229"}
COUNTRY_NAMES = {"GB": ["UK", "United Kingdom"], "IE": ["Ireland"], "DK": ["Denmark"], "SE": ["Sweden"],
                 "FI": ["Finland"], "NL": ["Netherlands"], "BE": ["Belgium"], "LU": ["Luxembourg"],
                 "FR": ["France"], "ES": ["Spain"], "PT": ["Portugal"], "IT": ["Italy"], "AT": ["Austria"],
                 "PL": ["Poland"], "CZ": ["Czech Republic"], "SK": ["Slovakia"], "HU": ["Hungary"],
                 "RO": ["Romania"], "BG": ["Bulgaria"], "GR": ["Greece"], "HR": ["Croatia"], "SI": ["Slovenia"],
                 "LT": ["Lithuania"], "LV": ["Latvia"], "EE": ["Estonia"], "MT": ["Malta"], "CY": ["Cyprus"]}


def in_country(entity, code):
    """Only items of political parties of that country count (no disambiguation pages, no namesakes abroad)."""
    countries = {value(c)["id"] for c in entity.get("claims", {}).get("P17", []) if c["mainsnak"].get("datavalue")}
    return COUNTRY_QIDS[code] in countries


def party_facts():
    config = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))["countries"]
    wiki_parties = json.loads((ROOT / "data" / "wiki_parties.json").read_text(encoding="utf-8"))
    # Candidate articles per party: native name (German Wikipedia mostly uses it), English name, English name
    # with the country in brackets. The first item that belongs to the country wins.
    candidates = {}
    for code in sorted(set(config) | set(wiki_parties)):
        names = {}
        for short, (name, _color) in config.get(code, {}).get("parties", {}).items():
            names.setdefault(short, []).append(("dewiki", name))
        for short, (name, _color) in wiki_parties.get(code, {}).items():
            names.setdefault(short, []).append(("enwiki", name))
        for short, options in names.items():
            english = [n for site, n in options if site == "enwiki"] or [n for site, n in options]
            for name in english:
                options += [("enwiki", name)] + [("enwiki", f"{name} ({country})") for country in COUNTRY_NAMES.get(code, [])]
            candidates[f"{code}:{short}"] = options
    titles = {"dewiki": set(GERMAN.values()), "enwiki": set()}
    for options in candidates.values():
        for site, name in options:
            titles[site].add(name)
    resolved = {site: entities(site, sorted(names)) for site, names in titles.items()}
    refs = set()
    for found in resolved.values():
        for entity in found.values():
            for prop in ("P1142", "P463"):
                refs.update(value(c)["id"] for c in statements(entity, prop))
    names = labels(refs, "de")
    names.update({"en:" + k: v for k, v in labels(refs, "en").items()})

    def wiki_url(entity):
        links = entity.get("sitelinks", {})
        site, prefix = ("dewiki", "de") if "dewiki" in links else ("enwiki", "en")
        title = links.get(site, {}).get("title")
        return f"https://{prefix}.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")) if title else None

    out, missing = {}, []
    try:
        people = leaders()
    except Exception as error:  # leaders are optional; the facts stay
        print("WARNUNG Parteivorsitz:", error)
        people = {}
    for pid, title in GERMAN.items():
        entity = resolved["dewiki"].get(title)
        if entity and in_country(entity, "DE"):
            out[f"DE:{pid}"] = facts(entity, names, wiki_url(entity))
            if pid in people:
                out[f"DE:{pid}"]["people"] = people[pid]
        else:
            missing.append(f"DE:{title}")
    for key, options in candidates.items():
        code = key.split(":", 1)[0]
        entity = next((resolved[site].get(name) for site, name in options
                       if resolved[site].get(name) and in_country(resolved[site][name], code)), None)
        if entity:
            out[key] = facts(entity, names, wiki_url(entity))
        else:
            missing.append(key)
    return out, missing


# ---------------------------------------------------------------- Leaders (German Wikipedia)

DEWIKI = "https://de.wikipedia.org/w/api.php"
ROLES = [(r"(?:Partei|Bundes)?[Vv]orsitzender?|Parteivorsitz|Bundessprecher(?:in)?|Sprecher(?:in)?", "Vorsitz"),
         (r"Generalsekretär(?:in)?", "Generalsekretariat")]


def infobox_fields(wikitext):
    start = wikitext.find("{{Infobox Partei")
    if start < 0:
        return {}
    fields, depth, key, buffer = {}, 0, None, ""
    for line in wikitext[start:].split("\n")[1:]:
        if line.startswith("}}") and depth <= 0:
            break
        match = re.match(r"\|\s*([^=|]+?)\s*=(.*)", line)
        if match and depth <= 0:
            if key:
                fields[key] = buffer
            key, buffer = match[1], match[2]
        else:
            buffer += "\n" + line
        depth += line.count("{{") - line.count("}}")
    if key:
        fields[key] = buffer
    return fields


def people_in(text):
    """Names of a field: links [[Title|Label]] or plain names, split at line breaks; notes left out."""
    text = re.sub(r"<ref[^>]*/>|<ref.*?</ref>|<small>.*?</small>|'{2,}", "", text, flags=re.S)
    out = []
    for part in re.split(r"<br\s*/?>|\n", text):
        if re.search(r"[Ss]tellvertret", part):  # deputies are not the office holder
            continue
        part = re.sub(r"\s*\([^()\]]*\)(?![^\[]*\]\])", "", part)  # notes in brackets, not inside links
        link = re.search(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", part)
        if link:
            out.append(((link[2] or link[1]).strip(), link[1].strip()))
        elif part.strip() and not re.search(r"[{}\[\]=]|kommissarisch|vakant|unbesetzt", part):
            out.append((part.strip(), None))
    return [p for p in out if len(p[0]) > 3]


def portraits(titles):
    """Lead images of the persons' articles (usually a portrait), as Wikimedia thumbnails."""
    titles = [t for t in titles if t]
    out = {}
    for start in range(0, len(titles), 40):
        data = get(DEWIKI, {"action": "query", "prop": "pageimages", "piprop": "thumbnail", "pithumbsize": 240,
                            "titles": "|".join(titles[start:start + 40]), "redirects": 1, "format": "json",
                            "formatversion": 2})
        query = data.get("query", {})
        back = {r["to"]: r["from"] for r in query.get("redirects", []) + query.get("normalized", [])}
        for page in query.get("pages", []):
            thumb = page.get("thumbnail", {}).get("source")
            if thumb:
                out[back.get(page["title"], page["title"])] = thumb
        time.sleep(0.3)
    return out


def leaders():
    """Party leaders and secretaries general from the infoboxes of the German Wikipedia articles."""
    data = get(DEWIKI, {"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                        "titles": "|".join(GERMAN.values()), "redirects": 1, "format": "json", "formatversion": 2})
    query = data.get("query", {})
    renamed = {r["from"]: r["to"] for r in query.get("redirects", []) + query.get("normalized", [])}
    pages = {p["title"]: p for p in query.get("pages", [])}
    out = {}
    for pid, title in GERMAN.items():
        page = pages.get(renamed.get(title, title))
        if not page or not page.get("revisions"):
            continue
        fields = infobox_fields(page["revisions"][0]["slots"]["main"]["content"])
        people = []
        for pattern, role in ROLES:
            for key, text in fields.items():
                if re.fullmatch(pattern, key.strip()):
                    people += [{"role": role, "name": name, "article": article} for name, article in people_in(text)]
                    break
        if people:
            out[pid] = people[:4]
    images = portraits([p["article"] for people in out.values() for p in people])
    for people in out.values():
        for person in people:
            article = person.pop("article")
            if article:
                person["wiki"] = "https://de.wikipedia.org/wiki/" + urllib.parse.quote(article.replace(" ", "_"))
                if article in images:
                    person["image"] = images[article]
    return out


# ---------------------------------------------------------------- Bundestag (abgeordnetenwatch)

def fraction_party(label):
    label = (label or "").replace("­", "")
    return next((pid for pattern, pid in FRACTIONS if re.search(pattern, label)), None)


def drucksachen(text):
    return set(re.findall(r"btd/\d+/\d+/\d+\.pdf", text or ""))


def aw_all(endpoint, params, page=100):
    """All rows of an abgeordnetenwatch list, fetched in pages: one request for 1000 rows ends in a 504.
    The docs leave open whether range_end is a count or an end index, so both are tried; rows are
    deduplicated by id."""
    rows, seen, total = [], set(), None
    while total is None or len(rows) < total:
        new = []
        for end in (page, len(rows) + page):
            res = get(AW + endpoint, {**params, "range_start": len(rows), "range_end": end}, timeout=120)
            total = res.get("meta", {}).get("result", {}).get("total", 0)
            new = [r for r in res["data"] if r["id"] not in seen]
            if new or not len(rows):
                break
        if not new:
            break
        rows += new
        seen.update(r["id"] for r in new)
        time.sleep(0.3)
    return rows


def bundestag(cache):
    periods = get(AW + "parliament-periods", {"parliament": 5, "type": "legislature",
                                               "sort_by": "start_date_period", "sort_direction": "desc", "range_end": 1})
    period = periods["data"][0]
    mandates = aw_all("candidacies-mandates", {"parliament_period": period["id"], "type": "mandate"})
    seats = {}
    for mandate in mandates:
        if mandate.get("end_date"):
            continue
        current = [m for m in mandate.get("fraction_membership") or [] if not m.get("valid_until")]
        pid = fraction_party(current[0]["fraction"]["label"]) if current else None
        if pid:
            seats[str(pid)] = seats.get(str(pid), 0) + 1
    law_docs = {}
    laws_path = ROOT / "docs" / "laws.json"
    if laws_path.exists():
        for parliament in json.loads(laws_path.read_text(encoding="utf-8"))["Parliaments"]:
            if parliament["ID"] != "0":
                continue
            for item in parliament["Items"]:
                for step in item.get("steps", []):
                    for doc in drucksachen(step.get("url")):
                        law_docs.setdefault(doc, item["id"])
    polls = aw_all("polls", {"field_legislature": period["id"]})
    out = []
    for poll in sorted(polls, key=lambda p: (p.get("field_poll_date") or "", p["id"]), reverse=True):
        key = str(poll["id"])
        if key not in cache:
            positions = {}
            for vote in aw_all("votes", {"poll": poll["id"]}):
                pid = fraction_party((vote.get("fraction") or {}).get("label"))
                if pid is None:
                    continue
                entry = positions.setdefault(str(pid), {"yes": 0, "no": 0, "abstain": 0, "absent": 0})
                entry[vote.get("vote") if vote.get("vote") in ("yes", "no", "abstain") else "absent"] += 1
            cache[key] = positions
            time.sleep(0.3)
        text = (poll.get("field_intro") or "") + json.dumps(poll.get("field_related_links") or [])
        law = next((law_docs[d] for d in sorted(drucksachen(text)) if d in law_docs), None)
        url = (poll.get("abgeordnetenwatch_url") or "").replace("//api.abgeordnetenwatch.de", "//www.abgeordnetenwatch.de")
        out.append({"id": poll["id"], "title": poll["label"], "date": poll.get("field_poll_date"),
                    "accepted": poll.get("field_accepted"), "law": law, "url": url, "positions": cache[key]})
    return {"Period": period["label"], "Seats": seats, "Polls": out, "Source": "abgeordnetenwatch.de (CC0)"}


def build(out_dir):
    """Writes parties.json; returns problems for alerts.md. A failing part keeps its last state."""
    path = Path(out_dir) / "parties.json"
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    cache_path = ROOT / "data" / "aw_cache.json"
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}
    problems = []
    result = {"Facts": old.get("Facts", {}), "Bundestag": old.get("Bundestag")}
    try:
        facts_found, missing = party_facts()
        if facts_found:
            result["Facts"] = facts_found
        if missing:
            print("Parteien ohne Wikidata-Eintrag:", ", ".join(missing))
    except Exception as error:
        problems.append(f"Parteien/Wikidata: {error}")
    try:
        result["Bundestag"] = bundestag(cache)
        cache_path.write_text(json.dumps(cache, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    except Exception as error:
        problems.append(f"Parteien/abgeordnetenwatch: {error}")
    content = {k: v for k, v in result.items() if v}
    previous = {k: v for k, v in old.items() if k != "Last_Update"}
    if json.dumps(content, sort_keys=True) != json.dumps(previous, sort_keys=True):
        content["Last_Update"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return problems


if __name__ == "__main__":
    print(build(ROOT / "docs"))
