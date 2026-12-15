#!/usr/bin/env python3
"""Mirror of the DAWUM polls for the web version (docs/germany.json).

The web version loads this same-origin copy first and then tries api.dawum.de directly, so it still works
when the browser may not read the DAWUM API. Keeps the last three years of surveys, same format as DAWUM.
Data: DAWUM (dawum.de), ODC Open Database License.
Usage: python3 germany.py [docs]
"""
import datetime as dt, json, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UA = "Mozilla/5.0 (compatible; VotumData/1.0; +https://h3pdesign.github.io/votum-data/)"
KEEP_DAYS = 3 * 365


def build(out):
    request = urllib.request.Request("https://api.dawum.de/", headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=60) as response:
        data = json.load(response)
    start = (dt.date.today() - dt.timedelta(days=KEEP_DAYS)).isoformat()
    surveys = {k: v for k, v in data["Surveys"].items() if v.get("Date", "") >= start}
    if not surveys:
        raise ValueError("keine Umfragen")
    mirror = {k: data[k] for k in ("Database", "Parliaments", "Institutes", "Taskers", "Methods", "Parties") if k in data}
    mirror["Surveys"] = surveys
    path = Path(out) / "germany.json"
    old = path.read_text(encoding="utf-8") if path.exists() else ""
    text = json.dumps(mirror, ensure_ascii=False, separators=(",", ":"))
    if text != old:
        path.write_text(text, encoding="utf-8")
    print(f"germany.json: {len(surveys)} Umfragen seit {start}")


if __name__ == "__main__":
    try:
        build(sys.argv[1] if len(sys.argv) > 1 else ROOT / "docs")
    except Exception as error:  # the web mirror must never break the feed
        print(f"WARNUNG germany.json: {error}", file=sys.stderr)
