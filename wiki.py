"""Opinion polls from Wikipedia's "Opinion polling for …" tables (English Wikipedia, CC BY-SA 4.0).

Used only for countries without a machine-readable publication of the pollsters themselves.
Every poll keeps its pollster and, where the table cites one, the link to the pollster's or
media's publication; otherwise the Wikipedia article is linked. Party names and colours come
from the table header, so new parties appear without configuration.
"""
import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request
from html.parser import HTMLParser

API = "https://en.wikipedia.org/w/api.php"
UA = "VotumData/1.0 (https://github.com/h3pdesign/votum-data; poll feed for the Votum app)"
MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
STOP = re.compile(r"^(others?|lead|und\.?|undecided|don.?t know|dk|none|blank|gov(t|ernment)?\.?|opp(osition)?\.?|"
                  r".*\bbloc\b.*|majority|abstention|n/a|net|csx|cdx|cx|centre-?left|centre-?right)$", re.I)
FIRM = re.compile(r"^(polling (firm|company|organi[sz]ation)|pollster|firm|institute|agency|poll source)", re.I)
DATE = re.compile(r"(fieldwork|date|conducted|period)", re.I)
SAMPLE = re.compile(r"sample", re.I)
SKIP_COLUMNS = re.compile(r"^(commissioner|client|commissioned|publisher|media|method|mode|area|scope|sample size|margin|responses?|error|moe|turnout|link|source)", re.I)
APPROVAL = re.compile(r"^(y|n|yes|no|\?|approve|approval|disapprove|disapproval|neither|no opinion|favou?rable|unfavou?rable|satisfied|dissatisfied)$", re.I)


def api(**params):
    params.update(format="json", formatversion="2")
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read().decode("utf-8"))


def resolve_title(spec):
    """First existing title of the configured ones, else a search (titles change after each election)."""
    adj, kind = spec["adjective"], spec.get("kind", "election")
    candidates = spec.get("titles", []) + [f"Opinion polling for the next {adj} {kind}", f"Next {adj} {kind}"]
    for title in candidates:
        data = api(action="query", titles=title, redirects=1)
        page = data["query"]["pages"][0]
        if not page.get("missing"):
            m = re.search(r"\b(19|20)\d{2}\b", page["title"])
            if (not m or int(m.group(0)) >= dt.date.today().year) and not page["title"].startswith("Elections in"):
                return page["title"]
    hits = api(action="query", list="search", srlimit=20,
               srsearch=f'intitle:"Opinion polling" {spec["adjective"]} {spec.get("kind", "election")}')["query"]["search"]
    year = dt.date.today().year
    best = None
    for hit in hits:
        t = hit["title"]
        if not (t.startswith("Opinion polling for the") or t.startswith("Next ") or re.match(r"^20\d\d ", t)) or spec["adjective"] not in t:
            continue
        if re.search(r"European|presidential|local|municipal|regional|mayoral|referendum|leadership", t, re.I):
            continue
        m = re.search(r"\b(19|20)\d{2}\b", t)
        if "next" in t or (m and int(m.group(0)) >= year):
            score = 0 if "next" in t else int(m.group(0)) - year
            if best is None or score < best[0]:
                best = (score, t)
    if not best:
        raise ValueError(f"keine Umfrageseite für {spec['adjective']} gefunden (Suche: {', '.join(h['title'] for h in hits[:6]) or 'nichts'})")
    return best[1]


# ---------------------------------------------------------------- tiny DOM

class Node:
    def __init__(self, tag, attrs, parent=None):
        self.tag, self.attrs, self.parent, self.children = tag, dict(attrs), parent, []

    def text(self):
        out = []
        for c in self.children:
            if isinstance(c, str):
                out.append(c)
            elif c.tag in ("sup", "style", "script") and "reference" in c.attrs.get("class", "") or c.tag in ("style", "script"):
                continue
            elif c.tag == "br":
                out.append(" ")
            else:
                out.append(c.text())
        return "".join(out)

    def find_all(self, tag):
        for c in self.children:
            if isinstance(c, Node):
                if c.tag == tag:
                    yield c
                yield from c.find_all(tag)


