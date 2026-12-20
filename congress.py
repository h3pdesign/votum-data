#!/usr/bin/env python3
"""US Congress for the law feed: public laws of the current Congress, added to docs/laws.json.

Source: Congress.gov API of the Library of Congress (api.congress.gov), public domain; needs a free
api.data.gov key in CONGRESS_API_KEY (repository secret). Runs after convert.py (which writes laws.json)
and adds the parliament "US-Kongress" (ID 950000) in the same item shape as Bundestag and Landtage.
Details (policy area, sponsor) are fetched once per law and kept in data/congress.json.
Without a key or when the API fails, the last stored list is used, so the feed never loses the US laws.
Usage: python3 congress.py [docs]
"""
import datetime as dt, json, os, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
API = "https://api.congress.gov/v3"
UA = "Mozilla/5.0 (compatible; VotumData/1.0; +https://h3pdesign.github.io/votum-data/)"
PARLIAMENT_ID = "950000"
CACHE = ROOT / "data" / "congress.json"
MAX_DETAILS = int(os.environ.get("CONGRESS_MAX_DETAILS", 300))  # detail calls per run (key allows 5,000 an hour)
CHAMBER = {"House": "Repräsentantenhaus", "Senate": "Senat"}
BILL_PATH = {"HR": "house-bill", "S": "senate-bill", "HJRES": "house-joint-resolution", "SJRES": "senate-joint-resolution"}


def get(path, key, **params):
    query = "&".join(f"{k}={v}" for k, v in {"format": "json", "api_key": key, **params}.items())
    request = urllib.request.Request(f"{API}{path}?{query}", headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def current_congress(today):
    """The 119th Congress began on 3 January 2025; a new one begins on 3 January of every odd year."""
    start = today.year if today.year % 2 else today.year - 1
    if today < dt.date(start, 1, 3):
        start -= 2
    return 119 + (start - 2025) // 2


def fetch(key, cache):
    congress = current_congress(dt.date.today())
    bills, offset = [], 0
    while True:
        page = get(f"/law/{congress}", key, limit=250, offset=offset)
        bills += page.get("bills", [])
        offset += 250
        if offset >= page.get("pagination", {}).get("count", 0) or not page.get("bills"):
            break
    details = cache.setdefault("details", {})
    calls = 0
    items = []
    for b in bills:
        bid = f"US:{b['congress']}-{b['type'].lower()}{b['number']}"
        law = next((l["number"] for l in b.get("laws", []) if l.get("type") == "Public Law"), None)
        if not law:
            continue
        if bid not in details and calls < MAX_DETAILS:
            calls += 1
            try:
                d = get(f"/bill/{b['congress']}/{b['type'].lower()}/{b['number']}", key)["bill"]
                details[bid] = {"area": (d.get("policyArea") or {}).get("name"),
                                "sponsor": ((d.get("sponsors") or [{}])[0]).get("fullName"),
                                "introduced": d.get("introducedDate"), "url": d.get("legislationUrl")}
            except Exception:
                pass
        d = details.get(bid, {})
        date = (b.get("latestAction") or {}).get("actionDate")
        items.append({
            "id": bid, "title": b.get("title", ""), "status": f"Public Law {law}", "group": "verkuendet",
            "initiative": [CHAMBER.get(b.get("originChamber"), b.get("originChamber", ""))] + ([d["sponsor"]] if d.get("sponsor") else []),
            "areas": [d["area"]] if d.get("area") else [], "date": d.get("introduced") or date, "enacted": date,
            "updated": (b.get("updateDate") or "")[:10] or date,
            "promulgation": f"Public Law {law}",
            # Public laws passed both chambers and were signed (or a veto was overridden); roll calls are not in the API.
            "vote": {"result": "Annahme in Repräsentantenhaus und Senat" + ("" if "veto" in (b.get("latestAction") or {}).get("text", "").lower() else ", vom Präsidenten unterzeichnet"),
                     "date": date, "tally": None},
            "url": d.get("url") or f"https://www.congress.gov/bill/{b['congress']}th-congress/{BILL_PATH.get(b['type'], 'house-bill')}/{b['number']}",
            "steps": [s for s in [
                {"body": CHAMBER.get(b.get("originChamber"), ""), "date": d.get("introduced"), "title": "Eingebracht"} if d.get("introduced") else None,
                {"body": "Präsident", "date": date, "title": (b.get("latestAction") or {}).get("text", "")},
            ] if s],
        })
    items.sort(key=lambda x: x["enacted"] or "", reverse=True)
    return {"ID": PARLIAMENT_ID, "Name": "US-Kongress", "Period": congress,
            "Source": "Library of Congress – Congress.gov API (api.congress.gov), gemeinfrei", "Items": items}


def build(out):
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    key = os.environ.get("CONGRESS_API_KEY", "").strip()
    problem = None
    parliament = cache.get("parliament")
    if key:
        try:
            parliament = fetch(key, cache)
            cache["parliament"] = parliament
            CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
        except Exception as error:
            problem = f"US-Kongress (congress.gov): {error}"
    else:
        problem = "US-Kongress: CONGRESS_API_KEY fehlt"
    if parliament:
        path = Path(out) / "laws.json"
        data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"Parliaments": []}
        data["Parliaments"] = [p for p in data["Parliaments"] if str(p.get("ID")) != PARLIAMENT_ID] + [parliament]
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"laws.json: US-Kongress {len(parliament['Items'])} Gesetze")
    if problem:
        print(f"WARNUNG {problem}", file=sys.stderr)
        with (ROOT / "data" / "alerts.md").open("a", encoding="utf-8") as f:
            f.write(f"\n### US-Kongress (congress.py)\n- {problem}\n")


if __name__ == "__main__":
    try:
        build(sys.argv[1] if len(sys.argv) > 1 else ROOT / "docs")
    except Exception as error:  # must never break the feed
        print(f"WARNUNG congress.py: {error}", file=sys.stderr)