class Builder(HTMLParser):
    VOID = {"br", "img", "hr", "meta", "link", "input", "wbr", "col", "source"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root", {})
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.cur)
        self.cur.children.append(node)
        if tag not in self.VOID:
            self.cur = node

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(data)


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(s).replace("\xa0", " ")).strip()


def grid(rows):
    """Expands rowspan/colspan into a rectangular list of (node, row_offset) cells."""
    out, pending = [], {}
    for r, tr in enumerate(rows):
        cells = [c for c in tr.children if isinstance(c, Node) and c.tag in ("td", "th")]
        line, col, i = [], 0, 0
        while i < len(cells) or col in pending:
            if col in pending:
                node, left = pending[col]
                line.append(node)
                pending[col] = (node, left - 1)
                if left - 1 == 0:
                    del pending[col]
                col += 1
                continue
            node = cells[i]
            i += 1
            span = int(re.sub(r"\D", "", node.attrs.get("colspan", "1")) or 1)
            rows_ = int(re.sub(r"\D", "", node.attrs.get("rowspan", "1")) or 1)
            for _ in range(span):
                line.append(node)
                if rows_ > 1:
                    pending[col] = (node, rows_ - 1)
                col += 1
        out.append(line)
    return out


def color_of(node):
    m = re.search(r"background(-color)?\s*:\s*#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b", node.attrs.get("style", ""))
    if not m:
        return None
    c = m.group(2)
    return (c if len(c) == 6 else "".join(ch * 2 for ch in c)).upper()


def parse_date(text, context_year=None):
    t = clean(text).lower()
    years = re.findall(r"\b(20\d{2})\b", t)
    months = [(m.start(), MONTHS[m.group(1)[:3]]) for m in re.finditer(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?", t)]
    if not months:
        return None, None
    if not years:
        # Tables grouped by year often omit it in the date ("18–28 Nov"); the section heading carries it.
        year = context_year or dt.date.today().year
        if dt.date(year, months[-1][1], 1) > dt.date.today() + dt.timedelta(days=7):
            year -= 1
        years = [str(year)]
    year, (pos, month) = int(years[-1]), months[-1]
    days = [int(d) for d in re.findall(r"\b(\d{1,2})\b", t[:pos])]
    day = days[-1] if days else 15
    start_year = int(years[0])
    start_month = months[0][1]
    start_days = [int(d) for d in re.findall(r"\b(\d{1,2})\b", t[:months[0][0]])]
    start_day = start_days[0] if start_days else day
    try:
        end = dt.date(year, month, day)
        start = dt.date(start_year if start_month <= month or start_year < year else year - 1, start_month, start_day)
    except ValueError:
        return None, None
    if start > end:
        start = end
    return start.isoformat(), end.isoformat()


def number(text):
    t = clean(text).replace(",", ".")
    m = re.match(r"^[<~≈]?\s*(\d{1,2}(?:\.\d+)?)", t)
    return float(m.group(1)) if m else None


def references(root):
    refs = {}
    for li in root.find_all("li"):
        rid = li.attrs.get("id", "")
        if rid.startswith("cite_note"):
            for a in li.find_all("a"):
                href = a.attrs.get("href", "")
                if href.startswith("http") and "wikipedia.org" not in href and "archive.org" not in href:
                    refs[rid] = href
                    break
    return refs


def cell_ref(node, refs):
    for a in node.find_all("a"):
        href = a.attrs.get("href", "")
        if href.startswith("#cite_note") and href[1:] in refs:
            return refs[href[1:]]
        if href.startswith("http") and "wikipedia.org" not in href:
            return href
    return None


def parse_page(title, code, limit=15):
    data = api(action="parse", page=title, prop="text", redirects=1, disablelimitreport=1)
    b = Builder()
    b.feed(data["parse"]["text"])
    root = b.root
    refs = references(root)
    page_url = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(data["parse"]["title"].replace(" ", "_"))
    groups, meta, seen_tables, joint = {}, {}, [], {}
    table_years, heading_year = {}, None

    def walk(node):
        nonlocal heading_year
        for c in node.children:
            if not isinstance(c, Node):
                continue
            if c.tag in ("h2", "h3", "h4", "h5"):
                m = re.search(r"\b(20\d{2})\b", c.text())
                heading_year = int(m.group(1)) if m else heading_year
            if c.tag == "table":
                cap = next(c.find_all("caption"), None)
                m = re.search(r"\b(20\d{2})\b", cap.text()) if cap else None
                table_years[id(c)] = int(m.group(1)) if m else heading_year
                continue
            walk(c)
    walk(root)
    for table in root.find_all("table"):
        if "wikitable" not in table.attrs.get("class", ""):
            continue
        rows = list(table.find_all("tr"))
        if len(rows) < 3:
            continue
        g = grid(rows)
        header_rows = []
        for line in g:
            if all(c.tag == "th" for c in line) or (not header_rows and any(FIRM.match(clean(c.text())) for c in line)):
                header_rows.append(line)
            else:
                break
        if not header_rows:
            continue
        width = max(len(l) for l in header_rows)
        labels, colors, names = [], [], []
        for col in range(width):
            label, color, name = "", None, None
            for line in reversed(header_rows):
                if col >= len(line):
                    continue
                cell = line[col]
                spans = sum(1 for c in line if c is cell)
                if spans == 1:
                    color = color or color_of(cell)
                text = clean(cell.text())
                link = next((a.attrs["title"] for a in cell.find_all("a")
                              if a.attrs.get("title") and not a.attrs.get("href", "").startswith("#")), None)
                if not link:
                    link = next((i.attrs.get("alt") for i in cell.find_all("img") if i.attrs.get("alt")), None)
                if spans > 1 and (label or name or len(header_rows) > 1 and line is not header_rows[0]):
                    continue  # group header ("Parties") above the individual party cells
                if text or link:
                    label, name = text, link
                    break
            labels.append(label)
            colors.append(color)
            names.append(name)
        seen_tables.append(" / ".join(l for l in labels if l)[:120])
        firm_col = next((i for i, l in enumerate(labels) if FIRM.match(l)), None)
        date_col = next((i for i, l in enumerate(labels) if DATE.search(l) and i != firm_col), None)
        if firm_col is None or date_col is None:
            continue
        sample_col = next((i for i, l in enumerate(labels) if SAMPLE.search(l)), None)
        first = max(c for c in (firm_col, date_col, sample_col) if c is not None) + 1
        party_cols = []
        for col in range(first, width):
            label = labels[col]
            if not label and not colors[col]:
                continue
            if STOP.match(label or ""):
                break
            if SKIP_COLUMNS.match(label or ""):
                continue
            # A colour-only header (logo cell): fall back to the linked party name.
            short = label or re.sub(r"\s*\([^)]*\)$", "", names[col] or "").replace(" logo", "").strip()
            if not short:
                continue
            party_cols.append((col, short))
        if len(party_cols) < 2 or sum(1 for _, short in party_cols if APPROVAL.match(short)) >= 2:
            continue
        signature = tuple(sorted(short for _, short in party_cols))
        sample_row = next((" ; ".join(clean(c.text())[:20] for c in l[:first + 3]) for l in g[len(header_rows):] if len(l) >= width), "–")
        seen_tables[-1] += f" [Zeile: {sample_row}]"
        polls = groups.setdefault(signature, [])
        others_col = next((i for i, l in enumerate(labels) if i >= first and re.match(r"^others?$", l, re.I)), None)
        for col, short in party_cols:
            meta.setdefault(short, [re.sub(r"\s*\([^)]*\)$", "", names[col] or short), colors[col]])
        for line in g[len(header_rows):]:
            if len(line) < width:
                continue
            if any(int(re.sub(r"\D", "", c.attrs.get("colspan", "1")) or 1) > 3 for c in line[first:width]):
                continue  # event rows ("Election called …")
            firm = clean(line[firm_col].text())
            if not firm or re.search(r"election|result", firm, re.I):
                continue
            start, end = parse_date(line[date_col].text(), table_years.get(id(table)))
            if not end:
                continue
            results, seen = {}, set()
            for col, short in party_cols:
                cell = line[col]
                if id(cell) in seen:  # merged cell over several parties (joint list): count once
                    continue
                seen.add(id(cell))
                v = number(cell.text())
                if v is None:
                    continue
                members = [sh for c2, sh in party_cols if line[c2] is cell]
                if len(members) > 1:
                    short = "+".join(members)
                    joint.setdefault(short, members)
                results[short] = round(results.get(short, 0) + v, 2)
            total = sum(results.values())
            if others_col is not None and line[others_col] not in seen:
                total += number(line[others_col].text()) or 0
            if len(results) < 2 or not 50 <= total <= 101.5:
                continue
            if total < 95:  # raw shares including undecided voters: rescale to valid votes
                results = {k: round(v * 100 / total, 2) for k, v in results.items()}
            sample = re.sub(r"\D", "", clean(line[sample_col].text())) if sample_col is not None else ""
            source = cell_ref(line[firm_col], refs) or cell_ref(line[date_col], refs) or page_url
            firm_name = re.sub(r"\s*\[.*?\]", "", firm).split("/")[0].strip()
            tasker = None
            m = re.match(r"^(.*?)\s+(?:for|/)\s+(.+)$", firm)
            if m:
                firm_name, tasker = m.group(1).strip(), m.group(2).strip()
            polls.append({"country": code, "institute": firm_name, "tasker": tasker, "date": end, "start": start,
                          "end": end, "sample": int(sample) if sample.isdigit() and 100 <= int(sample) <= 100000 else None,
                          "results": results, "source": source, "via": "wikipedia", "wiki": page_url})
    groups = {k: v for k, v in groups.items() if v}
    if not groups:
        raise ValueError(f"{title}: keine Umfragetabelle erkannt (Tabellenköpfe: {' | '.join(seen_tables[:4]) or 'keine'})")
    # The vote-intention table is the one with the most recent poll; tables of earlier years share its header.
    newest = max(p["date"] for ps in groups.values() for p in ps)
    cutoff = (dt.date.fromisoformat(newest) - dt.timedelta(days=90)).isoformat()
    best = max(groups.values(), key=lambda ps: (sum(p["date"] >= cutoff for p in ps), max(p["date"] for p in ps)))
    polls = best
    latest = {}
    for p in sorted(polls, key=lambda p: p["date"]):
        latest[f"{p['institute']}|{p['date']}"] = p
    polls = sorted(latest.values(), key=lambda p: p["date"])[-limit:]
    alone = {}
    for p in polls:
        for sh, v in p["results"].items():
            alone[sh] = alone.get(sh, 0) + v
    for short, members in joint.items():
        lead = max(members, key=lambda m: alone.get(m, 0))
        names_ = [meta.get(m, [m, None])[0] for m in members]
        meta[short] = [" + ".join(names_), meta.get(lead, [None, None])[1]]
    used = {s for p in polls for s in p["results"]}
    return polls, {s: v for s, v in meta.items() if s in used}, page_url


def fetch_country(code, spec, limit=15):
    title = resolve_title(spec)
    polls, meta, url = parse_page(title, code, limit)
    return polls, meta, url


if __name__ == "__main__":
    import sys
    cfg = json.load(open("config.json", encoding="utf-8"))
    for code in sys.argv[1:] or [c for c, v in cfg["countries"].items() if v.get("wiki")]:
        spec = cfg["countries"][code]["wiki"]
        try:
            polls, meta, url = fetch_country(code, spec)
            print(f"== {code} {url} ({len(polls)} Umfragen)")
            print("   Parteien:", json.dumps(meta, ensure_ascii=False))
            for p in polls[-3:]:
                print("  ", p["date"], p["institute"], p["tasker"], p["sample"], json.dumps(p["results"], ensure_ascii=False), p["source"][:90])
        except Exception as error:
            print(f"== {code} FEHLER: {error}")
