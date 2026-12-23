/* Votum – Web-Version.
   Dieselben Regeln wie die App (Sources/Core): gewichteter Wahltrend, Sainte-Laguë mit Sperrklausel,
   Koalitionen mit Mehrheitsprüfung. Daten: DAWUM (ODbL) und der votum-data-Feed. */
"use strict";

// MARK: - Constants (StaticCatalog.swift, Stand Dezember 2026)

const P = { others: 0, union: 1, spd: 2, fdp: 3, greens: 4, left: 5, afd: 7, fw: 8, ssw: 10, volt: 18, bsw: 23, cdu: 101, csu: 102 };
const BUNDESTAG = 0, EUROPE = 17;
const canonical = id => (id === P.cdu || id === P.csu ? P.union : id);

const DE = {
  0: { name: "Bundestag", seats: 630, threshold: 5, gov: [1, 2] },
  17: { name: "Europaparlament", seats: 96, threshold: 0, gov: null },
  15: { name: "Schleswig-Holstein", code: "SH", seats: 69, threshold: 5, gov: [1, 4] },
  8: { name: "Mecklenburg-Vorpommern", code: "MV", seats: 71, threshold: 5, gov: [2, 5, 4] },
  5: { name: "Bremen", code: "HB", seats: 87, threshold: 5, gov: [2, 4, 5] },
  6: { name: "Hamburg", code: "HH", seats: 121, threshold: 5, gov: [2, 4] },
  3: { name: "Berlin", code: "BE", seats: 130, threshold: 5, gov: [1, 2], note: "Geschäftsführend; nach der Wahl im September 2026 verhandeln Linke, Grüne und SPD." },
  4: { name: "Brandenburg", code: "BB", seats: 88, threshold: 5, gov: [2, 1] },
  10: { name: "Nordrhein-Westfalen", code: "NW", seats: 181, threshold: 5, gov: [1, 4] },
  9: { name: "Niedersachsen", code: "NI", seats: 135, threshold: 5, gov: [2, 4] },
  14: { name: "Sachsen-Anhalt", code: "ST", seats: 83, threshold: 5, gov: [7], note: "Minderheitsregierung seit Dezember 2026." },
  13: { name: "Sachsen", code: "SN", seats: 120, threshold: 5, gov: [1, 2], note: "Minderheitsregierung." },
  11: { name: "Rheinland-Pfalz", code: "RP", seats: 101, threshold: 5, gov: [1, 2] },
  7: { name: "Hessen", code: "HE", seats: 110, threshold: 5, gov: [1, 2] },
  16: { name: "Thüringen", code: "TH", seats: 88, threshold: 5, gov: [1, 29, 2], note: "Minderheitsregierung aus CDU, Thüringen.Gerecht (ehem. BSW) und SPD." },
  12: { name: "Saarland", code: "SL", seats: 51, threshold: 5, gov: [2] },
  1: { name: "Baden-Württemberg", code: "BW", seats: 120, threshold: 5, gov: [4, 1] },
  2: { name: "Bayern", code: "BY", seats: 180, threshold: 5, gov: [102, 8] },
};
const STATE_IDS = Object.keys(DE).map(Number).filter(id => DE[id].code).sort((a, b) => DE[a].name.localeCompare(DE[b].name, "de"));

const DE_COLORS = { 102: 0x0570C9, 2: 0xE3000F, 3: 0xF5D000, 4: 0x46962B, 5: 0xBE3075, 7: 0x009EE0, 8: 0xF7A800, 14: 0xF7A800,
  10: 0x003C8F, 18: 0x562883, 23: 0x7D254F, 6: 0xFF8800, 11: 0x78C8F0, 12: 0xFF6400, 13: 0xB5152B, 15: 0x006E60, 25: 0x0A3B6B, 29: 0xE5007D, 0: 0x8E8E93 };
const FALLBACK = [0x6B7280, 0x7C8B9A, 0x8B7E74, 0x6F8F7A, 0x857A9C];

const NICKNAMES = [
  [[1, 2], "Schwarz-Rot"], [[1, 4], "Schwarz-Grün"], [[2, 4], "Rot-Grün"], [[1, 3], "Schwarz-Gelb"], [[2, 3], "Sozialliberal"],
  [[2, 4, 3], "Ampel"], [[1, 4, 3], "Jamaika"], [[1, 2, 4], "Kenia"], [[1, 2, 3], "Deutschland"], [[2, 4, 5], "Rot-Rot-Grün"],
  [[2, 5], "Rot-Rot"], [[1, 23, 2], "Brombeere"], [[1, 8], "Schwarz-Orange"], [[1, 7], "Schwarz-Blau"],
];
const SPECTRUM = ["Linksaußen", "Links", "Mitte-links", "Mitte", "Mitte-rechts", "Rechts", "Rechtsaußen"];
const EU_GROUPS = {
  Theleft: ["Linke", "Die Linke im EP", 0x8B1A3B, -2], SD: ["S&D", "Sozialdemokraten", 0xE3000F, -1],
  GREENSEFA: ["Grüne/EFA", "Grüne / Freie Europäische Allianz", 0x57B45F, -1], Renew: ["Renew", "Renew Europe", 0xFFD700, 0],
  EPP: ["EVP", "Europäische Volkspartei", 0x3399FF, 1], ECR: ["EKR", "Europäische Konservative und Reformer", 0x0054A5, 2],
  PfE: ["PfE", "Patrioten für Europa", 0x2A1B5C, 2], ESN: ["ESN", "Europa der Souveränen Nationen", 0x0E3E5E, 3],
  NI: ["Fraktionslos", "Fraktionslose & Sonstige", 0x9A9A9A, 9],
};

// MARK: - Data

const D = {
  parliaments: {}, parties: {}, institutes: {}, taskers: {}, methods: {}, colors: {}, countries: {}, sources: {},
  results: [], elections: [], profiles: {}, feedProfiles: {}, maps: null, eu: null,
  surveysDE: [], surveysINTL: [], byParl: new Map(), latest: [], stand: { de: null, intl: null, live: false },
};
const cache = new Map();

// MARK: - Language (de is the source; en/fr/es/da like the app, see i18n.js)

const LANG_KEY = "votum.lang", LANGS = { de: "Deutsch", en: "English", fr: "Français", es: "Español", da: "Dansk" };
const LOCALES = { de: "de-DE", en: "en-GB", fr: "fr-FR", es: "es-ES", da: "da-DK" };
let LANG = "de", LOCALE = "de-DE";
/** Translates a German UI string; {0}, {1} … are filled with the arguments. */
function t(de, ...args) {
  let out = (LANG !== "de" && window.I18N?.[LANG]?.[de]) || de;
  args.forEach((v, i) => { out = out.split(`{${i}}`).join(v); });
  return out;
}
const COUNTRY_LANG = { DE: "de", AT: "de", CH: "de", LI: "de", FR: "fr", MC: "fr", ES: "es", DK: "da", GB: "en", UK: "en", IE: "en", MT: "en" };
/** Home country's language; for a country without a translation the browser's region decides (like the app), else English. */
function langForCountry(code) {
  if (COUNTRY_LANG[code]) return COUNTRY_LANG[code];
  const region = (navigator.languages || [navigator.language]).map(l => (l || "").split("-")[1]?.toUpperCase()).find(r => COUNTRY_LANG[r]);
  return COUNTRY_LANG[region] || "en";
}
function applyLanguage() {
  const pick = localStorage.getItem(LANG_KEY);
  LANG = LANGS[pick] ? pick : langForCountry(parliamentCode(homeParl()));
  LOCALE = LOCALES[LANG];
  document.documentElement.lang = LANG;
  const tabs = { feed: "Feed", inland: null, ausland: "Ausland", usa: "USA", analysen: "Analysen", freiheit: "Freiheit", unterstuetzen: "Unterstützen", info: "Mehr" };
  document.querySelectorAll("#tabs a").forEach(a => { const k = a.dataset.tab; a.querySelector("span").textContent = k === "inland" ? homeLabel() : t(tabs[k]); });
  document.querySelector(".brand small").textContent = t("Web-Version");
  document.querySelector(".skip").textContent = t("Zum Inhalt");
  document.getElementById("themeBtn").setAttribute("aria-label", t("Darstellung wechseln"));
}

const DAY = 86400000;
const dayNum = s => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / DAY); };
const today = (() => { const n = new Date(); return Math.round(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY); })();
const fmtDate = (t, opts = { day: "numeric", month: "short", year: "numeric" }) => new Date(t * DAY).toLocaleDateString(LOCALE, { timeZone: "UTC", ...opts });
const pct = (v, digits = 1) => v.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function ingest(json, intl) {
  for (const [id, p] of Object.entries(json.Parliaments || {})) D.parliaments[id] = { id: +id, short: p.Shortcut, name: p.Name, election: p.Election };
  for (const [id, p] of Object.entries(json.Parties || {})) if (!(id === "0" && D.parties[0])) D.parties[id] = { id: +id, short: p.Shortcut, name: p.Name };
  for (const [id, p] of Object.entries(json.Institutes || {})) D.institutes[id] = p.Name;
  for (const [id, p] of Object.entries(json.Taskers || {})) D.taskers[id] = p.Name;
  for (const [id, p] of Object.entries(json.Methods || {})) D.methods[id] = p.Name;
  const start = today - 3 * 365 - 120;
  const list = [];
  for (const [id, s] of Object.entries(json.Surveys || {})) {
    const t = dayNum(s.Date);
    if (t < start) continue;
    const results = Object.entries(s.Results).map(([pid, v]) => ({ id: +pid, pct: +v })).filter(r => r.pct > 0);
    list.push({ id: +id, t, start: s.Survey_Period?.Date_Start, end: s.Survey_Period?.Date_End, n: parseInt(s.Surveyed_Persons, 10) || null,
      parl: +s.Parliament_ID, inst: +s.Institute_ID, tasker: s.Tasker_ID, method: s.Method_ID, results });
  }
  if (intl) D.surveysINTL = list; else D.surveysDE = list;
  index();
}

function index() {
  D.byParl = new Map();
  for (const s of [...D.surveysDE, ...D.surveysINTL]) {
    if (!D.byParl.has(s.parl)) D.byParl.set(s.parl, []);
    D.byParl.get(s.parl).push(s);
  }
  for (const list of D.byParl.values()) list.sort((a, b) => a.t - b.t || a.id - b.id);
  D.latest = [...D.surveysDE, ...D.surveysINTL].sort((a, b) => b.t - a.t || b.id - a.id);
  cache.clear();
}

function ingestVotum(v) {
  D.countries = v.Countries || {};
  for (const [id, hex] of Object.entries(v.PartyColors || {})) D.colors[id] = hex;
  D.sources = v.SurveySources || {};
  D.results = (v.Results || []).map(r => ({ parl: +r.Parliament_ID, t: dayNum(r.Date), source: r.Source, note: r.Note || r.note,
    shares: Object.entries(r.Results).map(([id, p]) => ({ id: +id, pct: +p })).sort((a, b) => b.pct - a.pct) }));
  // The feed only carries state and foreign results; the Bundestag result is built in, as in the app.
  if (!D.results.some(r => r.parl === BUNDESTAG)) D.results.push({ parl: BUNDESTAG, t: dayNum("2025-02-23"),
    source: "https://www.bundeswahlleiterin.de/bundestagswahlen/2025/ergebnisse/bund-99.html",
    shares: [[P.union, 28.6], [P.afd, 20.8], [P.spd, 16.4], [P.greens, 11.6], [P.left, 8.8], [P.bsw, 5.0], [P.fdp, 4.3]].map(([id, pct]) => ({ id, pct })) });
  D.elections = (v.Elections || []).map(e => ({ parl: +e.Parliament_ID, t: dayNum(e.Date), precision: e.Precision, name: e.Name }));
  D.feedProfiles = v.PartyProfiles || {};
}

// MARK: - Names and colours

const isGerman = id => id < 1000;
function parliamentName(id) {
  if (id === BUNDESTAG || id === EUROPE) return t(DE[id].name);
  if (DE[id]) return DE[id].name;
  const code = D.countries[id]?.Code;
  if (code && LANG !== "de") { try { const n = new Intl.DisplayNames([LOCALE], { type: "region" }).of(code === "UK" ? "GB" : code === "EL" ? "GR" : code); if (n && n !== code) return n; } catch (e) {} }
  return D.parliaments[id]?.name || `${t("Parlament")} ${id}`;
}
function parliamentCode(id) { return DE[id]?.code || D.countries[id]?.Code || (id === BUNDESTAG ? "DE" : id === EUROPE ? "EU" : ""); }
function rulesFor(id) {
  if (DE[id]) return { seats: DE[id].seats, threshold: DE[id].threshold, gov: DE[id].gov, note: DE[id].note && t(DE[id].note) };
  const c = D.countries[id] || {};
  return { seats: c.Seats || 0, threshold: c.Threshold || 0, gov: c.Government || null, note: c.GovernmentNote };
}
function shortName(id) {
  if (id === P.union) return "Union";
  if (id === P.others) return t("Sonst.");
  if (id === P.left) return "Linke";
  if (id === P.fw) return "FW";
  return D.parties[id]?.short || "?";
}
function colorHex(id) {
  if (id === P.union || id === P.cdu) return null;
  if (DE_COLORS[id] != null) return DE_COLORS[id];
  if (D.colors[id] != null) return D.colors[id];
  return FALLBACK[Math.abs(id) % FALLBACK.length];
}
function color(id) { const h = colorHex(id); return h == null ? "var(--union)" : "#" + h.toString(16).padStart(6, "0"); }
function textOn(id) {
  const h = colorHex(id);
  if (h == null) return "var(--bg)";
  const r = (h >> 16) & 255, g = (h >> 8) & 255, b = h & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? "#111" : "#fff";
}
function countryOfParty(id) {
  for (const s of D.surveysINTL) if (s.results.some(r => r.id === id)) return D.countries[s.parl]?.Code;
  return null;
}
function profile(id) {
  if (id < 100000 && D.profiles[id]) return D.profiles[id];
  const cc = countryOfParty(id), short = D.parties[id]?.short;
  return (cc && short && (D.profiles[`${cc}:${short}`] || D.feedProfiles[`${cc}:${short}`])) || null;
}
/** Publisher rules of the app (PartyProfiles.swift). */
function spectrumStep(pr) {
  if (!pr || pr.p == null) return null;
  let s = pr.p;
  if (Math.abs(s) === 3 && pr.t !== true) s = Math.sign(s) * 2;
  if (s > 0) s -= 1;
  return s;
}
function leftRight(id) { const pr = profile(id); return pr?.c ?? (pr?.p != null ? 5 + pr.p * 1.5 : 5.5); }
function nickname(ids) {
  const key = [...new Set(ids.map(canonical))].sort().join(",");
  const n = NICKNAMES.find(([p]) => [...p].sort().join(",") === key)?.[1];
  return n ? t(n) : null;
}

// MARK: - Rules (TrendEngine, SeatCalculator, CoalitionCalculator, MomentumAnalyzer)

function upperBound(list, t) { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t <= t) lo = m + 1; else hi = m; } return lo; }
function normalized(shares) {
  const total = shares.reduce((s, x) => s + Math.max(0, x.pct), 0);
  if (!total) return [];
  return shares.filter(x => x.pct > 0).map(x => ({ id: x.id, pct: x.pct / total * 100 }))
    .sort((a, b) => ((a.id === P.others) - (b.id === P.others)) || b.pct - a.pct);
}
/** Poll of polls: latest poll per institute in the window, weighted by age and sample size (and optional institute weights).
    Each party is averaged only over the polls that list it, so institutes that fold a party (e.g. BSW at Forsa)
    into "Sonstige" don't pull it down; Sonstige is the remainder to 100. */
function trend(surveys, asOf, windowDays = 45, halfLife = 14, weights = null) {
  const end = upperBound(surveys, asOf);
  if (!end) return [];
  const latest = new Map();
  for (let i = end - 1; i >= 0 && surveys[i].t >= asOf - windowDays; i--) if (!latest.has(surveys[i].inst)) latest.set(surveys[i].inst, surveys[i]);
  if (!latest.size) return normalized(surveys[end - 1].results);
  const sums = new Map(), totals = new Map();
  for (const s of latest.values()) {
    const w = Math.pow(0.5, Math.max(0, asOf - s.t) / halfLife) * Math.sqrt(Math.max(s.n || 1000, 300) / 1000) * (weights?.get(s.inst) ?? 1);
    for (const r of s.results) if (r.id !== P.others) { sums.set(r.id, (sums.get(r.id) || 0) + r.pct * w); totals.set(r.id, (totals.get(r.id) || 0) + w); }
  }
  const parties = [...sums].filter(([id]) => totals.get(id) > 0).map(([id, v]) => ({ id, pct: v / totals.get(id) }));
  return normalized([...parties, { id: P.others, pct: Math.max(0, 100 - parties.reduce((t, p) => t + p.pct, 0)) }]);
}
function allocate(shares, seats, threshold) {
  const eligible = shares.filter(s => s.id !== P.others && s.pct > 0 && (s.pct >= threshold || s.id === P.ssw));
  if (!seats || !eligible.length) return [];
  const counts = new Map(eligible.map(s => [s.id, 0]));
  for (let k = 0; k < seats; k++) {
    let best = null, bq = -1;
    for (const s of eligible) {
      const q = s.pct / (counts.get(s.id) + 0.5);
      if (q > bq || (q === bq && (s.pct > best.pct || (s.pct === best.pct && s.id < best.id)))) { best = s; bq = q; }
    }
    counts.set(best.id, counts.get(best.id) + 1);
  }
  return [...counts].filter(([, n]) => n > 0).map(([id, n]) => ({ id, seats: n })).sort((a, b) => b.seats - a.seats || a.id - b.id);
}
function coalitions(alloc, maxSize = 4) {
  const parties = alloc.filter(a => a.seats > 0), total = parties.reduce((s, a) => s + a.seats, 0), out = [];
  for (let mask = 1; mask < (1 << parties.length); mask++) {
    const members = parties.filter((_, i) => mask & (1 << i));
    if (members.length > maxSize) continue;
    const seats = members.reduce((s, a) => s + a.seats, 0);
    if (seats * 2 <= total) continue;
    out.push({ ids: members.map(m => m.id), seats, total, minimal: members.every(m => (seats - m.seats) * 2 <= total) });
  }
  return out.sort((a, b) => (b.minimal - a.minimal) || a.ids.length - b.ids.length || b.seats - a.seats);
}
function government(gov, alloc) {
  const members = new Set(gov.map(canonical)), total = alloc.reduce((s, a) => s + a.seats, 0);
  const seats = alloc.filter(a => members.has(canonical(a.id))).reduce((s, a) => s + a.seats, 0);
  return { ids: gov, seats, total };
}
function trendHistory(surveys, from, to, step = 7) {
  const pts = [];
  for (let t = from; t < to; t += step) { const s = trend(surveys, t); if (s.length) pts.push({ t, shares: s }); }
  const last = trend(surveys, to); if (last.length) pts.push({ t: to, shares: last });
  return pts;
}

function analytics(parl) {
  if (cache.has(parl)) return cache.get(parl);
  const surveys = D.byParl.get(parl) || [];
  if (!surveys.length) { cache.set(parl, null); return null; }
  const rules = rulesFor(parl);
  const now = today;
  const tr = trend(surveys, now), b30 = trend(surveys, now - 30), b90 = trend(surveys, now - 90);
  const m30 = new Map(b30.map(s => [s.id, s.pct])), m90 = new Map(b90.map(s => [s.id, s.pct]));
  const momentum = tr.filter(s => s.id !== P.others).map(s => ({ id: s.id, pct: s.pct, d30: m30.has(s.id) ? s.pct - m30.get(s.id) : 0, d90: m90.has(s.id) ? s.pct - m90.get(s.id) : 0 }));
  const cands = momentum.flatMap(m => [{ id: m.id, delta: m.d30, days: 30 }, { id: m.id, delta: m.d90, days: 90 }]);
  const rising = cands.filter(c => c.delta >= 0.3).sort((a, b) => b.delta - a.delta)[0] || null;
  const falling = cands.filter(c => c.delta <= -0.3 && c.id !== rising?.id).sort((a, b) => a.delta - b.delta)[0] || null;
  const seats = allocate(tr, rules.seats, rules.threshold);
  const a = {
    parl, surveys, rules, trend: tr, previous: b30, momentum, rising, falling, seats,
    totalSeats: seats.reduce((s, x) => s + x.seats, 0), coalitions: coalitions(seats),
    government: rules.gov && seats.length ? government(rules.gov, seats) : null,
    latest: surveys[surveys.length - 1].t, stale: surveys[surveys.length - 1].t < now - 120,
  };
  a.leader = tr.find(s => s.id !== P.others) || null;
  a.change = id => { if (a.stale) return null; const o = b30.find(s => s.id === id), n = tr.find(s => s.id === id); return o && n ? n.pct - o.pct : null; };
  Object.defineProperty(a, "history", { get() { return this._h ??= trendHistory(surveys, Math.max(surveys[0].t, now - 3 * 365), now); } });
  cache.set(parl, a);
  return a;
}

function instituteStats(parl) {
  const key = "inst:" + parl;
  if (cache.has(key)) return cache.get(key);
  const surveys = D.byParl.get(parl) || [], groups = new Map();
  for (const s of surveys) {
    if (s.t < today - 365) continue;
    const ref = trend(surveys, s.t);
    const g = groups.get(s.inst) || { inst: s.inst, n: 0, last: 0, abs: 0, absN: 0, sums: new Map(), counts: new Map() };
    g.n++; g.last = Math.max(g.last, s.t);
    for (const r of ref) {
      if (r.id === P.others) continue;
      const d = (s.results.find(x => x.id === r.id)?.pct || 0) - r.pct;
      g.sums.set(r.id, (g.sums.get(r.id) || 0) + d); g.counts.set(r.id, (g.counts.get(r.id) || 0) + 1);
      g.abs += Math.abs(d); g.absN++;
    }
    groups.set(s.inst, g);
  }
  const out = [...groups.values()].filter(g => g.absN).map(g => ({
    inst: g.inst, n: g.n, last: g.last, mad: g.abs / g.absN,
    effects: [...g.sums].map(([id, v]) => ({ id, pct: v / g.counts.get(id) })),
  })).sort((a, b) => b.n - a.n);
  cache.set(key, out);
  return out;
}

// MARK: - Components

const ICON = {
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M5 20V11M10 20V5M15 20v-8M20 20V8"/></svg>',
  seats: '<svg viewBox="0 0 24 24"><path d="M3 18a9 9 0 0 1 18 0"/><path d="M7 18a5 5 0 0 1 10 0"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-3-5.2"/></svg>',
  line: '<svg viewBox="0 0 24 24"><path d="M3 17l5-6 4 3 8-9"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z"/></svg>',
  ballot: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M8 9V4h8v5M9 14h6"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>',
  trend: '<svg viewBox="0 0 24 24"><path d="M4 16l5-5 4 4 7-7M15 8h5v5"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/></svg>',
  cup: '<svg viewBox="0 0 24 24"><path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2.5M11 3.5v2.5M14 3.5v2.5"/></svg>',
};
const cardTitle = (icon, title, trail = "") => `<h2 class="card-title">${ICON[icon] || ""}<span>${title}</span>${trail ? `<span class="trail">${trail}</span>` : ""}</h2>`;

/** Method or source note: folded away, one click to read. */
const note = (text, label = t("Methode")) => `<details class="note"><summary>${label}</summary><p>${text}</p></details>`;
/** Long pages show one section at a time. Each section has its own address (base/id), the first one is the page itself.
    `list` holds [id, label, html()]; only the chosen section is built. "Alles" (base/alles) shows all of them below each other. */
function sections(base, list, wanted) {
  const all = ["alles", t("Alles"), () => list.map(x => `<h2 class="section-head">${x[1]}</h2><div class="grid">${x[2]()}</div>`).join("")];
  const bar = [list[0], all, ...list.slice(1)], current = bar.find(x => x[0] === wanted) || list[0];
  return `<nav class="sections" aria-label="${t("Bereiche")}">${bar.map((x, i) => `<a href="${base}${i ? "/" + x[0] : ""}"${x === current ? ' aria-current="page"' : ""}>${x[1]}</a>`).join("")}</nav>
    ${current === all ? all[2]() : `<div class="grid">${current[2]()}</div>`}`;
}

function delta(v) {
  if (v == null) return `<span class="delta flat">–</span>`;
  const r = Math.round(v * 10) / 10;
  const cls = r > 0 ? "up" : r < 0 ? "down" : "flat";
  const sym = r > 0 ? "↗" : r < 0 ? "↘" : "=";
  return `<span class="delta ${cls}" aria-label="${r > 0 ? "+" : r < 0 ? "−" : ""}${pct(Math.abs(r))} ${t("Prozentpunkte")}">${sym} ${pct(Math.abs(r))}</span>`;
}
const partyLink = id => (id === P.others ? null : `#/partei/${id}`);

/** Last official result of a parliament. */
const lastResult = parl => D.results.filter(r => r.parl === parl).sort((x, y) => y.t - x.t)[0];
/** The last result, if today's trend can be compared with it: current trend with polls since the election. */
const comparableResult = a => { const r = lastResult(a.parl); return r && !a.stale && a.latest >= r.t ? r : null; };
/** Share of a party in a result, CDU and CSU counted as one; null when the result does not list it. */
function resultShare(result, id) {
  if (!result || id === P.others) return null;
  const m = result.shares.filter(s => canonical(s.id) === canonical(id));
  return m.length ? m.reduce((t, s) => t + s.pct, 0) : null;
}
/** Whether the trend bars are compared with the last election (shade and values; off unless switched on). */
let showOverlay = false;
try { showOverlay = localStorage.getItem("votum.electionOverlay") === "1"; } catch (e) {}
/** Shade for the election result inside a bar: darker, or lighter on very dark party colours. */
function barShade(id) {
  const h = colorHex(id);
  if (h == null) return "var(--union-shade)";
  return 0.299 * ((h >> 16) & 255) + 0.587 * ((h >> 8) & 255) + 0.114 * (h & 255) < 70 ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.28)";
}

function trendBars(a, max = window.innerWidth < 520 ? 7 : 9) {
  const election = comparableResult(a), shares = a.trend.slice(0, max);
  const top = Math.max(...shares.map(s => Math.max(s.pct, (showOverlay ? resultShare(election, s.id) : null) ?? 0)), 1);
  const cols = shares.map(s => {
    const h = Math.max(2, s.pct / top * 100);
    const others = s.id === P.others;
    const was = showOverlay ? resultShare(election, s.id) : null;
    const gov = !others && a.rules.gov?.some(g => g === s.id || canonical(g) === canonical(s.id));
    const link = partyLink(s.id), bar = `<i style="height:${h}%;background:${color(s.id)};${others ? "opacity:.45" : ""}">${was != null && was <= s.pct ? `<u style="height:${was / s.pct * 100}%;background:${barShade(s.id)}"></u>` : ""}${gov ? '<b class="gov-dot"></b>' : ""}</i>`
      + (was > s.pct ? `<s style="height:${was / top * 100}%;background:${color(s.id)}"></s>` : "");
    const title = esc(D.parties[s.id]?.name || shortName(s.id)) + (gov ? ` (${t("Regierung")})` : "");
    return link ? `<a class="bar" href="${link}" title="${title}: ${pct(s.pct)} %">${bar}</a>` : `<div class="bar" title="${title}">${bar}</div>`;
  }).join("");
  const labels = shares.map(s => {
    const link = partyLink(s.id);
    const inner = `<b>${esc(shortName(s.id))}</b><span>${pct(s.pct)}</span>${s.id === P.others ? '<span class="delta flat">&nbsp;</span>' : delta(a.change(s.id))}${showOverlay && election && s.id !== P.others ? electionValue(resultShare(election, s.id), s.pct) : ""}`;
    return link ? `<a href="${link}">${inner}</a>` : `<div class="faint">${inner}</div>`;
  }).join("");
  return `<div class="bars" role="img" aria-label="${t("Wahltrend")} ${esc(parliamentName(a.parl))}: ${shares.map(s => `${shortName(s.id)} ${pct(s.pct)} %`).join(", ")}">${cols}</div><div class="bar-labels">${labels}</div>${election ? `<div class="overlay-note"><button type="button" class="link-btn" data-overlay aria-pressed="${showOverlay}">${t(showOverlay ? "Vergleich ausblenden" : "Mit letzter Wahl vergleichen")}</button>${showOverlay ? `<div class="tiny faint"><p>${t("Werte unter der Linie: Ergebnis der letzten Wahl ({0}) und Veränderung des Trends seitdem.", fmtDate(election.t))}</p><p class="key"><i class="gain"></i>${t("Dunkler Teil im Balken: Ergebnis der letzten Wahl, darüber der Zugewinn. Sehr dunkle Farben sind dort heller.")}</p><p class="key"><i class="loss"></i>${t("Blasser Teil über dem Balken: Verlust seit der letzten Wahl.")}</p></div>` : ""}</div>` : ""}`;
}

/** Share at the last election and the trend's distance to it, below the line in the bar labels. */
const electionValue = (was, now) => `<em title="${t("Letzte Wahl")}">${was == null ? "–" : pct(was)}</em>${was == null ? "" : delta(now - was)}`;

function stack(shares) {
  return `<div class="stack">${shares.map(s => `<i style="width:${s.pct}%;background:${color(s.id)}${s.id === P.others ? ";opacity:.4" : ""}"></i>`).join("")}</div>`;
}
function legend(shares, n = 6) {
  return `<div class="legend">${shares.filter(s => s.id !== P.others).slice(0, n).map(s => `<span><i class="dot" style="background:${color(s.id)}"></i>${esc(shortName(s.id))} <span class="faint num">${pct(s.pct, s.pct >= 10 ? 0 : 1)}</span></span>`).join("")}</div>`;
}

function govStatus(a) {
  if (!a.government) return a.rules.note ? `<div class="status na"><span class="ico">i</span><span><small>${esc(a.rules.note)}</small></span></div>` : "";
  const g = a.government, ok = g.seats * 2 > g.total;
  const names = [...new Set(g.ids.map(id => shortName(canonical(id) === P.union && DE[a.parl] && a.parl !== 2 ? P.union : id)))].join(", ");
  return `<div class="status ${ok ? "ok" : "no"}"><span class="ico">${ok ? "✓" : "✕"}</span><span><b>${ok ? t("Regierung hätte eine Mehrheit") : t("Regierung hätte keine Mehrheit")}</b>
    <small>${t("{0} erreichen im Trend {1} % der Sitze.", esc(names), pct(g.total ? g.seats / g.total * 100 : 0))}${a.rules.note ? " " + esc(a.rules.note) : ""}</small></span></div>`;
}

function trendCard(a, { title, open = true } = {}) {
  const stand = t("Stand {0}", fmtDate(a.latest));
  return `<section class="card glass span-2 trend-card">
    ${cardTitle("chart", title || t("Wahltrend") + " " + esc(parliamentName(a.parl)), a.stale ? t("historisch") : "")}
    ${trendBars(a)}
    ${govStatus(a)}
    <div class="card-foot"><span class="tiny faint">${stand} · ${t("{0} Umfragen im Trend", a.surveys.filter(s => s.t >= today - 45).length || a.surveys.length)}${a.rules.gov?.length ? ` · <i class="gov-key"></i> ${t("Regierungspartei")}` : ""}</span>
    ${open ? `<a class="btn" href="#/p/${a.parl}">${t("Öffnen")}</a>` : ""}</div>
  </section>`;
}

function moversCard(a) {
  const row = (m, up) => m ? `<a class="mover row" href="${partyLink(m.id)}"><span class="ico ${up ? "up" : "down"}">${up ? "↗" : "↘"}</span>
    <span class="grow"><b>${up ? t("Im Aufwind") : t("Im Abwärtstrend")}: <span class="pill" style="background:${color(m.id)};color:${textOn(m.id)}">${esc(shortName(m.id))}</span></b><br>
    <small class="muted">${t("{0} Punkte in {1} Tagen", (m.delta > 0 ? "+" : "−") + pct(Math.abs(m.delta)), m.days)}</small></span><span class="chev">›</span></a>` : "";
  const body = row(a.rising, true) + row(a.falling, false);
  return `<section class="card glass">${cardTitle("trend", t("Parteien im Trend"))}<div class="rows">${body || `<p class="muted small">${t("Keine nennenswerten Veränderungen in den letzten 90 Tagen.")}</p>`}</div></section>`;
}

function hemicycle(alloc, total, label = t("Sitze")) {
  if (!alloc.length) return "";
  const order = [...alloc].sort((x, y) => leftRight(x.id) - leftRight(y.id));
  const R = Math.max(2, Math.min(14, Math.round(Math.sqrt(total) / 2.1))), r0 = 0.38;
  const radii = Array.from({ length: R }, (_, i) => r0 + (1 - r0) * i / (R - 1));
  const sumR = radii.reduce((s, r) => s + r, 0);
  let counts = radii.map(r => Math.max(1, Math.round(total * r / sumR)));
  let diff = total - counts.reduce((s, c) => s + c, 0);
  for (let i = R - 1; diff !== 0; i = (i - 1 + R) % R) { counts[i] += Math.sign(diff); diff -= Math.sign(diff); }
  const pts = [];
  radii.forEach((r, i) => { const n = counts[i]; for (let j = 0; j < n; j++) { const th = n === 1 ? Math.PI / 2 : Math.PI * (1 - j / (n - 1)); pts.push({ th, x: r * Math.cos(th), y: r * Math.sin(th), i }); } });
  pts.sort((p, q) => q.th - p.th || p.i - q.i);
  const gap = (1 - r0) / (R - 1), dot = Math.min(gap * 0.42, Math.PI * r0 / Math.max(1, counts[0] - 1) * 0.42);
  let k = 0, circles = "";
  for (const a of order) for (let s = 0; s < a.seats; s++, k++) {
    const p = pts[k];
    circles += `<circle cx="${(p.x * 200 + 210).toFixed(1)}" cy="${(210 - p.y * 200).toFixed(1)}" r="${(dot * 200).toFixed(2)}" fill="${color(a.id)}"/>`;
  }
  return `<svg class="hemi" viewBox="0 0 420 220" role="img" aria-label="${t("Sitzverteilung")}: ${order.map(a => `${shortName(a.id)} ${a.seats}`).join(", ")}">${circles}
    <text class="hemi-center" x="210" y="196" text-anchor="middle">${total}</text><text class="hemi-sub" x="210" y="214" text-anchor="middle">${label}</text></svg>`;
}

function seatsCard(a) {
  if (!a.seats.length) {
    return `<section class="card glass">${cardTitle("seats", t("Sitzverteilung"))}<p class="muted small">${t("Für dieses Parlament rechnet Votum keine Sitzverteilung: Das Wahlsystem lässt sich nicht aus landesweiten Anteilen ableiten (z. B. Mehrheitswahl in Wahlkreisen).")}</p></section>`;
  }
  const lr = [...a.seats].sort((x, y) => leftRight(x.id) - leftRight(y.id));
  return `<section class="card glass">${cardTitle("seats", t("Sitzverteilung"), t("Mehrheit ab {0}", Math.floor(a.totalSeats / 2) + 1))}
    ${hemicycle(a.seats, a.totalSeats)}
    <div class="legend" style="justify-content:center">${lr.map(s => `<span><i class="dot" style="background:${color(s.id)}"></i>${esc(shortName(s.id))} <b class="num">${s.seats}</b></span>`).join("")}</div>
    ${note(`${a.rules.threshold ? t("Sainte-Laguë/Schepers mit {0}-%-Hürde, {1} reguläre Sitze, ohne Überhang- und Ausgleichsmandate.", pct(a.rules.threshold, 0), a.rules.seats) : t("Sainte-Laguë/Schepers ohne Sperrklausel, {0} reguläre Sitze, ohne Überhang- und Ausgleichsmandate.", a.rules.seats)}`)}
  </section>`;
}

// MARK: - Forecast (ElectionForecast.swift / ForecastCard.swift)

/** Days before a German election from which the forecast shows. `?forecastDays=n` previews it earlier, like the app's debug flag. */
const FORECAST_DAYS = Number(new URLSearchParams(location.search).get("forecastDays")) || 60;
function imminentElection(parl) {
  if (!(DE[parl]?.code || parl === BUNDESTAG)) return null;
  const e = D.elections.filter(x => x.parl === parl && x.precision === "day" && x.t >= today).sort((x, y) => x.t - y.t)[0];
  return e && e.t <= today + FORECAST_DAYS ? e : null;
}
/** SplitMix64 with the app's seed and Box–Muller, so web and app draw the same numbers. */
function seededGenerator(seed = 2026n) {
  const M = (1n << 64n) - 1n;
  let state = seed === 0n ? 0x9E3779B97F4A7C15n : seed;
  const next = () => {
    state = (state + 0x9E3779B97F4A7C15n) & M;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M;
    return z ^ (z >> 31n);
  };
  const uniform = () => Number(next() >> 11n) * 2 ** -53;
  return { uniform, normal() { const u1 = Math.max(uniform(), 5e-324), u2 = uniform(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); } };
}
const forecastSigma = share => Math.min(2.6, 0.55 + 0.075 * share);
const horizonFactor = days => Math.sqrt(1 + Math.max(0, days) / 45);
/** AccuracyAnalyzer: per institute, mean absolute error of its last survey ≤ 21 days before each official result. */
function instituteAccuracy(windowDays = 21, minimumShare = 3) {
  if (cache.has("accuracy")) return cache.get("accuracy");
  const errors = new Map();
  for (const r of D.results) {
    if (!isGerman(r.parl)) continue; // foreign institutes would mix into the score of the German ones
    const surveys = D.byParl.get(r.parl);
    if (!surveys) continue;
    const latest = new Map();
    for (const s of surveys) if (s.t >= r.t - windowDays && s.t < r.t && !(latest.get(s.inst)?.t >= s.t)) latest.set(s.inst, s);
    const relevant = r.shares.filter(x => x.id !== P.others && x.pct >= minimumShare);
    for (const [inst, s] of latest) {
      const polled = new Map();
      for (const x of s.results) polled.set(canonical(x.id), (polled.get(canonical(x.id)) || 0) + x.pct);
      const dev = relevant.filter(x => polled.has(canonical(x.id))).map(x => Math.abs(polled.get(canonical(x.id)) - x.pct));
      if (dev.length < 3) continue;
      if (!errors.has(inst)) errors.set(inst, []);
      errors.get(inst).push(dev.reduce((a, b) => a + b, 0) / dev.length);
    }
  }
  const out = [...errors].map(([inst, e]) => ({ inst, elections: e.length, mae: e.reduce((a, b) => a + b, 0) / e.length })).sort((a, b) => a.mae - b.mae);
  cache.set("accuracy", out);
  return out;
}
/** Trend weight per institute: median error / own error, limited to 0.67…1.5; only institutes with ≥ 2 measured elections. */
function accuracyWeights(accuracy, minimumElections = 2) {
  const measured = accuracy.filter(a => a.elections >= minimumElections && a.mae > 0);
  if (!measured.length) return new Map();
  const e = measured.map(a => a.mae).sort((x, y) => x - y), m = e.length;
  const median = m % 2 ? e[(m - 1) / 2] : (e[m / 2 - 1] + e[m / 2]) / 2;
  return new Map(measured.map(a => [a.inst, Math.min(1.5, Math.max(0.67, median / a.mae))]));
}
/** Errors are compositional: the sum of all errors is taken back from every party (incl. others) in proportion to its share. */
function electionForecast(trendShares, seats, threshold, gov, days = 0, simulations = 2000) {
  const parties = trendShares.filter(s => s.id !== P.others && s.pct > 0);
  if (!parties.length || !seats) return null;
  const others = Math.max(0, 100 - parties.reduce((t, p) => t + p.pct, 0));
  const horizon = horizonFactor(days);
  const g = seededGenerator();
  const samples = new Map(), seatSamples = new Map(), passes = new Map(), wins = new Map();
  let govWins = 0;
  const rel = parties.slice(0, 7).map(p => p.id), cands = [];
  for (let i = 0; i < rel.length; i++) for (let j = i + 1; j < rel.length; j++) {
    cands.push([rel[i], rel[j]]);
    for (let k = j + 1; k < rel.length; k++) cands.push([rel[i], rel[j], rel[k]]);
  }
  const govSet = gov ? new Set(gov.map(canonical)) : null;
  for (let n = 0; n < simulations; n++) {
    const errs = parties.map(p => g.normal() * forecastSigma(p.pct) * horizon), sum = errs.reduce((t, e) => t + e, 0);
    let draw = parties.map((p, i) => ({ id: p.id, pct: Math.max(0, p.pct + errs[i] - p.pct / 100 * sum) }));
    const total = draw.reduce((t, d) => t + d.pct, 0) + Math.max(0, others - others / 100 * sum);
    draw = draw.map(d => ({ id: d.id, pct: d.pct / total * 100 }));
    const alloc = allocate(draw, seats, threshold), by = new Map(alloc.map(a => [a.id, a.seats]));
    const allocated = alloc.reduce((t, a) => t + a.seats, 0);
    for (const d of draw) {
      if (!samples.has(d.id)) { samples.set(d.id, []); seatSamples.set(d.id, []); }
      samples.get(d.id).push(d.pct); seatSamples.get(d.id).push(by.get(d.id) || 0);
      if (d.pct >= threshold) passes.set(d.id, (passes.get(d.id) || 0) + 1);
    }
    for (const c of cands) if (c.reduce((t, id) => t + (by.get(id) || 0), 0) * 2 > allocated) { const k = c.join(","); wins.set(k, (wins.get(k) || 0) + 1); }
    if (govSet && alloc.filter(a => govSet.has(canonical(a.id))).reduce((t, a) => t + a.seats, 0) * 2 > allocated) govWins++;
  }
  const q = (arr, x) => arr.length ? arr[Math.min(arr.length - 1, Math.floor((arr.length - 1) * x))] : 0;
  const forecasts = parties.map(p => {
    const v = [...samples.get(p.id)].sort((a, b) => a - b), sv = [...seatSamples.get(p.id)].sort((a, b) => a - b);
    return { id: p.id, share: p.pct, low: q(v, .05), high: q(v, .95), threshold: (passes.get(p.id) || 0) / simulations, seatsLow: q(sv, .05), seatsMedian: q(sv, .5), seatsHigh: q(sv, .95) };
  }).sort((a, b) => b.share - a.share);
  let chances = [...wins].map(([k, w]) => ({ ids: k.split(",").map(Number), p: w / simulations })).filter(c => c.p >= 0.05)
    .sort((a, b) => b.p - a.p || a.ids.length - b.ids.length);
  const likely = chances.filter(c => c.p >= 0.5).map(c => c.ids);
  chances = chances.filter(c => !likely.some(l => l.length < c.ids.length && l.every(id => c.ids.includes(id))));
  return { parties: forecasts, coalitions: chances.slice(0, 5), gov: govSet ? govWins / simulations : null, simulations, seats };
}
function forecastCard(a, named = false) {
  const e = a && imminentElection(a.parl);
  if (!e || a.stale) return "";
  const key = "fc:" + a.parl, days = e.t - today;
  if (!cache.has(key)) {
    const weighted = trend(a.surveys, today, 45, 14, accuracyWeights(instituteAccuracy()));
    cache.set(key, electionForecast(weighted.length ? weighted : a.trend, a.rules.seats, a.rules.threshold, a.rules.gov, days));
  }
  const f = cache.get(key);
  if (!f) return "";
  const prob = v => (v >= 0.99 ? "> 99 %" : v <= 0.01 ? "< 1 %" : `${Math.round(v * 100)} %`);
  const max = Math.max(1, ...f.parties.map(p => p.high));
  const rows = f.parties.slice(0, 8).map(p => `<div class="fc-row">
      <div class="fc-head"><i class="dot" style="background:${color(p.id)}"></i><b>${esc(shortName(p.id))}</b><span class="grow"></span><b class="num">${pct(p.share)} %</b><span class="num faint small">(${pct(p.low)}–${pct(p.high)})</span></div>
      <div class="fc-track"><i style="left:${p.low / max * 100}%;width:${Math.max(1, (p.high - p.low) / max * 100)}%;background:${color(p.id)}"></i><b style="left:${p.share / max * 100}%;background:${color(p.id)}"></b></div>
      <div class="fc-foot tiny faint"><span>${p.threshold < 0.99 ? t("Einzug: {0}", prob(p.threshold)) : ""}</span><span class="num">${p.seatsLow === p.seatsHigh ? t("{0} Sitze", p.seatsMedian) : t("{0} Sitze ({1}–{2})", p.seatsMedian, p.seatsLow, p.seatsHigh)}</span></div></div>`).join("");
  const coal = f.coalitions.length ? `<div class="label" style="margin:14px 0 6px">${t("Wahrscheinliche Mehrheiten")}</div>${f.coalitions.map(c => `<div class="fc-coal"><span>${c.ids.map(id => `<i class="dot" style="background:${color(id)}"></i>`).join("")}</span><span class="grow">${c.ids.map(id => esc(shortName(id))).join(" + ")}</span><b class="num">${prob(c.p)}</b></div>`).join("")}` : "";
  return `<section class="card glass" data-grow="list">${cardTitle("target", t("Prognose zur Wahl"), named ? esc(parliamentName(a.parl)) : "")}
    <p class="small muted" style="margin:0 0 12px"><b>${t("Wahl am {0}", fmtDate(e.t, { day: "numeric", month: "long", year: "numeric" }))} · ${t("in {0} Tagen", days)}</b></p>
    <div class="fc">${rows}</div>
    ${f.gov != null ? `<div class="status na" style="margin-top:14px"><span class="ico">⌂</span><span><b>${t("Mehrheit der bisherigen Regierung: {0}", prob(f.gov))}</b></span></div>` : ""}
    ${coal}
    ${note(`${t("Methode: Wahltrend mit Instituten gewichtet nach ihrer Treffsicherheit bei früheren Wahlen, Spannen aus dem typischen Fehler der letzten Umfragen (90 %-Intervall), breiter je weiter die Wahl entfernt ist. Fehler hängen zusammen: Was eine Partei gewinnt, verlieren andere. {0} Simulationen mit Sperrklausel und Sainte-Laguë. Keine eigenen Annahmen über Wahlkampf oder Stimmungen – eine Prognose ist kein Ergebnis.", f.simulations.toLocaleString(LOCALE))}`)}</section>`;
}

function coalitionsCard(a, limit = 8) {
  if (!a.coalitions.length) return "";
  const list = a.coalitions.slice(0, limit).map(c => {
    const ids = [...c.ids].sort((x, y) => (a.seats.find(s => s.id === y)?.seats || 0) - (a.seats.find(s => s.id === x)?.seats || 0));
    const nick = nickname(c.ids);
    return `<div class="coal"><div class="coal-head"><b>${ids.map(id => esc(shortName(id))).join(" + ")}${nick ? `<span class="tag">${nick}</span>` : ""}</b>
      <span class="num muted small">${t("{0} von {1}", c.seats, c.total)} · ${pct(c.seats / c.total * 100)} %</span></div>
      <div class="stack"><span class="track"></span>${ids.map(id => `<i style="width:${(a.seats.find(s => s.id === id)?.seats || 0) / c.total * 100}%;background:${color(id)}"></i>`).join("")}</div></div>`;
  }).join("");
  return `<section class="card glass" data-grow="list">${cardTitle("people", t("Mögliche Koalitionen"), t("{0} mit Mehrheit", a.coalitions.length))}<div class="rows split">${list}</div>
    ${note(`${t("Bis zu vier Parteien, die eine Mehrheit der Sitze erreichen; zuerst Bündnisse ohne überzählige Partner.")}`)}</section>`;
}

function lineChart(points, ids, { height = 240, id = "lc", markers = [] } = {}) {
  if (points.length < 2) return `<p class="muted small">${t("Zu wenige Umfragen für einen Verlauf.")}</p>`;
  const W = chartWidth(), H = height, L = 28, Rm = 8, T = 10, B = 24;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const val = (p, pid) => p.shares.find(s => s.id === pid)?.pct ?? null;
  let max = 0;
  for (const p of points) for (const pid of ids) max = Math.max(max, val(p, pid) || 0);
  max = Math.max(10, Math.ceil((max + 2) / 5) * 5);
  const x = t => L + (W - L - Rm) * (t - t0) / Math.max(1, t1 - t0), y = v => T + (H - T - B) * (1 - v / max);
  const step = max > 30 ? 10 : 5;
  let grid = "";
  for (let v = 0; v <= max; v += step) grid += `<line class="grid-line" x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const span = t1 - t0, ticks = [];
  const d0 = new Date(t0 * DAY);
  for (let m = 0; m < 60; m++) {
    const d = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + m + 1, 1) / DAY;
    if (d > t1) break;
    const month = new Date(d * DAY).getUTCMonth();
    if (span > 500 ? month === 0 : span > 200 ? month % 3 === 0 : true) ticks.push(d);
  }
  for (const t of ticks) {
    const label = span > 500 ? fmtDate(t, { year: "numeric" }) : fmtDate(t, { month: "short" });
    grid += `<text x="${x(t)}" y="${H - 6}" text-anchor="middle">${label}</text>`;
  }
  for (const m of markers) if (m.t > t0 && m.t <= t1) grid += `<line class="event-line" x1="${x(m.t)}" x2="${x(m.t)}" y1="${T}" y2="${H - B}"><title>${esc(m.label)}</title></line><text class="event-label" x="${x(m.t) + 3}" y="${T + 9}">${esc(m.short)}</text>`;
  const lines = ids.map(pid => {
    let d = "", pen = false;
    for (const p of points) { const v = val(p, pid); if (v == null) { pen = false; continue; } d += `${pen ? "L" : "M"}${x(p.t).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }
    return `<path d="${d}" fill="none" stroke="${color(pid)}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join("");
  CHARTS[id] = { points, ids, x, t0, t1, W, L, Rm, val };
  return `<svg class="chart" id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("Verlauf des Wahltrends")}">${grid}${lines}<line class="cursor" id="${id}-cur" y1="${T}" y2="${H - B}" x1="0" x2="0" opacity="0"/></svg>`;
}
const CHARTS = {};

/** Packs the cards without gaps: each card goes where the columns are lowest (masonry), in reading order.
    Cards that can use more room (maps, long lists) may span two columns; of all such choices the one
    with the shortest page and the fewest holes wins. */
const ROW = 4, GAP = 16;
function place(items, cols) {
  // Dense packing: every card takes the highest free spot it fits into, so later small cards fill holes.
  const rects = [], pos = [];
  const free = (col, row, w, h) => rects.every(r => col + w <= r.col || r.col + r.w <= col || row + h <= r.row || r.row + r.h <= row);
  for (const it of items) {
    const w = Math.min(it.w, cols), tops = [0, ...rects.map(r => r.row + r.h)].sort((x, y) => x - y);
    let spot = null;
    for (const row of tops) {
      for (let col = 0; col + w <= cols; col++) if (free(col, row, w, it.h)) { spot = { col, row }; break; }
      if (spot) break;
    }
    const r = { ...spot, w, h: it.h };
    rects.push(r); pos.push(r);
  }
  return { pos, height: Math.max(0, ...rects.map(r => r.row + r.h)) };
}

function layoutGrids() {
  document.querySelectorAll("#view .grid").forEach(grid => {
    const cards = [...grid.children].filter(c => getComputedStyle(c).display !== "none");
    grid.classList.remove("packed");
    cards.forEach(c => { c.classList.remove("wide"); c.style.gridColumn = c.style.gridRow = ""; });
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
    if (cols < 2) return;
    const span = c => (c.classList.contains("span-all") ? cols : c.classList.contains("span-2") ? 2 : 1);
    const units = c => Math.ceil((c.getBoundingClientRect().height + GAP) / ROW);
    const narrow = cards.map(units);
    const grow = cards.map((c, i) => (c.dataset.grow && span(c) === 1 && (cols >= 3 || c.dataset.grow === "list") ? i : -1)).filter(i => i >= 0).slice(0, 6);
    grow.forEach(i => { cards[i].classList.add("wide"); cards[i].style.gridColumn = "span 2"; });
    const wide = cards.map(units);
    grow.forEach(i => { cards[i].classList.remove("wide"); cards[i].style.gridColumn = ""; });
    let best = null;
    for (let mask = 0; mask < (1 << grow.length); mask++) {
      const isWide = new Set(grow.filter((_, k) => mask & (1 << k)));
      const items = cards.map((c, i) => (isWide.has(i) ? { w: 2, h: wide[i] } : { w: span(c), h: narrow[i] }));
      // Holes between cards count as well as the ragged bottom edge.
      const r = place(items, cols);
      const used = items.reduce((t, it, i) => t + r.pos[i].w * it.h, 0);
      const score = r.height * cols - used + isWide.size * 4;
      if (!best || score < best.score) best = { score, r, isWide };
    }
    const pos = best.r.pos;
    // A card with empty columns beside it (e.g. the last one in a row) grows sideways into them.
    const overlaps = (a, b) => a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h;
    const room = (p, i) => {
      let below = best.r.height;
      pos.forEach((q, j) => { if (j !== i && q.row >= p.row + p.h && q.col < p.col + p.w && p.col < q.col + q.w) below = Math.min(below, q.row); });
      return below - p.row;
    };
    pos.forEach((p, i) => {
      const w0 = p.w;
      while (p.col + p.w < cols && pos.every(q => q === p || !overlaps({ col: p.col + p.w, row: p.row, w: 1, h: p.h }, q))) p.w++;
      if (p.w === w0) return;
      // Wider cards with charts get taller: keep the growth only if the new height still fits.
      cards[i].style.gridColumn = `span ${p.w}`;
      if (best.isWide.has(i)) cards[i].classList.add("wide");
      const need = units(cards[i]);
      cards[i].style.gridColumn = ""; cards[i].classList.remove("wide");
      if (need > room(p, i)) p.w = w0; else p.h = need;
    });
    // Cards that got wider may be shorter now: move everything below up.
    const settled = [];
    for (const p of [...pos].sort((a, b) => a.row - b.row)) {
      p.row = Math.max(0, ...settled.filter(q => q.col < p.col + p.w && p.col < q.col + q.w).map(q => q.row + q.h));
      settled.push(p);
    }
    best.r.height = Math.max(0, ...pos.map(p => p.row + p.h));
    // Stretch each card down to the next card (or the bottom edge) so the columns end evenly,
    // unless that would leave a large empty area inside the card.
    pos.forEach((p, i) => { const h = room(p, i); if ((h - p.h) * ROW <= 100) p.h = h; });
    best.isWide.forEach(i => cards[i].classList.add("wide"));
    grid.classList.add("packed");
    cards.forEach((c, i) => { const p = best.r.pos[i]; c.style.gridColumn = `${p.col + 1} / span ${p.w}`; c.style.gridRow = `${p.row + 1} / span ${p.h}`; });
  });
}
/** The viewBox follows the rendered width so axis labels keep their size on phones and wide screens. */
function chartWidth() { const w = window.innerWidth; return Math.round(Math.max(300, Math.min(1100, w > 860 ? w - 340 : w - 72))); }
function bindCharts() {
  const tip = document.getElementById("tip");
  document.querySelectorAll("svg.chart").forEach(svg => {
    const c = CHARTS[svg.id]; if (!c) return;
    const cur = svg.querySelector(".cursor");
    const move = e => {
      const box = svg.getBoundingClientRect();
      const vx = (e.clientX - box.left) / box.width * c.W;
      const t = c.t0 + (vx - c.L) / (c.W - c.L - c.Rm) * (c.t1 - c.t0);
      let best = c.points[0];
      for (const p of c.points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
      cur.setAttribute("x1", c.x(best.t)); cur.setAttribute("x2", c.x(best.t)); cur.setAttribute("opacity", 1);
      const rows = c.ids.map(id => [id, c.val(best, id)]).filter(r => r[1] != null).sort((a, b) => b[1] - a[1]);
      tip.innerHTML = `<b>${fmtDate(best.t)}</b>${rows.map(([id, v]) => `<div><span><i class="dot" style="background:${color(id)}"></i>${esc(shortName(id))}</span><span class="num">${pct(v)}</span></div>`).join("")}`;
      tip.hidden = false;
      const tx = Math.min(window.innerWidth - tip.offsetWidth - 10, e.clientX + 14);
      tip.style.left = tx + "px"; tip.style.top = Math.max(10, e.clientY - tip.offsetHeight - 12) + "px";
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerleave", () => { tip.hidden = true; cur.setAttribute("opacity", 0); });
  });
}

/** Official elections of this parliament, and Bundestag elections on every German chart. No hand-picked events. */
function eventMarkers(parl) {
  const seen = new Set();
  if (!isGerman(parl)) return [];
  return D.results.filter(r => r.parl === parl || r.parl === BUNDESTAG).filter(r => !seen.has(r.t) && seen.add(r.t))
    .map(r => ({ t: r.t, short: r.parl === BUNDESTAG ? t("BTW") : t("Wahl"), label: `${r.parl === BUNDESTAG ? t("Bundestagswahl") : t("Wahl")} ${fmtDate(r.t)}` }));
}
function historyCard(a, range = "1J") {
  const days = { "3M": 92, "1J": 365, "Alle": 9999 }[range];
  const pts = a.history.filter(p => p.t >= today - days);
  const ids = a.trend.filter(s => s.id !== P.others).slice(0, 8).map(s => s.id);
  return `<section class="card glass span-2" id="history">${cardTitle("line", t("Verlauf"))}
    <div class="seg" role="group" aria-label="${t("Zeitraum")}" style="margin-bottom:14px">${["3M", "1J", "Alle"].map(r => `<button type="button" data-range="${r}" aria-pressed="${r === range}">${t(r === "Alle" ? "3 Jahre" : r === "1J" ? "1 Jahr" : "3 Monate")}</button>`).join("")}</div>
    ${lineChart(pts, ids, { id: "hist-" + a.parl, markers: eventMarkers(a.parl) })}${legend(a.trend, 8)}</section>`;
}

function surveyCard(s) {
  const tasker = D.taskers[s.tasker], method = D.methods[s.method];
  const shares = normalized(s.results);
  return `<a class="survey glass" href="#/p/${s.parl}">
    <header><h3>${esc(parliamentName(s.parl))}</h3><span class="tiny faint">${fmtDate(s.t)}</span></header>
    <div class="meta">${esc(D.institutes[s.inst] || t("Institut"))}${tasker ? " · " + esc(tasker) : ""}</div>
    ${stack(shares)}${legend(shares, 6)}
    <div class="tiny faint" style="margin-top:8px">${s.n ? t("{0} Befragte", s.n.toLocaleString(LOCALE)) : t("Befragtenzahl k. A.")}${method ? " · " + esc(method) : ""}</div></a>`;
}

function mapSVG(region, colorOf, hrefOf, titleOf) {
  const m = D.maps?.[region];
  if (!m) return "";
  const S = 1000;
  const paths = m.regions.map(r => {
    const d = r.paths.map(p => { let s = ""; for (let i = 0; i < p.length; i += 2) s += (i ? "L" : "M") + (p[i] * S).toFixed(1) + "," + (p[i + 1] * S).toFixed(1); return s + "Z"; }).join("");
    const c = colorOf(r.id), href = hrefOf(r.id);
    const path = `<path d="${d}" ${c ? `fill="${c}"` : 'class="none"'}><title>${esc(titleOf(r.id))}</title></path>`;
    return href ? `<a href="${href}" aria-label="${esc(titleOf(r.id))}">${path}</a>` : path;
  }).join("");
  return `<svg class="map" viewBox="0 0 ${m.width * S} ${m.height * S}">${paths}</svg>`;
}

function upcoming(filter) {
  return D.elections.filter(e => e.t >= today && filter(e.parl)).sort((a, b) => a.t - b.t);
}
function electionDate(e) {
  if (e.precision === "year") return fmtDate(e.t, { year: "numeric" });
  if (e.precision === "month") return fmtDate(e.t, { month: "long", year: "numeric" });
  return fmtDate(e.t);
}
/** The next few elections above a page; all of them are in the calendar. */
const nextElections = list => (list.length ? `<div class="next-elections"><span class="label">${t("Nächste Wahlen")}</span>${electionChips(list.slice(0, 3))}<a class="small" href="#/kalender">${t("Wahlkalender")} ›</a></div>` : "");
function electionChips(list) {
  return `<div class="chips">${list.map(e => `<a class="chip" href="#/p/${e.parl}">${esc(parliamentName(e.parl))}<small>${e.precision === "day" ? `${t("in {0} Tagen", e.t - today)} · ${fmtDate(e.t, { day: "numeric", month: "short" })}` : electionDate(e)}</small></a>`).join("")}</div>`;
}

function langButton() {
  return `<label class="lang-pick" title="${t("Sprache")}"><svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17"/></svg>
    <select class="lang-select" aria-label="${t("Sprache")}">${Object.keys(LANGS).map(k => `<option value="${k}"${k === LANG ? " selected" : ""}>${k.toUpperCase()}</option>`).join("")}</select></label>`;
}
function pageHead(title, sub = "", extra = "") {
  return `<div class="page-head"><div><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ""}</div><div style="display:flex;gap:8px;align-items:center">${extra}${langButton()}${themeButton()}</div></div>`;
}
function footNote() {
  return `<p class="foot-note">${t("Umfragen in Deutschland")}: <a href="https://dawum.de">DAWUM</a> (ODC-ODbL)${D.stand.de ? `, ${t("Stand {0}", "")}${new Date(D.stand.de).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" })}` : ""}${D.stand.live ? " (live)" : ""}.
    ${t("Ausland, Wahlergebnisse und Wahltermine")}: <a href="https://github.com/h3pdesign/votum-data">votum-data</a> ${t("mit Quelle je Umfrage. Wahltrend und Sitze sind Modellrechnungen der App Votum, keine Prognose.")} · <a href="../datenschutz.html">${t("Datenschutz")}</a></p>`;
}

// MARK: - Pages

const PAGES = {};
let feedLawParl = null, feedFilter = "Alle", feedLimit = 16, insightParl = BUNDESTAG, insightInst = null;
const historyRange = {};

/** US poll as a feed card (approval, generic ballot or a primary), linking to the USA tab. */
function usSurveyCard(key, p) {
  usRegister();
  const label = { approval: t("Zustimmung zu Präsident {0}", esc(D.usa.President?.Name || "")), generic: t("Kongresswahl-Umfrage {0}", D.usa.Polls.generic.Cycle),
    primaryD: t("Vorwahlen {0}: {1}", D.usa.Polls.primaryD.Year, esc(D.parties[US.DEM]?.name || "")), primaryR: t("Vorwahlen {0}: {1}", D.usa.Polls.primaryR.Year, esc(D.parties[US.REP]?.name || "")) }[key];
  const shares = Object.entries(p.Results).map(([id, v]) => ({ id: +id, pct: +v })).sort((a, b) => b.pct - a.pct);
  const rest = Math.max(0, 100 - shares.reduce((x, s) => x + s.pct, 0));
  return `<a class="survey glass" href="#/usa">
    <header><h3>${t("USA")} · ${label}</h3><span class="tiny faint">${fmtDate(dayNum(p.Date))}</span></header>
    <div class="meta">${esc(p.Pollster)}${p.Sponsors?.length ? " · " + esc(p.Sponsors.join(", ")) : ""}</div>
    ${stack([...shares, ...(rest >= 0.5 ? [{ id: P.others, pct: rest }] : [])])}${legend(shares, 6)}
    <div class="tiny faint" style="margin-top:8px">${p.N ? t("{0} Befragte", p.N.toLocaleString(LOCALE)) : t("Befragtenzahl k. A.")}${p.Population ? " · " + esc(p.Population.toUpperCase()) : ""}</div></a>`;
}
/** Outcome of a bill (passed, promulgated or failed) as a feed card. */
function lawFeedCard(parl, l, day) {
  const name = parl === BUNDESTAG ? t("Bundestag") : D.laws[parl]?.name || parliamentName(parl);
  return `<a class="survey glass" href="${lawHref(parl, l.id)}">
    <header><h3>${esc(name)}</h3><span class="tiny faint">${fmtDate(day)}</span></header>
    <div class="meta ellip">${t("Gesetzgebung")}${l.initiative?.length ? " · " + esc(l.initiative.join(", ")) : ""}</div>
    <b class="clamp3" style="display:block;margin-bottom:8px">${esc(lawTitle(l))}</b>
    ${l.vote ? voteBars(l.vote, true) : `<p class="tiny faint" style="margin:0 0 8px">${t("Abstimmungsergebnis liegt noch nicht vor.")}</p>`}
    ${l.vote && !l.vote.tally && (parl === BUNDESTAG || DE[parl]?.code) ? `<p class="tiny faint" style="margin:-4px 0 8px">${t("Per Handzeichen, ohne namentliches Ergebnis.")}</p>` : ""}
    <span class="law-meta">${badge(l)}${l.vote?.date ? `<span class="faint">${t("Abstimmung")} ${fmtDate(dayNum(l.vote.date))}</span>` : ""}</span></a>`;
}
/** Election result (parliament of a supported country or Land, or a US federal election) as a feed card. */
function electionFeedCard({ name, t: day, shares, href, source, note }) {
  const rest = Math.max(0, 100 - shares.reduce((x, s) => x + s.pct, 0));
  let host = ""; try { host = source ? new URL(source).hostname.replace(/^www\./, "") : ""; } catch { /* no link */ }
  return `<a class="survey glass" href="${href}">
    <header><h3>${esc(name)}</h3><span class="tiny faint">${fmtDate(day)}</span></header>
    <div class="meta ellip">${t("Wahlergebnis")}${host ? " · " + esc(host) : ""}</div>
    ${stack([...shares, ...(rest >= 0.5 ? [{ id: P.others, pct: rest }] : [])])}${legend(shares, 6)}
    ${note ? `<p class="tiny faint" style="margin:8px 0 0">${esc(note)}</p>` : ""}</a>`;
}
function electionItems() {
  const items = D.results.map(r => ({ t: r.t, kind: "election", parl: r.parl,
    html: () => electionFeedCard({ name: r.parl === BUNDESTAG ? t("Bundestag") : parliamentName(r.parl), t: r.t, shares: r.shares, href: `#/p/${r.parl}`, source: r.source, note: r.note }) }));
  for (const r of D.usa?.Results || []) {
    usRegister();
    const shares = (r.Candidates || r.Parties || []).filter(x => x.Pct != null).map(x => ({ id: x.Party, pct: x.Pct })).sort((a, b) => b.pct - a.pct);
    if (!shares.length) continue;
    const name = { president: t("Präsidentschaftswahl {0}", r.Date.slice(0, 4)), house: t("Repräsentantenhaus {0}", r.Date.slice(0, 4)), senate: t("Senat {0}", r.Date.slice(0, 4)) }[r.Office];
    items.push({ t: dayNum(r.Date), kind: "election", parl: "usa", html: () => electionFeedCard({ name: `${t("USA")} · ${name}`, t: dayNum(r.Date), shares, href: "#/usa", source: r.Source }) });
  }
  return items;
}
/** Everything the feed shows, newest first: polls (Germany, abroad, USA), finished bills and election results. */
function feedItems() {
  const items = D.latest.map(s => ({ t: s.t, kind: "poll", parl: s.parl, html: () => surveyCard(s) }));
  for (const [key, src] of Object.entries(D.usa?.Polls || {})) for (const p of src.Polls.slice(-60)) items.push({ t: dayNum(p.Date), kind: "usa", html: () => usSurveyCard(key, p) });
  for (const L of Object.values(D.laws || {})) for (const l of L.items) {
    if (!["beschlossen", "verkuendet", "gescheitert"].includes(l.group)) continue;
    const day = dayNum(l.vote?.date || l.enacted || l.updated || l.date);
    if (day >= today - 365) items.push({ t: day, kind: "law", parl: L.id, html: () => lawFeedCard(L.id, l, day) });
  }
  items.push(...electionItems());
  return items.sort((a, b) => b.t - a.t);
}

PAGES.feed = () => {
  const poll = f => i => i.kind === "poll" && f(i.parl);
  // "Alle" shows results of the last twelve months; "Wahlen" shows the latest results of every parliament.
  const filters = { Alle: i => i.kind !== "election" || i.t >= today - 365, Bund: poll(p => p === BUNDESTAG), Länder: poll(p => DE[p]?.code), EU: poll(p => p === EUROPE), Ausland: poll(p => p >= 1000), USA: i => i.kind === "usa", Gesetze: i => i.kind === "law", Wahlen: i => i.kind === "election" };
  if (!filters[feedFilter]) feedFilter = "Alle";
  // Within "Gesetze": one parliament (Bundestag, Landtage, EU, US-Kongress) or all.
  const lawParls = Object.values(D.laws || {}).map(L => L.id);
  if (feedLawParl != null && !lawParls.includes(feedLawParl)) feedLawParl = null;
  const lawName = id => (id === BUNDESTAG ? t("Bundestag") : D.laws[id]?.name || parliamentName(id));
  const list = feedItems().filter(filters[feedFilter]).filter(i => feedFilter !== "Gesetze" || feedLawParl == null || i.parl === feedLawParl);
  const lawSeg = feedFilter === "Gesetze" && lawParls.length > 1 ? `<div class="seg" role="group" aria-label="${t("Parlament")}" style="margin:0 4px 16px;overflow-x:auto;max-width:100%;flex-wrap:nowrap;scrollbar-width:none">${[null, ...lawParls].map(id => `<button type="button" data-law-parl="${id ?? ""}" aria-pressed="${id === feedLawParl}">${id == null ? t("Alle") : esc(lawName(id))}</button>`).join("")}</div>` : "";
  return pageHead(feedFilter === "Gesetze" ? t("Abgeschlossene Gesetze") : feedFilter === "Wahlen" ? t("Wahlergebnisse") : feedFilter === "Alle" ? t("Neu im Feed") : t("Neueste Umfragen"), feedFilter === "Gesetze" ? t("Beschlossen, verkündet oder gescheitert in den letzten zwölf Monaten") : feedFilter === "Wahlen" ? t("Parlamentswahlen aller Länder, Bundesländer und der USA") : t("{0} neue Umfragen in den letzten sieben Tagen", D.latest.filter(s => s.t >= today - 7).length)) +
    `<div class="seg" role="group" aria-label="${t("Filter")}" style="margin:0 4px 16px;overflow-x:auto;max-width:100%;flex-wrap:nowrap;scrollbar-width:none">${Object.keys(filters).map(f => `<button type="button" data-filter="${f}" aria-pressed="${f === feedFilter}">${t(f)}</button>`).join("")}</div>${lawSeg}
    <div class="grid dense">${list.slice(0, feedLimit).map(i => i.html()).join("") || `<p class="empty">${t("Keine Umfragen.")}</p>`}</div>
    ${list.length > feedLimit ? `<div class="more"><button class="btn" type="button" id="moreBtn">${t("Weitere Umfragen")}</button></div>` : ""}` + footNote();
};

// Home country: like the app, the first tab can show another country instead of Germany.
const HOME_KEY = "votum.homeCountry";
function homeParl() {
  const v = Number(localStorage.getItem(HOME_KEY));
  return v >= 1000 && D.byParl.has(v) ? v : BUNDESTAG;
}
function homeLabel() { const h = homeParl(); return h === BUNDESTAG ? t("Inland") : parliamentName(h); }
function homeSelect() {
  const h = homeParl();
  const ids = [...D.byParl.keys()].filter(id => id >= 1000).sort((x, y) => parliamentName(x).localeCompare(parliamentName(y), LOCALE));
  return `<label class="label" for="homePick" style="display:block;margin-bottom:8px">${t("Hauptland für den ersten Tab")}</label>
    <select class="pick" id="homePick"><option value="0"${h === BUNDESTAG ? " selected" : ""}>${esc(LANG === "de" ? "Deutschland" : new Intl.DisplayNames([LOCALE], { type: "region" }).of("DE"))}</option>${ids.map(id => `<option value="${id}"${id === h ? " selected" : ""}>${esc(parliamentName(id))}</option>`).join("")}</select>
    <p class="tiny faint" style="margin:10px 0 0">${t("Wird nur in diesem Browser gespeichert. Deutschland bleibt unter Ausland erreichbar.")}</p>
    <label class="label" for="langPick" style="display:block;margin:18px 0 8px">${t("Sprache")}</label>
    <select class="pick" id="langPick"><option value="">${t("Automatisch (nach Hauptland)")}</option>${Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${localStorage.getItem(LANG_KEY) === k ? " selected" : ""}>${v}</option>`).join("")}</select>`;
}

PAGES.inland = () => {
  if (homeParl() !== BUNDESTAG) return parliamentPage(homeParl(), "#/inland", route().raw);
  const bund = analytics(BUNDESTAG), eu = analytics(EUROPE);
  const bundExtras = bund ? parliamentExtras(BUNDESTAG, bund, " " + t("Bundestag")) : { resultCard: "", table: "" };
  const leaderColor = code => { const id = STATE_IDS.find(i => DE[i].code === code); const a = id != null && analytics(id); return a?.leader ? color(a.leader.id) : null; };
  const map = mapSVG("germany", leaderColor, code => { const id = STATE_IDS.find(i => DE[i].code === code); return id != null ? `#/p/${id}` : null; },
    code => { const id = STATE_IDS.find(i => DE[i].code === code); const a = id != null && analytics(id); return id != null ? `${DE[id].name}${a?.leader ? `: ${t("{0} vorn mit {1} %", shortName(a.leader.id), pct(a.leader.pct))}` : ""}` : code; });
  const rows = STATE_IDS.map(id => {
    const a = analytics(id);
    return `<a class="row" href="#/p/${id}"><span class="code" style="background:${a?.leader ? color(a.leader.id) : "var(--text-3)"};color:${a?.leader ? textOn(a.leader.id) : "#fff"}">${DE[id].code}</span>
      <span class="grow ellip">${DE[id].name}</span><span style="width:38%">${a ? stack(a.trend) : ""}</span><span class="chev">›</span></a>`;
  }).join("");
  const next = upcoming(p => p < 1000);
  const overview = () => (bund ? trendCard(bund, { title: t("Wahltrend Bundestag"), open: false }) + seatsCard(bund) + forecastCard(bund) + moversCard(bund) : "") + freedomTeaser();
  return pageHead(t("Inland"), t("Bundestag, alle 16 Landtage und das Europaparlament")) + nextElections(next) +
    sections("#/inland", [
      ["uebersicht", t("Übersicht"), overview],
      ...(bund ? [["koalitionen", t("Koalitionen"), () => coalitionsCard(bund, 12)],
        ["umfragen", t("Umfragen"), () => historyCard(bund, historyRange[BUNDESTAG] || "1J") + bundExtras.resultCard + (eu && !eu.stale ? trendCard(eu, { title: t("Europawahl-Trend Deutschland") }) : "") + bundExtras.table]] : []),
      ["laender", t("Länder"), () => `<section class="card glass" data-grow="map">${cardTitle("map", t("Deutschlandkarte"), t("führende Partei"))}${map}</section>
        <section class="card glass" data-grow="list">${cardTitle("list", t("Alle Bundesländer"))}<div class="rows split">${rows}</div></section>${sachsenAnhaltTeaser()}`],
      ["gesetze", t("Gesetze"), () => legislationCard(BUNDESTAG, t("Gesetzgebung im Bundestag")) + legislationCard(SACHSEN_ANHALT, t("Gesetzgebung Sachsen-Anhalt")) + pollTeaserCard([BUNDESTAG, SACHSEN_ANHALT])],
    ], route().raw) + footNote();
};

/** "Letzte Wahl" and the survey table, shared by parliament pages and the Bundestag part of Inland. */
function parliamentExtras(id, a, suffix = "") {
  const result = lastResult(id);
  let resultCard = "";
  if (result) {
    const compare = !!comparableResult(a), listed = result.shares.filter(s => s.id !== P.others), top = Math.max(...listed.map(s => s.pct), 1);
    const canon = s => (DE[id] && id !== 2 && (s.id === P.cdu) ? P.union : s.id);
    const shown = listed.slice(0, 8), rest = listed.slice(8);
    const bars = shown.map(s => `<a class="bar" href="${partyLink(s.id)}" title="${esc(shortName(s.id))}: ${pct(s.pct)} %"><i style="height:${Math.max(2, s.pct / top * 100)}%;background:${color(s.id)}"></i></a>`).join("");
    const labels = shown.map(s => {
      const now = compare && a.trend.find(x => canonical(x.id) === canonical(canon(s)) || x.id === s.id);
      return `<a href="${partyLink(s.id)}"><b>${esc(shortName(s.id))}</b><span>${pct(s.pct)}</span>${now ? delta(now.pct - s.pct) : ""}</a>`;
    }).join("");
    resultCard = `<section class="card glass">${cardTitle("ballot", t("Letzte Wahl") + suffix, fmtDate(result.t))}
      <div class="bars result" role="img" aria-label="${t("Letzte Wahl")}: ${shown.map(s => `${esc(shortName(s.id))} ${pct(s.pct)} %`).join(", ")}">${bars}</div><div class="bar-labels">${labels}</div>
      ${rest.length ? `<p class="small muted" style="margin:10px 0 0">${t("Weitere: {0}", rest.map(s => `${esc(shortName(s.id))} ${pct(s.pct)} %`).join(" · "))}</p>` : ""}
      ${compare ? `<p class="tiny faint" style="margin:10px 0 0">${t("Pfeile: heutiger Wahltrend im Vergleich zum Wahlergebnis.")}</p>` : ""}
      ${result.source ? `<p class="tiny faint" style="margin:10px 0 0">${t("Amtliches Ergebnis")}: <a href="${esc(result.source)}" rel="noopener">${t("Quelle")}</a>${result.note ? " · " + esc(result.note) : ""}</p>` : ""}</section>`;
  }
  const recent = [...a.surveys].reverse().slice(0, 25);
  const cols = a.trend.filter(s => s.id !== P.others).slice(0, 7).map(s => s.id);
  const colMax = Object.fromEntries(cols.map(c => [c, 0])), colMin = Object.fromEntries(cols.map(c => [c, 100]));
  const cellVal = (s, c) => s.results.filter(r => r.id === c || (c === P.union && canonical(r.id) === P.union)).reduce((t, r) => t + r.pct, 0);
  for (const s of recent) for (const c of cols) { const v = cellVal(s, c); if (v) { colMax[c] = Math.max(colMax[c], v); colMin[c] = Math.min(colMin[c], v); } }
  const trendOf = Object.fromEntries(a.trend.map(t => [t.id, t.pct]));
  const cell = (s, c, lead) => {
    const v = cellVal(s, c);
    if (!v) return '<td class="faint">–</td>';
    const w = Math.round(8 + 46 * (colMax[c] > colMin[c] ? (v - colMin[c]) / (colMax[c] - colMin[c]) : .5)), off = v - (trendOf[c] ?? v);
    const mark = off >= 2 ? '<b class="dev up" title="${t("mind. 2 Punkte über dem Trend")}">▲</b>' : off <= -2 ? '<b class="dev down" title="${t("mind. 2 Punkte unter dem Trend")}">▼</b>' : "";
    return `<td><span class="heat${v === lead ? " lead" : ""}" style="background:color-mix(in srgb, ${color(c)} ${w}%, transparent)">${mark}${pct(v, v % 1 ? 1 : 0)}</span></td>`;
  };
  const table = `<section class="card glass span-all">${cardTitle("list", t("Umfragen") + suffix, t("{0} in drei Jahren · Angaben in %", a.surveys.length))}
    <div class="table-wrap"><table class="heat-table"><thead><tr><th>${t("Institut")}</th><th>${t("Datum")}</th>${cols.map(c => `<th><i class="dot" style="background:${color(c)}"></i> ${esc(shortName(c))}</th>`).join("")}<th>${t("Befragte")}</th></tr></thead><tbody>
    ${recent.map(s => {
      const src = D.sources[s.id];
      return `<tr><td class="inst">${src ? `<a href="${esc(src)}" rel="noopener">${esc(D.institutes[s.inst])}</a>` : esc(D.institutes[s.inst])}${D.taskers[s.tasker] ? `<span class="faint"> · ${esc(D.taskers[s.tasker])}</span>` : ""}</td>
      <td>${fmtDate(s.t, { day: "2-digit", month: "2-digit", year: "2-digit" })}</td>${(lead => cols.map(c => cell(s, c, lead)).join(""))(Math.max(...cols.map(c => cellVal(s, c))))}
      <td class="faint">${s.n ? s.n.toLocaleString(LOCALE) : "–"}</td></tr>`;
    }).join("")}</tbody></table></div>
    <details class="note"><summary>${t("Legende")}</summary><div class="heat-legend tiny"><span><b>%</b> ${t("Alle Werte in Prozent der Stimmen")}</span><span><i class="heat-scale"></i> ${t("Je kräftiger die Farbe, desto höher der Wert im Vergleich der Umfragen")}</span><span><span class="heat lead">28</span> ${t("Stärkste Partei der Umfrage")}</span><span><b class="dev up">▲</b><b class="dev down">▼</b> ${t("mind. 2 Punkte über/unter dem aktuellen Trend")}</span></div></details></section>`;
  return { resultCard, table };
}

function parliamentPage(id, base = `#/p/${id}`, section = route().rest[0]) {
  const a = analytics(id);
  if (!a) return pageHead(esc(parliamentName(id))) + `<p class="empty">${t("Für dieses Parlament liegen keine Umfragen vor.")}</p>`;
  const p = D.parliaments[id];
  const next = D.elections.filter(e => e.parl === id && e.t >= today).sort((x, y) => x.t - y.t)[0];
  const election = LANG === "de" ? p?.election : p?.election && t(id === BUNDESTAG ? "Bundestagswahl" : id === EUROPE ? "Europawahl" : isGerman(id) ? "Landtagswahl" : "Parlamentswahl");
  const sub = [election, next ? t("nächste Wahl {0}", electionDate(next)) : null].filter(Boolean).map(esc).join(" · ");
  const toHome = isGerman(id) ? homeParl() === BUNDESTAG : false;
  const back = id === homeParl() && id !== BUNDESTAG ? "" : id === BUNDESTAG && homeParl() !== BUNDESTAG ? `<a class="back" href="#/ausland">‹ ${t("Ausland")}</a>`
    : `<a class="back" href="#/${toHome || isGerman(id) && id !== BUNDESTAG ? "inland" : "ausland"}">‹ ${t(toHome ? "Inland" : isGerman(id) && id !== BUNDESTAG ? "Bundestag" : "Ausland")}</a>`;
  const { resultCard, table } = parliamentExtras(id, a);
  const compared = comparableResult(a), laws = legislationCard(id);
  return back + pageHead(esc(parliamentName(id)), sub) + sections(base, [
    ["uebersicht", t("Übersicht"), () => (compared ? "" : resultCard) + trendCard(a, { title: t("Wahltrend"), open: false }) + seatsCard(a) + forecastCard(a) + moversCard(a) + (id === SACHSEN_ANHALT ? sachsenAnhaltTeaser() : "")],
    ...(a.coalitions.length ? [["koalitionen", t("Koalitionen"), () => coalitionsCard(a, 12)]] : []),
    ["umfragen", t("Umfragen"), () => historyCard(a, historyRange[id] || "1J") + (compared ? resultCard : "") + table],
    ...(laws ? [["gesetze", t("Gesetze"), () => laws + pollTeaserCard([id])]] : []),
  ], section) + footNote();
}

PAGES.ausland = () => {
  const ids = [...D.byParl.keys()].filter(id => id >= 1000).sort((x, y) => parliamentName(x).localeCompare(parliamentName(y), LOCALE));
  const byCode = {};
  for (const id of ids) byCode[parliamentCode(id)] = id;
  byCode.DE = BUNDESTAG; byCode.UK = byCode.GB; byCode.EL = byCode.GR;
  const map = mapSVG("europe", code => { const id = byCode[code]; const a = id != null && analytics(id); return a?.leader && !a.stale ? color(a.leader.id) : null; },
    code => (byCode[code] != null ? `#/p/${byCode[code]}` : null),
    code => { const id = byCode[code]; const a = id != null && analytics(id); return id != null ? `${parliamentName(id)}${a?.leader ? `: ${t("{0} vorn mit {1} %", shortName(a.leader.id), pct(a.leader.pct))}` : ""}` : code; });
  const rows = ids.map(id => {
    const a = analytics(id); if (!a) return "";
    return `<a class="row" href="#/p/${id}"><span class="grow ellip">${esc(parliamentName(id))}<br><small class="faint">${a.stale ? t("historisch") + " · " : ""}${fmtDate(a.latest)}</small></span>
      <span class="lead-stack">${stack(a.trend)}${a.leader ? `<small class="muted"><i class="dot" style="background:${color(a.leader.id)}"></i> ${esc(shortName(a.leader.id))} <span class="num">${pct(a.leader.pct)} %</span></small>` : ""}</span><span class="chev">›</span></a>`;
  }).join("");
  const next = upcoming(p => p >= 1000);
  return pageHead(t("Ausland"), t("Wahltrends aus {0} Ländern Europas", ids.length)) + nextElections(next) +
    sections("#/ausland", [
      ["laender", t("Übersicht"), () => `<section class="card glass span-all">${cardTitle("globe", t("Europa auf einen Blick"), t("führende Partei im Trend"))}${map}</section>
        <section class="card glass span-all"><div class="rows split">${rows}</div></section>`],
      ["parlament", t("Europaparlament"), euCard],
      ["gesetze", t("Gesetze"), () => legislationCard(EUROPE, t("EU-Gesetzgebung")) + pollTeaserCard([EUROPE])],
    ], route().raw) + footNote().replace(t("Umfragen in Deutschland"), t("Umfragen in Deutschland (Bundestag auf der Karte)"));
};

function euCard() {
  if (!D.eu) return "";
  const groups = Object.entries(D.eu.eu).map(([g, n]) => ({ g, n, meta: EU_GROUPS[g] || EU_GROUPS.NI })).sort((a, b) => a.meta[3] - b.meta[3]);
  const total = groups.reduce((s, x) => s + x.n, 0);
  const fake = groups.map((x, i) => ({ id: -1 - i, seats: x.n }));
  const hex = groups.map(x => "#" + x.meta[2].toString(16).padStart(6, "0"));
  // The hemicycle sorts by left–right position; groups are already in that order, so colour the seats in sequence.
  let k = 0, i = 0;
  const html = hemicycle(fake, total, t("Abgeordnete")).replace(/fill="[^"]*"/g, () => { while (k >= fake[i].seats) { k = 0; i++; } k++; return `fill="${hex[i]}"`; });
  return `<section class="card glass" data-grow="list">${cardTitle("ballot", t("Europaparlament"), t("Europawahl 2024"))}${html}
    <div class="rows split">${groups.map(x => `<a class="row" href="#/eu/${x.g}"><i class="dot" style="background:#${x.meta[2].toString(16).padStart(6, "0")}"></i><span class="grow">${esc(t(x.meta[1]))}</span><b class="num">${x.n}</b><span class="chev">›</span></a>`).join("")}</div>
    <p class="tiny faint" style="margin:10px 0 0">${t("Konstituierende Sitzung 2024. Quelle: Europäisches Parlament.")}</p></section>`;
}

// MARK: - USA (docs/usa.json from usa.py: VoteHub polls, House Clerk, Senate, FEC, Wikipedia)

const US_CONGRESS = 950000;
const US = { DEM: 950001, REP: 950002, IND: 950003, VACANT: 950004, APPROVE: 950010, DISAPPROVE: 950011 };
let usRange = {};
/** Registers the US series (parties, approval, candidates) as parties with colours, so charts and legends work. */
function usRegister() {
  const U = D.usa;
  const add = (id, s) => { D.parties[id] = { id: +id, short: t(s.Short), name: t(s.Name) }; D.colors[id] = parseInt(s.Color, 16); };
  for (const [id, s] of Object.entries(U.Series || {})) add(id, s);
  for (const p of Object.values(U.Polls || {})) for (const [id, s] of Object.entries(p.Series || {})) add(id, { ...s, Short: s.Short, Name: s.Name });
}
/** Same poll of polls as everywhere (trend(): latest poll per pollster in 45 days, half-life 14 days). */
function usAnalytics(key) {
  const ck = "us:" + key;
  if (cache.has(ck)) return cache.get(ck);
  const src = D.usa?.Polls?.[key];
  if (!src?.Polls?.length) { cache.set(ck, null); return null; }
  const surveys = src.Polls.map((p, i) => ({ id: i, t: dayNum(p.Date), inst: p.Pollster, n: p.N, src: p,
    results: Object.entries(p.Results).map(([id, v]) => ({ id: +id, pct: +v })) })).sort((a, b) => a.t - b.t || a.id - b.id);
  const latest = surveys[surveys.length - 1].t, asOf = Math.min(today, latest + 45);
  const tr = trend(surveys, asOf), b30 = trend(surveys, asOf - 30);
  const a = { key, src, surveys, trend: tr, latest, stale: latest < today - 120,
    change: id => { const o = b30.find(s => s.id === id), n = tr.find(s => s.id === id); return o && n ? n.pct - o.pct : null; } };
  Object.defineProperty(a, "history", { get() { return this._h ??= trendHistory(surveys, Math.max(surveys[0].t, asOf - 3 * 365), asOf); } });
  cache.set(ck, a);
  return a;
}
function usBars(a, max = window.innerWidth < 520 ? 6 : 8, rest = t("Andere/unentschieden")) {
  const shares = a.trend.filter(s => s.id !== P.others).slice(0, max);
  const others = a.trend.find(s => s.id === P.others);
  if (others && others.pct >= 0.5) shares.push(others);
  const top = Math.max(...shares.map(s => s.pct), 1);
  const name = id => (id === P.others ? rest : shortName(id));
  return `<div class="bars" role="img" aria-label="${esc(t(a.src.Title))}: ${shares.map(s => `${esc(name(s.id))} ${pct(s.pct)} %`).join(", ")}">${shares.map(s =>
    `<div class="bar" title="${esc(s.id === P.others ? rest : D.parties[s.id]?.name || "")}: ${pct(s.pct)} %"><i style="height:${Math.max(2, s.pct / top * 100)}%;background:${color(s.id)};${s.id === P.others ? "opacity:.45" : ""}"></i></div>`).join("")}</div>
    <div class="bar-labels">${shares.map(s => `<div${s.id === P.others ? ' class="faint"' : ""}><b>${esc(name(s.id))}</b><span>${pct(s.pct)}</span>${s.id === P.others || a.stale ? '<span class="delta flat">&nbsp;</span>' : delta(a.change(s.id))}</div>`).join("")}</div>`;
}
const usFoot = a => `<div class="card-foot"><span class="tiny faint">${t("Stand {0}", fmtDate(a.latest))} · ${t("{0} Umfragen im Trend", a.surveys.filter(s => s.t >= a.latest - 45).length)}</span></div>`;
function usHistoryCard(a, title) {
  const range = usRange[a.key] || "1J", days = { "3M": 92, "1J": 365, "Alle": 9999 }[range];
  const end = a.history[a.history.length - 1]?.t ?? today;
  const pts = a.history.filter(p => p.t >= end - days);
  const ids = a.trend.filter(s => s.id !== P.others).slice(0, 8).map(s => s.id);
  return `<section class="card glass span-2">${cardTitle("line", title)}
    <div class="seg" role="group" aria-label="${t("Zeitraum")}" style="margin-bottom:14px">${["3M", "1J", "Alle"].map(r => `<button type="button" data-us-range="${a.key}:${r}" aria-pressed="${r === range}">${t(r === "Alle" ? "Alle" : r === "1J" ? "1 Jahr" : "3 Monate")}</button>`).join("")}</div>
    ${lineChart(pts, ids, { id: "us-" + a.key })}${legend(a.trend, 8)}</section>`;
}
/** Hemicycle with the parties in a fixed order (Democrats left, Republicans right), like the EU card. */
function usHemicycle(seats, total, label) {
  const order = [US.DEM, US.IND, US.VACANT, US.REP].filter(id => seats[id]).map(id => ({ id, seats: seats[id] }));
  const fake = order.map((x, i) => ({ id: -1 - i, seats: x.seats }));
  let k = 0, i = 0;
  return hemicycle(fake, total, label).replace(/fill="[^"]*"/g, () => { while (k >= fake[i].seats) { k = 0; i++; } k++; return `fill="${color(order[i].id)}"`; })
    .replace(/aria-label="[^"]*"/, `aria-label="${t("Sitzverteilung")}: ${order.map(x => `${esc(shortName(x.id))} ${x.seats}`).join(", ")}"`);
}
function usChamberCard(chamber) {
  const U = D.usa, c = chamber === "senate" ? U.Senate : U.House;
  if (!c) return "";
  const seats = Object.fromEntries(Object.entries(c.Seats).map(([k, v]) => [+k, v]));
  const res = (U.Results || []).find(r => r.Office === chamber);
  const after = res ? Object.fromEntries(res.Parties.filter(p => p.Seats != null).map(p => [p.Party, p.Seats])) : null;
  const sworn = res ? dayNum(`${+res.Date.slice(0, 4) + 1}-01-03`) : null;
  const pending = after && today < sworn;
  const order = [US.DEM, US.IND, US.VACANT, US.REP];
  const legendRow = s => `<div class="legend" style="justify-content:center">${order.filter(id => s[id]).map(id => `<span><i class="dot" style="background:${color(id)}"></i>${esc(D.parties[id]?.name || "")} <b class="num">${s[id]}</b></span>`).join("")}</div>`;
  const title = chamber === "senate" ? t("Senat") : t("Repräsentantenhaus");
  const majority = (s, total) => { const d = (s[US.DEM] || 0) + (chamber === "senate" ? s[US.IND] || 0 : 0), r = s[US.REP] || 0; return d >= c.Majority ? US.DEM : r >= c.Majority ? US.REP : null; };
  const m = majority(seats);
  return `<section class="card glass">${cardTitle("seats", title, t("Mehrheit ab {0}", c.Majority))}
    ${usHemicycle(seats, c.Total, chamber === "senate" ? t("Senatoren") : t("Abgeordnete"))}
    ${legendRow(seats)}
    <div class="status na"><span class="ico" style="background:${m ? color(m) : "var(--text-3)"}">${m === US.DEM ? "D" : m === US.REP ? "R" : "–"}</span><span><b>${m ? t("Mehrheit: {0}", esc(D.parties[m].name)) : t("Keine Mehrheit")}</b>
      <small>${chamber === "senate" ? t("Die beiden Unabhängigen stimmen mit den Demokraten. Bei Gleichstand entscheidet der Vizepräsident.") : t("Unbesetzte Sitze werden durch Nachwahlen besetzt; Delegierte ohne Stimmrecht zählen nicht.")}</small></span></div>
    ${pending ? `<p class="label" style="margin:14px 0 6px">${t("Ab {0} nach der Wahl {1}", fmtDate(sworn), res.Date.slice(0, 4))}</p>${stack(order.filter(id => after[id]).map(id => ({ id, pct: after[id] / c.Total * 100 })))}${legendRow(after)}` : ""}
    <p class="tiny faint" style="margin:12px 0 0">${t("Sitze heute laut {0}", `<a href="${esc(c.Source)}" rel="noopener">${esc(c.SourceName)}</a>`)}${c.AsOf ? `, ${t("Stand {0}", /^\d{4}-\d\d-\d\d$/.test(c.AsOf) ? fmtDate(dayNum(c.AsOf)) : esc(c.AsOf))}` : ""}.</p></section>`;
}
function usResultsCard() {
  const U = D.usa, rows = [];
  const pres = (U.Results || []).find(r => r.Office === "president");
  const bar = (list, total) => `<div class="stack">${list.map(x => `<i style="width:${x.v / total * 100}%;background:${color(x.id)}"></i>`).join("")}</div>`;
  if (pres) {
    const ev = pres.Candidates.map(c => ({ id: c.Party, v: c.Electoral }));
    rows.push(`<div class="label" style="margin:0 0 6px">${t("Präsidentschaftswahl {0}", pres.Date.slice(0, 4))}</div>
      ${pres.Candidates.map(c => `<div class="row"><i class="dot" style="background:${color(c.Party)}"></i><span class="grow"><b>${esc(c.Name)}</b> <span class="faint">${esc(shortName(c.Party))}</span></span><span class="num">${pct(c.Pct)} %</span><b class="num" style="min-width:4.5em;text-align:right">${t("{0} WM", c.Electoral)}</b></div>`).join("")}
      ${bar(ev, 538)}<p class="tiny faint" style="margin:6px 0 14px">${t("Wahlleute (WM): {0} von 538, Mehrheit ab 270.", ev.map(x => x.v).join(" : "))} <a href="${esc(pres.Source)}" rel="noopener">${esc(pres.SourceName)}</a></p>`);
  }
  for (const office of ["house", "senate"]) {
    const r = (U.Results || []).find(x => x.Office === office);
    if (!r) continue;
    rows.push(`<div class="label" style="margin:0 0 6px">${office === "house" ? t("Repräsentantenhaus {0}", r.Date.slice(0, 4)) : t("Senat {0}", r.Date.slice(0, 4))}</div>
      ${r.Parties.map(p => `<div class="row"><i class="dot" style="background:${color(p.Party)}"></i><span class="grow">${esc(D.parties[p.Party]?.name || "")}</span>${p.Pct != null ? `<span class="num">${pct(p.Pct)} %</span>` : ""}<b class="num" style="min-width:4.5em;text-align:right">${office === "senate" && p.Won != null ? (p.Won ? t("{0} gewonnen", p.Won) : "–") : t("{0} Sitze", p.Seats)}</b></div>`).join("")}
      <p class="tiny faint" style="margin:6px 0 14px">${office === "senate" ? t("{0} von 100 Sitzen standen zur Wahl. Stimmenanteil über alle Senatswahlen.", r.Up) + " " : t("Stimmenanteil landesweit über alle Wahlkreise.") + " "}<a href="${esc(r.Source)}" rel="noopener">${esc(r.SourceName)}</a></p>`);
  }
  return rows.length ? `<section class="card glass" data-grow="list">${cardTitle("ballot", t("Letzte Wahlen"))}${rows.join("")}</section>` : "";
}
function usApprovalCard(a) {
  const P0 = D.usa.President;
  const ap = a.trend.find(s => s.id === US.APPROVE)?.pct, dis = a.trend.find(s => s.id === US.DISAPPROVE)?.pct;
  const net = ap != null && dis != null ? ap - dis : null;
  return `<section class="card glass">${cardTitle("people", t("Präsident"), a.stale ? t("historisch") : "")}
    <div class="facts" style="margin-bottom:14px"><div class="fact"><b>${esc(P0.Name)}</b><small>${t("seit {0}", fmtDate(dayNum(P0.Since)))}</small></div>
      ${net != null ? `<div class="fact"><b style="color:${net >= 0 ? "var(--up)" : "var(--down)"}">${net >= 0 ? "+" : "−"}${pct(Math.abs(net))}</b><small>${t("Saldo Zustimmung")}</small></div>` : ""}</div>
    ${usBars(a, 2, t("Weiß nicht"))}${usFoot(a)}</section>`;
}
function usPrimaryCard(a) {
  const party = a.src.Party;
  return `<section class="card glass">${cardTitle("chart", t("Vorwahlen {0}: {1}", a.src.Year, esc(D.parties[party]?.name || "")), a.stale ? t("historisch") : "")}
    ${usBars(a)}${usFoot(a)}</section>`;
}
function usGenericCard(a) {
  const res = (D.usa.Results || []).find(r => r.Office === "house" && +r.Date.slice(0, 4) === a.src.Cycle);
  const past = res && dayNum(res.Date) <= today;
  return `<section class="card glass">${cardTitle("chart", t("Kongresswahl-Umfrage {0}", a.src.Cycle), past ? t("vor der Wahl") : "")}
    ${usBars(a, 2)}
    ${past ? `<div class="status na"><span class="ico">i</span><span><b>${t("Ergebnis {0}", fmtDate(dayNum(res.Date)))}: ${res.Parties.filter(p => p.Pct != null).map(p => `${esc(shortName(p.Party))} ${pct(p.Pct)} %`).join(" · ")}</b>
      <small>${t("Letzter Stand der Umfragen vor der Wahl. Umfragen für die nächste Wahl erscheinen hier, sobald sie veröffentlicht werden.")}</small></span></div>` : ""}
    <p class="tiny faint" style="margin:10px 0 0">${t("„Generic Ballot“: Welche Partei würden Sie bei der Wahl zum Repräsentantenhaus wählen? Ohne Kandidatennamen.")}</p>${usFoot(a)}</section>`;
}
function usPollTable() {
  const rows = [];
  for (const [key, src] of Object.entries(D.usa.Polls || {})) for (const p of src.Polls.slice(-12)) rows.push({ key, src, p, t: dayNum(p.Date) });
  rows.sort((x, y) => y.t - x.t);
  const label = { approval: t("Zustimmung"), generic: t("Kongress"), primaryD: t("Vorwahl D"), primaryR: t("Vorwahl R") };
  return `<section class="card glass span-all">${cardTitle("list", t("Neueste Umfragen"), t("Angaben in %"))}
    <div class="table-wrap"><table class="heat-table"><thead><tr><th>${t("Institut")}</th><th>${t("Datum")}</th><th>${t("Frage")}</th><th>${t("Ergebnis")}</th><th>${t("Befragte")}</th></tr></thead><tbody>
    ${rows.slice(0, 24).map(({ key, p, t: day }) => {
      const res = Object.entries(p.Results).map(([id, v]) => ({ id: +id, v })).sort((a, b) => b.v - a.v).slice(0, 4);
      return `<tr><td>${p.Url ? `<a href="${esc(p.Url)}" rel="noopener">${esc(p.Pollster)}</a>` : esc(p.Pollster)}${p.Sponsors?.length ? `<br><span class="tiny faint">${esc(p.Sponsors.join(", "))}</span>` : ""}</td><td>${fmtDate(day)}</td><td>${label[key]}</td>
        <td>${res.map(r => `<i class="dot" style="background:${color(r.id)}"></i> ${esc(shortName(r.id))} <b class="num">${pct(r.v, 0)}</b>`).join(" · ")}</td><td class="num">${p.N ? p.N.toLocaleString(LOCALE) : "–"}${p.Population ? ` ${esc(p.Population.toUpperCase())}` : ""}</td></tr>`;
    }).join("")}</tbody></table></div>
    <p class="tiny faint" style="margin:10px 0 0">${t("LV: wahrscheinliche Wähler, RV: registrierte Wähler, A: Erwachsene. Ohne interne und von Parteien beauftragte Umfragen.")}</p></section>`;
}

function usGovernorsCard() {
  const G = D.usa.Governors;
  if (!G?.States || !D.maps?.usa) return "";
  const counts = {};
  for (const g of Object.values(G.States)) counts[g.Party] = (counts[g.Party] || 0) + 1;
  const map = mapSVG("usa", code => (G.States[code] ? color(G.States[code].Party) : null), () => null,
    code => { const g = G.States[code]; return g ? `${g.State}: ${g.Name} (${D.parties[g.Party]?.name || ""})` : code === "DC" ? "Washington, D.C." : code; });
  return `<section class="card glass span-2" data-grow="map">${cardTitle("map", t("Gouverneure"), t("Partei des Gouverneurs"))}${map}
    <div class="legend" style="justify-content:center">${[US.DEM, US.REP, US.IND].filter(id => counts[id]).map(id => `<span><i class="dot" style="background:${color(id)}"></i>${esc(D.parties[id]?.name || "")} <b class="num">${counts[id]}</b></span>`).join("")}</div>
    <p class="tiny faint" style="margin:10px 0 0">${t("Washington, D.C. hat keinen Gouverneur.")} <a href="${esc(G.Source)}" rel="noopener">${esc(t(G.SourceName))}</a></p></section>`;
}

PAGES.usa = () => {
  if (!D.usa) return pageHead(t("USA"), t("Präsident, Senat und Repräsentantenhaus")) + (D.usaState === "failed" ? `<p class="empty">${t("Daten nicht verfügbar")}</p>` : `<div class="loading"><div class="spinner"></div></div>`);
  usRegister();
  const U = D.usa, ap = usAnalytics("approval"), gen = usAnalytics("generic"), pd = usAnalytics("primaryD"), pr = usAnalytics("primaryR");
  const next = U.NextElection, nt = next && dayNum(next.Date);
  const res = (U.Results || []).find(r => r.Office === "house"), sworn = res && dayNum(`${+res.Date.slice(0, 4) + 1}-01-03`);
  const chips = [];
  if (sworn && today < sworn) chips.push(`<span class="chip">${t("Neuer Kongress")}<small>${t("in {0} Tagen", sworn - today)} · ${fmtDate(sworn, { day: "numeric", month: "short" })}</small></span>`);
  if (nt) chips.push(`<span class="chip">${next.President ? t("Präsident, Repräsentantenhaus, Senat") : t("Repräsentantenhaus, Senat")}<small>${t("in {0} Tagen", nt - today)} · ${fmtDate(nt)}</small></span>`);
  return pageHead(t("USA"), t("Präsident, Senat und Repräsentantenhaus")) +
    `<div class="next-elections"><span class="label">${t("Nächste Wahlen")}</span><div class="chips">${chips.join("")}</div></div>` +
    sections("#/usa", [
      ["praesident", t("Präsident"), () => (ap ? usApprovalCard(ap) : "") + usResultsCard() + (ap ? usHistoryCard(ap, t("Zustimmung im Verlauf")) : "")],
      ["kongress", t("Kongress"), () => usChamberCard("senate") + usChamberCard("house") + (gen ? usGenericCard(gen) : "")],
      ["gouverneure", t("Gouverneure"), usGovernorsCard],
      ...(pd || pr ? [["vorwahlen", t("Vorwahlen"), () => [pd, pr].filter(Boolean).map(usPrimaryCard).join("") +
        (pd ? usHistoryCard(pd, t("Vorwahlen {0}: {1}", pd.src.Year, esc(D.parties[US.DEM].name))) : "") + (pr ? usHistoryCard(pr, t("Vorwahlen {0}: {1}", pr.src.Year, esc(D.parties[US.REP].name))) : "")]] : []),
      ["umfragen", t("Umfragen"), () => `${usPollTable()}
      <section class="card glass span-all">${cardTitle("info", t("Quellen und Methode"))}
        <p class="small muted" style="margin:0 0 8px">${t("Der Trend ist derselbe gewichtete Umfragenschnitt wie für alle Parlamente in Votum: je Institut die neueste Umfrage der letzten 45 Tage, gewichtet nach Alter (Halbwertszeit 14 Tage) und Stichprobe. Werte in Prozent der Befragten; der Rest sind Unentschlossene und andere.")}</p>
        <ul class="small">${(U.Sources || []).map(s => `<li>${esc(t(s.Use))}: <a href="${esc(s.Url)}" rel="noopener">${esc(s.Name)}</a>${s.License ? ` (${esc(s.License)})` : ""}</li>`).join("")}</ul>
        <p class="tiny faint" style="margin:6px 0 0">${t("Aktualisiert {0}", new Date(U.Updated).toLocaleString(LOCALE, { dateStyle: "medium", timeStyle: "short" }))}</p></section>`],
    ], route().raw);
};

PAGES.analysen = () => {
  const options = [...D.byParl.keys()].filter(id => { const a = analytics(id); return a && !a.stale; })
    .sort((x, y) => (isGerman(y) - isGerman(x)) || (x === BUNDESTAG ? -1 : y === BUNDESTAG ? 1 : parliamentName(x).localeCompare(parliamentName(y), LOCALE)));
  if (!options.includes(insightParl)) insightParl = options[0];
  const a = analytics(insightParl);
  const select = `<select class="pick" id="parlPick" aria-label="${t("Parlament")}">${options.map(id => `<option value="${id}" ${id === insightParl ? "selected" : ""}>${esc(parliamentName(id))}</option>`).join("")}</select>`;
  const momentum = momentumCard(a);
  const stats = instituteStats(insightParl);
  if (!stats.some(s => s.inst === insightInst)) insightInst = stats[0]?.inst ?? null;
  const st = stats.find(s => s.inst === insightInst);
  const effects = st ? st.effects.filter(e => a.trend.some(t => t.id === e.id)).sort((x, y) => (a.trend.find(t => t.id === y.id)?.pct || 0) - (a.trend.find(t => t.id === x.id)?.pct || 0)).slice(0, 9) : [];
  const emax = Math.max(1.5, ...effects.map(e => Math.abs(e.pct)));
  const house = `<section class="card glass">${cardTitle("target", t("Hauseffekte"), t("letzte 12 Monate"))}
    <label class="inst-pick"><span class="small muted">${t("Institut")}</span><select class="pick" id="instPick" aria-label="${t("Institut")}">${stats.map(s => `<option value="${s.inst}" ${s.inst === insightInst ? "selected" : ""}>${esc(D.institutes[s.inst])} (${s.n})</option>`).join("")}</select></label>
    ${effects.map(e => `<div class="div-row"><span class="ellip">${esc(shortName(e.id))}</span><span class="div-track"><i style="background:${color(e.id)};${e.pct >= 0 ? `left:50%;width:${e.pct / emax * 50}%` : `right:50%;width:${-e.pct / emax * 50}%`}"></i></span><span class="v">${e.pct > 0 ? "+" : e.pct < 0 ? "−" : "±"}${pct(Math.abs(e.pct))}</span></div>`).join("") || `<p class="muted small">${t("Keine Umfragen in den letzten zwölf Monaten.")}</p>`}
    ${note(`${t("Mittlere Abweichung der Umfragen von {0} vom Wahltrend am jeweiligen Tag.", esc(D.institutes[insightInst] || t("diesem Institut")))}`)}</section>`;
  const consensus = `<section class="card glass" data-grow="list">${cardTitle("people", t("Nähe zum Konsens"))}
    <div class="rows split">${[...stats].sort((x, y) => x.mad - y.mad).map(s => `<div class="row"><span class="grow ellip">${esc(D.institutes[s.inst])}<br><small class="faint">${t("{0} Umfragen · zuletzt {1}", s.n, fmtDate(s.last))}</small></span>
      <span class="num"><b>${pct(Math.max(0, 100 - 25 * s.mad), 0)}</b><small class="faint"> / 100</small></span></div>`).join("")}</div>
    ${note(`${t("100 minus 25 × mittlere absolute Abweichung vom Trend. Wer nah am Konsens liegt, muss nicht richtiger liegen.")}`)}</section>`;
  // Biggest 30-day moves across all German parliaments.
  const moves = [];
  for (const id of [BUNDESTAG, ...STATE_IDS]) { const x = analytics(id); if (x && !x.stale) for (const m of x.momentum) if (Math.abs(m.d30) >= 0.5) moves.push({ ...m, parl: id }); }
  moves.sort((x, y) => Math.abs(y.d30) - Math.abs(x.d30));
  const winners = `<section class="card glass">${cardTitle("trend", t("Gewinner und Verlierer"), t("30 Tage, alle Parlamente"))}
    <div class="rows">${moves.slice(0, 8).map(m => `<a class="row" href="#/p/${m.parl}"><span class="pill" style="background:${color(m.id)};color:${textOn(m.id)}">${esc(shortName(m.id))}</span>
      <span class="grow ellip">${esc(parliamentName(m.parl))}</span>${delta(m.d30)}</a>`).join("") || `<p class="muted small">${t("Keine Veränderungen über 0,5 Punkte.")}</p>`}</div></section>`;
  return pageHead(t("Analysen"), t("Prognosen, Momentum, Institute, Wählerwanderung und Vergleiche"), select) +
    sections("#/analysen", [
      ["trends", t("Trends"), () => momentum + winners + flowCard(a) + forecastsSection() + historyCard(a, historyRange[insightParl] || "1J")],
      ["institute", t("Institute"), () => house + spreadCard(a) + accuracyCard() + consensus + volumeCard(a)],
      ["vergleiche", t("Vergleiche"), () => bundLaenderCard() + governmentBonusCard() + europeCompareCard() + agreementCard()],
    ], route().raw) + footNote();
};

// MARK: - Analysen (rules agreed with the app; Votum/docs/analysen-methode.md)

/** Forecast cards for every German election within FORECAST_DAYS, by date; otherwise a note when the next one starts. */
function forecastsSection() {
  const list = [BUNDESTAG, ...STATE_IDS].map(id => ({ id, e: imminentElection(id) })).filter(x => x.e).sort((x, y) => x.e.t - y.e.t);
  if (list.length) return list.map(x => forecastCard(analytics(x.id), true)).join("");
  const next = D.elections.filter(e => (e.parl === BUNDESTAG || DE[e.parl]?.code) && e.precision === "day" && e.t >= today).sort((x, y) => x.t - y.t)[0];
  if (!next) return "";
  return `<section class="card glass">${cardTitle("target", t("Prognose zur Wahl"))}
    <p class="small" style="margin:0">${t("Die Prognose erscheint {0} Tage vor einer Wahl in Deutschland.", FORECAST_DAYS)}</p>
    <a class="row" href="#/p/${next.parl}" style="margin-top:10px"><span class="grow"><b>${esc(parliamentName(next.parl))}</b><br><small class="muted">${t("Wahl am {0}", fmtDate(next.t, { day: "numeric", month: "long", year: "numeric" }))}</small></span>
      <span class="small muted">${t("ab {0}", fmtDate(next.t - FORECAST_DAYS))}</span><span class="chev">›</span></a></section>`;
}

/** Share of one party in a list of shares, CDU and CSU counted as Union. */
const shareOf = (shares, id) => shares.filter(s => canonical(s.id) === canonical(id)).reduce((t, s) => t + s.pct, 0);
const signed = (v, d = 1) => { const r = Math.round(v * 10 ** d) / 10 ** d; return `${r > 0 ? "+" : r < 0 ? "−" : "±"}${pct(Math.abs(r), d)}`; };

/** Momentum over 28 days with a z-test against the usual scatter of single polls around the trend. */
function momentumSignificance(a, days = 28) {
  const key = "momz:" + a.parl;
  if (cache.has(key)) return cache.get(key);
  const s = a.surveys, then = today - days, before = trend(s, then);
  const k = at => new Set(s.filter(x => x.t <= at && x.t >= at - 45).map(x => x.inst)).size;
  const kNow = k(today), kThen = k(then);
  const refs = new Map(), sq = new Map();
  for (const x of s) {
    if (x.t <= today - 365 || x.t > today) continue;
    const ref = refs.get(x.t) ?? (refs.set(x.t, trend(s, x.t)), refs.get(x.t));
    for (const r of x.results) {
      const m = ref.find(y => y.id === r.id);
      if (!m) continue;
      const q = sq.get(r.id) || [0, 0];
      q[0] += (r.pct - m.pct) ** 2; q[1]++; sq.set(r.id, q);
    }
  }
  const out = a.trend.filter(x => x.id !== P.others).map(x => {
    const old = before.find(y => y.id === x.id);
    if (!old || !kNow || !kThen) return null;
    const q = sq.get(x.id), sigma = Math.max(0.5, q ? Math.sqrt(q[0] / q[1]) : 0.5);
    const d = x.pct - old.pct, se = sigma * Math.sqrt(1 / kNow + 1 / kThen);
    return { id: x.id, d, z: d / se, sigma };
  }).filter(Boolean).sort((x, y) => Math.abs(y.z) - Math.abs(x.z));
  cache.set(key, out);
  return out;
}
function momentumCard(a) {
  const list = momentumSignificance(a).slice(0, 10), max = Math.max(1.5, ...list.map(m => Math.abs(m.d)));
  return `<section class="card glass">${cardTitle("bolt", t("Momentum"), t("4 Wochen"))}
    ${list.map(m => { const sig = Math.abs(m.z) >= 1.96;
      return `<a class="div-row" href="${partyLink(m.id)}" style="color:inherit;text-decoration:none"><span class="ellip">${esc(shortName(m.id))}</span>
      <span class="div-track"><i style="background:${color(m.id)};opacity:${sig ? 1 : .35};${m.d >= 0 ? `left:50%;width:${m.d / max * 50}%` : `right:50%;width:${-m.d / max * 50}%`}"></i></span>
      <span class="v">${signed(m.d)}<small class="sig ${sig ? (m.d > 0 ? "up" : "down") : ""}">${sig ? t("deutlich") : t("Rauschen")}</small></span></a>`; }).join("") || `<p class="muted small">${t("Zu wenige Umfragen für einen Verlauf.")}</p>`}
    ${note(`${t("Veränderung im Wahltrend über 28 Tage. „Deutlich“ heißt: größer als das 1,96-Fache des Standardfehlers aus der üblichen Streuung einzelner Umfragen um den Trend (letzte 12 Monate) und der Zahl der Institute.")}`)}</section>`;
}

/** Arithmetic net shifts: every loss is split among the gainers in proportion to their gains. Not a voter survey. */
/** Net change per party (percentage points, Sonstige last) and the flows between them. */
function netChanges(a, days = 90) {
  const now = a.trend, before = trend(a.surveys, today - days);
  // Only parties listed at both dates are compared; one listed at just one date counts as Sonstige on both sides.
  const shared = now.filter(s => s.id !== P.others && before.some(b => b.id === s.id)).map(s => s.id);
  const share = (list, id) => list.find(s => s.id === id)?.pct || 0, rest = list => 100 - shared.reduce((t, id) => t + share(list, id), 0);
  const d = [...shared.map(id => ({ id, d: share(now, id) - share(before, id) })), { id: P.others, d: rest(now) - rest(before) }];
  const gain = d.reduce((t, x) => t + Math.max(0, x.d), 0), flows = [];
  if (gain) for (const l of d) if (l.d < 0) for (const g of d) if (g.d > 0) flows.push({ from: l.id, to: g.id, v: -l.d * g.d / gain });
  return { deltas: d, flows: flows.filter(f => f.v >= 0.1).sort((x, y) => y.v - x.v) };
}
function flowCard(a) {
  const { deltas, flows } = netChanges(a);
  const changes = `<div class="flow-deltas">${deltas.map(x => `<span class="flow-delta"><i class="dot" style="background:${color(x.id)}"></i>${esc(shortName(x.id))} <b class="num delta ${Math.abs(x.d) < 0.05 ? "flat" : x.d > 0 ? "up" : "down"}">${Math.abs(x.d) < 0.05 ? "±0" : (x.d > 0 ? "+" : "−") + pct(Math.abs(x.d))}</b></span>`).join("")}</div>`;
  if (!flows.length) return `<section class="card glass">${cardTitle("people", t("Wählerwanderung"), t("90 Tage"))}${changes}<p class="muted small">${t("Keine Verschiebungen über 0,1 Punkte.")}</p></section>`;
  const W = 320, gap = 8, scaleH = 150, total = flows.reduce((t, f) => t + f.v, 0), k = scaleH / total;
  const side = key => { const m = new Map(); for (const f of flows) m.set(f[key], (m.get(f[key]) || 0) + f.v); return [...m].sort((x, y) => y[1] - x[1]); };
  const left = side("from"), right = side("to");
  const H = scaleH + gap * (Math.max(left.length, right.length) - 1) + 4;
  const place = list => { let y = 2; const pos = new Map(); for (const [id, v] of list) { pos.set(id, { y, h: v * k, used: 0 }); y += v * k + gap; } return pos; };
  const L = place(left), R = place(right), x0 = 74, x1 = W - 74;
  let bands = "";
  for (const f of flows) {
    const a0 = L.get(f.from), b0 = R.get(f.to), h = f.v * k, ya = a0.y + a0.used, yb = b0.y + b0.used;
    a0.used += h; b0.used += h;
    const mx = (x0 + x1) / 2;
    bands += `<path d="M${x0},${ya}C${mx},${ya} ${mx},${yb} ${x1},${yb}L${x1},${yb + h}C${mx},${yb + h} ${mx},${ya + h} ${x0},${ya + h}Z" fill="${color(f.from)}" opacity=".38"><title>${esc(shortName(f.from))} → ${esc(shortName(f.to))}: ${pct(f.v)}</title></path>`;
  }
  const nodes = (pos, x, anchor) => [...pos].map(([id, p]) => `<rect x="${anchor === "end" ? x - 6 : x}" y="${p.y}" width="6" height="${Math.max(1.5, p.h)}" rx="2" fill="${color(id)}"/>
    <text x="${anchor === "end" ? x - 10 : x + 10}" y="${p.y + p.h / 2 + 4}" text-anchor="${anchor}" class="flow-label">${esc(shortName(id))}</text>`).join("");
  return `<section class="card glass">${cardTitle("people", t("Wählerwanderung"), t("90 Tage"))}
    ${changes}<svg class="sankey" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("Wählerwanderung")}">${bands}${nodes(L, x0, "end")}${nodes(R, x1, "start")}</svg>
    <div class="rows" style="margin-top:8px">${flows.slice(0, 5).map(f => `<div class="row small"><span class="grow"><i class="dot" style="background:${color(f.from)}"></i> ${esc(shortName(f.from))} → <i class="dot" style="background:${color(f.to)}"></i> ${esc(shortName(f.to))}</span><b class="num">${pct(f.v)}</b></div>`).join("")}</div>
    ${note(`${t("Methode: Wahltrend heute verglichen mit vor 90 Tagen. Jede Partei zählt nur in den Umfragen, die sie ausweisen, und nur, wenn sie zu beiden Zeitpunkten ausgewiesen ist; Sonstige ist der Rest bis 100. Verluste werden anteilig auf die Gewinner verteilt (Verlust × Gewinn ÷ Summe aller Gewinne). Rechnerische Netto-Verschiebung in Prozentpunkten, keine Wählerbefragung.")} ${t("Oben die Veränderung jeder Partei; Flüsse unter 0,1 Punkten sind nicht gezeichnet.")}`)}</section>`;
}

function accuracyCard() {
  const list = instituteAccuracy(), weights = accuracyWeights(list);
  if (!list.length) return "";
  return `<section class="card glass" data-grow="list">${cardTitle("target", t("Trefferquote der Institute"))}<div class="rows split">
    ${list.slice(0, 12).map(x => `<div class="row"><span class="grow ellip"><b>${esc(D.institutes[x.inst] || "?")}</b><br><small class="muted">${t("Ø {0} Punkte daneben", pct(x.mae))} · ${x.elections === 1 ? t("1 Wahl") : t("{0} Wahlen", x.elections)}</small></span>
      ${weights.has(x.inst) ? `<span class="num small muted" title="${t("Gewicht in der Prognose")}">×${pct(weights.get(x.inst), 2)}</span>` : ""}</div>`).join("")}</div>
    ${note(`${t("Letzte Umfrage jedes Instituts in den 21 Tagen vor einer Wahl, verglichen mit dem amtlichen Ergebnis (Parteien ab 3 %). ×: Gewicht in der Prognose, ab zwei gemessenen Wahlen.")}`)}</section>`;
}

/** Spread of the institutes: latest poll per institute in 45 days, parties ≥ 3 %, at least 3 institutes. */
function spreadCard(a) {
  const latest = new Map();
  for (let i = a.surveys.length - 1; i >= 0 && a.surveys[i].t >= today - 45; i--) if (a.surveys[i].t <= today && !latest.has(a.surveys[i].inst)) latest.set(a.surveys[i].inst, a.surveys[i]);
  if (latest.size < 3) return "";
  const rows = a.trend.filter(s => s.id !== P.others && s.pct >= 3).map(s => {
    const v = [...latest.values()].map(x => shareOf(x.results, s.id)).filter(x => x > 0);
    if (v.length < 3) return null;
    const m = v.reduce((t, x) => t + x, 0) / v.length;
    return { id: s.id, min: Math.min(...v), max: Math.max(...v), sd: Math.sqrt(v.reduce((t, x) => t + (x - m) ** 2, 0) / v.length) };
  }).filter(Boolean);
  if (!rows.length) return "";
  const top = Math.max(...rows.map(r => r.max)) + 2, mean = rows.reduce((t, r) => t + r.sd, 0) / rows.length;
  return `<section class="card glass">${cardTitle("chart", t("Streuung der Institute"), t("Ø {0} Punkte", pct(mean)))}
    ${rows.map(r => `<div class="spread-row"><span class="ellip">${esc(shortName(r.id))}</span><span class="spread-track"><i style="left:${r.min / top * 100}%;width:${Math.max(1, (r.max - r.min) / top * 100)}%;background:${color(r.id)}"></i></span><span class="num small">${pct(r.min, 0)}–${pct(r.max, 0)}<small class="faint"> σ ${pct(r.sd)}</small></span></div>`).join("")}
    ${note(`${t("Neueste Umfrage von {0} Instituten aus den letzten 45 Tagen: Spanne von niedrigstem bis höchstem Wert und Standardabweichung je Partei.", latest.size)}`)}</section>`;
}

function volumeCard(a) {
  const now = new Date(today * DAY), months = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); months.push({ y: d.getUTCFullYear(), m: d.getUTCMonth(), n: 0 }); }
  const year = a.surveys.filter(s => s.t > today - 365 && s.t <= today), per = new Map();
  for (const s of a.surveys) { const d = new Date(s.t * DAY), m = months.find(x => x.y === d.getUTCFullYear() && x.m === d.getUTCMonth()); if (m) m.n++; }
  for (const s of year) per.set(s.inst, (per.get(s.inst) || 0) + 1);
  const max = Math.max(1, ...months.map(m => m.n)), insts = [...per].sort((x, y) => y[1] - x[1]).slice(0, 6);
  return `<section class="card glass">${cardTitle("calendar", t("Umfragevolumen"), t("{0} in 12 Monaten", year.length))}
    <div class="mini-bars">${months.map(m => `<div title="${m.n}"><span class="num tiny faint">${m.n || ""}</span><i style="height:${m.n / max * 100}%"></i><small>${new Date(Date.UTC(m.y, m.m, 1)).toLocaleDateString(LOCALE, { month: "narrow", timeZone: "UTC" })}</small></div>`).join("")}</div>
    <div class="rows split" style="margin-top:12px">${insts.map(([inst, n]) => `<div class="row small"><span class="grow ellip">${esc(D.institutes[inst] || "?")}</span><b class="num">${n}</b></div>`).join("")}</div></section>`;
}

/** Vote share of the governing parties now versus at the last election, for every German parliament with a known result. */
function governmentBonusCard() {
  const rows = [BUNDESTAG, ...STATE_IDS].map(id => {
    const a = analytics(id), gov = rulesFor(id).gov, r = D.results.filter(x => x.parl === id).sort((x, y) => y.t - x.t)[0];
    if (!a || a.stale || !gov?.length || !r) return null;
    const ids = [...new Set(gov.map(canonical))];
    const then = ids.reduce((t, g) => t + shareOf(r.shares, g), 0), now = ids.reduce((t, g) => t + shareOf(a.trend, g), 0);
    return { id, ids, then, now, d: now - then, days: today - r.t };
  }).filter(Boolean).sort((x, y) => y.d - x.d);
  if (!rows.length) return "";
  const max = Math.max(2, ...rows.map(r => Math.abs(r.d)));
  return `<section class="card glass" data-grow="list">${cardTitle("ballot", t("Regierungsbonus"), t("seit der letzten Wahl"))}
    ${rows.map(r => `<a class="div-row gov-row" href="#/p/${r.id}" style="color:inherit;text-decoration:none"><span class="ellip">${r.ids.map(id => `<i class="dot" style="background:${color(id)}"></i>`).join("")} ${esc(r.id === BUNDESTAG ? t("Bund") : DE[r.id].code)}</span>
      <span class="div-track"><i style="background:${r.d >= 0 ? "var(--up)" : "var(--down)"};${r.d >= 0 ? `left:50%;width:${r.d / max * 50}%` : `right:50%;width:${-r.d / max * 50}%`}"></i></span>
      <span class="v" title="${pct(r.then)} → ${pct(r.now)} · ${t("{0} Tage seit der Wahl", r.days)}">${signed(r.d)}</span></a>`).join("")}
    ${note(`${t("Summe der Regierungsparteien im Wahltrend minus ihr gemeinsames Ergebnis bei der letzten Wahl, in Prozentpunkten.")}`)}</section>`;
}

let bvlParty = P.afd;
/** Party strength in each Land relative to the Bundestag trend. */
function bundLaenderCard() {
  const bund = analytics(BUNDESTAG);
  if (!bund || !D.maps?.germany) return "";
  const parties = bund.trend.filter(s => s.id !== P.others && s.pct >= 3).map(s => s.id);
  if (!parties.some(id => canonical(id) === canonical(bvlParty))) bvlParty = parties[0];
  const base = shareOf(bund.trend, bvlParty), diff = {};
  for (const id of STATE_IDS) { const a = analytics(id); diff[DE[id].code] = a && !a.stale ? { id, v: shareOf(a.trend, bvlParty), d: shareOf(a.trend, bvlParty) - base } : { id, v: null, d: null }; }
  const fill = code => { const x = diff[code]; if (!x || x.v == null) return null; const w = Math.round((0.18 + 0.82 * Math.min(1, Math.abs(x.d) / 10)) * 100); return `color-mix(in srgb, ${x.d >= 0 ? color(bvlParty) : "var(--text-3)"} ${w}%, transparent)`; };
  const map = mapSVG("germany", fill, code => (diff[code] ? `#/p/${diff[code].id}` : null), code => { const x = diff[code]; return x ? `${DE[x.id].name}: ${x.v == null ? "–" : `${pct(x.v)} % (${signed(x.d)})`}` : code; });
  const list = Object.values(diff).sort((x, y) => (y.d ?? -999) - (x.d ?? -999));
  const select = `<select class="pick" id="bvlPick" aria-label="${t("Partei")}">${parties.map(id => `<option value="${id}" ${id === bvlParty ? "selected" : ""}>${esc(shortName(id))}</option>`).join("")}</select>`;
  return `<section class="card glass" data-grow="map">${cardTitle("map", t("Bund und Länder"))}
    <div style="margin-bottom:10px">${select} <span class="small muted">${t("Bund: {0} %", pct(base))}</span></div>${map}
    <div class="row tiny faint bvl-head" style="margin-top:10px"><span class="grow">${t("Land")}</span><span class="num">${t("Wahltrend")}</span><b class="num">${t("vs. Bund")}</b></div>
    <div class="rows split">${list.map(x => `<a class="row small" href="#/p/${x.id}"><span class="grow ellip">${DE[x.id].name}</span><span class="num muted">${x.v == null ? "–" : pct(x.v) + " %"}</span><b class="num" title="${t("vs. Bund")}">${x.v == null ? "–" : signed(x.d)}</b></a>`).join("")}</div>
    ${note(`${t("Wahltrend der Partei im Land minus Wahltrend im Bund, in Prozentpunkten. Kräftige Farbe: stärker als im Bund, grau: schwächer.")} ${t("Die Zahl ist der Abstand zum Bund, keine Veränderung über die Zeit.")}`)}</section>`;
}

// EU groups of German parties (EUGroup.group(for:) in the app).
function euGroupOf(id) {
  switch (canonical(id)) {
    case P.union: return "EPP"; case P.spd: return "SD"; case P.greens: case P.volt: return "GREENSEFA";
    case P.fdp: case P.fw: return "Renew"; case P.afd: return "ESN"; case P.left: return "Theleft"; default: return "NI";
  }
}
const EU_ORDER = ["Theleft", "SD", "GREENSEFA", "Renew", "EPP", "ECR", "PfE", "ESN", "NI"];
const euHex = g => "#" + (EU_GROUPS[g] || EU_GROUPS.NI)[2].toString(16).padStart(6, "0");
/** Matching keys for a party: short and long name, and the parts of the short name (split at / ( ) + - – and spaces),
    without accents, case or punctuation; parts need two characters. */
function partyAliases(short = "", name = "") {
  const norm = x => (x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const keys = new Set([norm(short), norm(name)]);
  for (const part of (short || "").split(/[\/()+\-–\s]+/)) { const k = norm(part); if (k.length >= 2) keys.add(k); }
  keys.delete("");
  return keys;
}
/** EP group strength across the EU: national trends mapped to groups, weighted by each country's EP seats. */
function europeGroups() {
  if (cache.has("eugroups")) return cache.get("eugroups");
  if (!D.eu) return null;
  const byName = Object.fromEntries(Object.entries(EU_GROUPS).map(([code, m]) => [m[0], code]));
  const facts = D.partyData?.Facts || {}, countries = [];
  for (const [cc, c] of Object.entries(D.eu.countries)) {
    const id = cc === "DE" ? BUNDESTAG : Number(Object.keys(D.countries).find(k => D.countries[k].Code === cc));
    const a = id != null && !Number.isNaN(id) ? analytics(id) : null;
    if (!a) continue;
    const byAlias = new Map();
    for (const p of [...c.parties].filter(p => p.g).sort((x, y) => (y.s || 0) - (x.s || 0))) for (const k of partyAliases(p.a, p.n)) if (!byAlias.has(k)) byAlias.set(k, p.g);
    // Wikidata first (parties.json), then the 2024 lists by normalised keys.
    const group = pid => {
      const wd = byName[facts[`${cc}:${D.parties[pid]?.short}`]?.europarty?.group];
      if (wd) return wd;
      for (const k of partyAliases(D.parties[pid]?.short, D.parties[pid]?.name)) if (byAlias.has(k)) return byAlias.get(k);
      return "NI";
    };
    countries.push({ cc, a, seats: c.parties.reduce((t, p) => t + (p.s || 0), 0), group: cc === "DE" ? euGroupOf : group });
  }
  // A country counts at a date when it has a poll in the 120 days before it.
  const counts = (c, when) => c.a.surveys.some(s => s.t <= when && s.t >= when - 120);
  const at = (when, list) => {
    const sums = Object.fromEntries(EU_ORDER.map(g => [g, 0]));
    let seats = 0;
    for (const c of list) {
      const tr = when === today ? c.a.trend : trend(c.a.surveys, when);
      if (!tr.length) continue;
      seats += c.seats;
      for (const s of tr) { const g = s.id === P.others ? "NI" : c.group(s.id); sums[g] += c.seats * s.pct / 100; }
    }
    return seats ? EU_ORDER.map(g => ({ id: g, pct: sums[g] / seats * 100 })) : [];
  };
  const now = new Date(today * DAY), dates = [];
  for (let i = 5; i >= 0; i--) dates.push(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1) / DAY);
  dates.push(today);
  const fixed = countries.filter(c => dates.every(d => counts(c, d))), current = countries.filter(c => counts(c, today));
  const out = { points: dates.map(t => ({ t, shares: at(t, fixed) })).filter(p => p.shares.length), countries: fixed.length, today: at(today, current), todayCountries: current.length };
  cache.set("eugroups", out);
  return out;
}
function europeCompareCard() {
  const e = europeGroups();
  if (!e || e.points.length < 2) return "";
  const nowShares = e.today, total = Object.values(D.eu.eu).reduce((t, n) => t + n, 0);
  // lineChart colours by party id: register the groups under temporary negative ids.
  const fid = g => -100 - EU_ORDER.indexOf(g);
  for (const g of EU_ORDER) D.colors[fid(g)] = (EU_GROUPS[g] || EU_GROUPS.NI)[2];
  const pts = e.points.map(p => ({ t: p.t, shares: p.shares.map(s => ({ id: fid(s.id), pct: s.pct })) }));
  return `<section class="card glass span-2">${cardTitle("globe", t("Europa-Vergleich"), t("6 Monate, {0} Länder", e.countries))}
    ${lineChart(pts, EU_ORDER.map(fid), { id: "eu-groups", height: 220 })}
    <div class="label" style="margin:12px 0 4px">${t("Heute, {0} Länder", e.todayCountries)}</div><div class="rows split">${EU_ORDER.map(g => { const v = nowShares.find(s => s.id === g)?.pct || 0, seat = (D.eu.eu[g] || 0) / total * 100;
      return `<a class="row small" href="#/eu/${g}"><i class="dot" style="background:${euHex(g)}"></i><span class="grow ellip">${esc(t(EU_GROUPS[g][0]))}</span><b class="num">${pct(v)} %</b><span class="num faint">${signed(v - seat)}</span><span class="chev">›</span></a>`; }).join("")}</div>
    ${note(`${t("Nationale Wahltrends, Parteien ihrer Fraktion im Europaparlament zugeordnet (Wikidata, sonst Listen der Europawahl 2024), je Land gewichtet mit seinen Sitzen. Ein Land zählt mit einer Umfrage in den 120 Tagen davor; der Verlauf nutzt nur Länder, die an allen Monatsersten zählen. Rechts: Abstand zum Sitzanteil 2024. Nicht zugeordnete Parteien zählen zu Fraktionslose & Sonstige.")}`)}</section>`;
}

// MARK: - EU groups, election calendar

function euGroupPage(code) {
  const meta = EU_GROUPS[code];
  if (!meta || !D.eu) return pageHead(t("Europaparlament")) + `<p class="empty">${t("Unbekannte Fraktion.")}</p>`;
  const seatsIn = p => (p.g === code ? p.s || 0 : 0);
  const name = cc => { try { return new Intl.DisplayNames([LOCALE], { type: "region" }).of(cc === "EL" ? "GR" : cc) || cc; } catch (e) { return cc; } };
  const members = Object.entries(D.eu.countries).map(([cc, c]) => ({ cc, parties: c.parties.filter(p => seatsIn(p) > 0).sort((a, b) => seatsIn(b) - seatsIn(a)) }))
    .filter(x => x.parties.length).map(x => ({ ...x, n: x.parties.reduce((s, p) => s + seatsIn(p), 0) })).sort((a, b) => b.n - a.n || name(a.cc).localeCompare(name(b.cc), LOCALE));
  const now = europeGroups()?.today.find(s => s.id === code)?.pct;
  return `<a class="back" href="#/ausland" data-back>‹ ${t("Zurück")}</a><div class="party-hero"><span class="party-badge" style="background:${euHex(code)};color:#fff">${esc(t(meta[0]))}</span><h1 style="margin:4px 0 0;font-size:1.35rem">${esc(t(meta[1]))}</h1>
    <div class="facts"><div class="fact"><b>${D.eu.eu[code] || 0}</b><small>${t("Sitze")}</small></div><div class="fact"><b>${members.length}</b><small>${t("Länder")}</small></div>
    <div class="fact"><b>${members.reduce((s, x) => s + x.parties.length, 0)}</b><small>${t("Parteien")}</small></div>${now != null ? `<div class="fact"><b>${pct(now)} %</b><small>${t("im EU-Trend")}</small></div>` : ""}</div></div>
    <div class="grid">${members.map(m => `<section class="card glass">${cardTitle("ballot", esc(name(m.cc)), t("{0} Sitze", m.n))}<div class="rows">
      ${m.parties.map(p => `<div class="row"><span class="grow"><b>${esc(p.a.trim())}</b>${p.n && p.n !== p.a ? `<br><small class="muted clamp2">${esc(p.n)}</small>` : ""}</span><span class="num small muted">${pct(p.p)} %</span><b class="num">${seatsIn(p)}</b></div>`).join("")}</div></section>`).join("")}
    <section class="card glass span-all"><p class="tiny faint" style="margin:0">${t("Nationale Listen der Europawahl 2024 mit Sitzen in dieser Fraktion (konstituierende Sitzung). Prozent: Ergebnis der Liste im eigenen Land. Spätere Fraktionswechsel sind nicht berücksichtigt. Quelle: Europäisches Parlament.")}</p></section></div>` + footNote();
}

PAGES.kalender = () => {
  const list = D.elections.filter(e => e.t >= today).sort((a, b) => a.t - b.t);
  const rows = list.map(e => {
    const a = analytics(e.parl), d = new Date(e.t * DAY);
    return `<a class="row cal" href="#/p/${e.parl}"><span class="cal-tile">${e.precision === "day" ? `<b>${d.getUTCDate()}</b><small>${fmtDate(e.t, { month: "short" })}</small>` : `<small>${e.precision === "month" ? fmtDate(e.t, { month: "short" }) : ""}</small><b class="yr">${d.getUTCFullYear()}</b>`}</span>
      <span class="grow"><b>${esc(parliamentName(e.parl))}</b><br><small class="muted">${esc(LANG === "de" && e.name ? e.name : t(e.parl === BUNDESTAG ? "Bundestagswahl" : isGerman(e.parl) ? "Landtagswahl" : "Parlamentswahl"))}${e.precision === "day" ? " · " + t("in {0} Tagen", e.t - today) : e.precision === "month" ? " · " + electionDate(e) : ""}</small></span>
      ${a?.leader && !a.stale ? `<span class="pill" style="background:${color(a.leader.id)};color:${textOn(a.leader.id)}">${esc(shortName(a.leader.id))}</span>` : ""}</a>`;
  }).join("");
  return pageHead(t("Wahlkalender"), t("{0} anstehende Wahlen in Deutschland und Europa", list.length)) + `<div class="grid"><section class="card glass span-all"><div class="rows split">${rows}</div>
    <p class="tiny faint" style="margin:10px 0 0">${t("Termine: Wikidata und Wahlleitungen, über den votum-data-Feed. Ungefähre Termine stehen mit Jahr oder Monat.")}</p></section></div>` + footNote();
};

// MARK: - Freiheitsbarometer (docs/freedom.json, Regeln dort unter "Method")

let freedomCountry = null, freedomFilter = "all", freedomCat = "", freedomLong = false;
const FREEDOM_SIGN = { restrict: -1, expand: 1, mixed: 0 };
const FREEDOM_FROM = 2015, FREEDOM_LONG_FROM = 2001;
const freedomFrom = () => freedomLong ? FREEDOM_LONG_FROM : FREEDOM_FROM;
const freedomText = o => (o && (LANG === "de" ? o.de : o.en || o.de)) || "";
const isoToday = () => new Date().toISOString().slice(0, 10);
/** Active on 31 Dec of the year (today for the current year): in force by then and not ended before. */
function freedomActive(e, year) {
  const cut = year >= new Date().getUTCFullYear() ? isoToday() : `${year}-12-31`;
  return !!e.inForce && e.inForce <= cut && (!e.until || e.until > cut);
}
function freedomIndex(list, year, withPending = false) {
  let net = 0, restrict = 0, expand = 0, n = 0;
  for (const e of list) if (freedomActive(e, year) || (withPending && freedomPending(e))) {
    n++; net += FREEDOM_SIGN[e.direction] * e.weight;
    if (e.direction === "restrict") restrict += e.weight; else if (e.direction === "expand") expand += e.weight;
  }
  return { net, restrict, expand, n };
}
const freedomPending = e => e.status === "proposed" || (e.status === "adopted" && (!e.inForce || e.inForce > isoToday()));
const fSigned = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v);
const FREEDOM_DIR = { restrict: ["Einschränkung", "▼"], expand: ["Stärkung", "▲"], mixed: ["Gemischt", "◆"] };
function freedomBadge(e) {
  const [label, sym] = FREEDOM_DIR[e.direction];
  return `<span class="f-badge f-${e.direction}"><span aria-hidden="true">${sym}</span> ${t(label)}</span>`;
}
/** Diverging balance bar: restrictions to the left, expansions to the right, net value as a marker. Common scale for comparison. */
function freedomGauge(v, scale, compact = false, pot = null) {
  const pctOf = x => (x / scale * 50).toFixed(2);
  const ghost = pot && (pot.restrict !== v.restrict || pot.expand !== v.expand);
  return `<div class="f-gauge${compact ? " compact" : ""}" role="img" aria-label="${esc(`${t("Bilanz")} ${fSigned(v.net)}: ${t("Einschränkungen")} −${v.restrict}, ${t("Stärkungen")} +${v.expand}`)}">
    <div class="f-track"><span class="f-arm f-restrict-bg" style="right:50%;width:${pctOf(v.restrict)}%"></span><span class="f-arm f-expand-bg" style="left:50%;width:${pctOf(v.expand)}%"></span>
      ${ghost && pot.restrict > v.restrict ? `<span class="f-ghost f-ghost-r" style="right:${(50 + v.restrict / scale * 50).toFixed(2)}%;width:${pctOf(pot.restrict - v.restrict)}%"></span>` : ""}${ghost && pot.expand > v.expand ? `<span class="f-ghost f-ghost-x" style="left:${(50 + v.expand / scale * 50).toFixed(2)}%;width:${pctOf(pot.expand - v.expand)}%"></span>` : ""}
      <span class="f-mid"></span>${ghost ? `<span class="f-pot" style="left:${(50 + pot.net / scale * 50).toFixed(2)}%"></span>` : ""}<span class="f-net" style="left:${(50 + v.net / scale * 50).toFixed(2)}%"></span></div>
    <div class="f-scale"><span>−${v.restrict}<span class="f-word"> ${t("Einschränkungen")}</span></span><b>${t("Bilanz")} ${fSigned(v.net)}${ghost ? ` <span class="f-potlabel" title="${t("möglich")}">→ <span class="f-word">${t("möglich")} </span>${fSigned(pot.net)}</span>` : ""}</b><span><span class="f-word">${t("Stärkungen")} </span>+${v.expand}</span></div></div>`;
}
/** The home country (setting under Mehr) leads the barometer; without one, Germany. */
function freedomHome(F) {
  const h = homeParl(); let c = h === BUNDESTAG ? "DE" : parliamentCode(h);
  if (c === "GB") c = "UK";
  return F.Countries[c] ? c : "DE";
}
function freedomCompare(F, compact = false) {
  const year = new Date().getUTCFullYear(), home = freedomHome(F);
  const others = Object.keys(F.Countries).filter(c => c !== home)
    .sort((x, y) => (x === "EU") - (y === "EU") || freedomText(F.Countries[x]).localeCompare(freedomText(F.Countries[y]), LOCALE));
  const rows = [home, ...others].map(c => { const l = F.Entries.filter(e => e.country === c); return { c, v: freedomIndex(l, year), p: freedomIndex(l, year, true) }; });
  const scale = Math.max(4, ...rows.map(r => Math.max(r.p.restrict, r.p.expand)));
  const row = r => `<${compact ? "a href=\"#/freiheit\" data-freedom-go" : "button type=\"button\" data-freedom"}="${r.c}" class="f-row${!compact && r.c === freedomCountry ? " on" : ""}"${compact ? "" : ` aria-pressed="${r.c === freedomCountry}"`}>
      <span class="f-country">${esc(freedomText(F.Countries[r.c]))}</span>${freedomGauge(r.v, scale, compact, r.p)}</${compact ? "a" : "button"}>`;
  // The start page shows the home country only; the comparison is one click away.
  if (compact) return `<div class="f-compare">${row(rows[0])}</div>`;
  return `<div class="f-compare"><p class="f-group">${t("Ihr Land")}</p>${row(rows[0])}<p class="f-group">${t("Weitere Länder")}</p>${rows.slice(1).map(row).join("")}</div>`;
}
const FREEDOM_YEARS = {};
function freedomChart(list, id = "freedomChart") {
  const last = new Date().getUTCFullYear(), years = [];
  for (let y = freedomFrom(); y <= last; y++) years.push({ y, ...freedomIndex(list, y) });
  const pot = freedomIndex(list, last, true), cur = years[years.length - 1];
  cur.pot = pot;
  FREEDOM_YEARS[id] = years;
  const step = v => Math.max(2, Math.ceil(v / 4 / 2) * 2);
  const upMax = Math.max(2, pot.expand, ...years.map(v => v.expand)), dnMax = Math.max(2, pot.restrict, ...years.map(v => v.restrict));
  const st = step(Math.max(upMax, dnMax)), top = Math.ceil(upMax / st) * st, bot = Math.ceil(dnMax / st) * st;
  const W = chartWidth(), L = 34, R = 8, T = 10, B = 26, H = Math.max(180, Math.min(260, (top + bot) * 12 + T + B));
  const y = v => T + (top - v) / (top + bot) * (H - T - B), bw = (W - L - R) / years.length, bar = Math.min(28, bw * .56);
  let grid = "";
  for (let v = -bot; v <= top; v += st) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--hair)" stroke-width="${v === 0 ? 1.5 : 1}"${v === 0 ? ' stroke-opacity="1" class="f-zero"' : ""}/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="f-axis">${v > 0 ? "+" + v : v < 0 ? "−" + -v : 0}</text>`;
  const cols = years.map((v, i) => {
    const cx = L + i * bw + bw / 2, x = cx - bar / 2;
    const up = v.expand ? `<path d="M${x},${y(0) - 1} V${y(v.expand) + 4} q0,-4 4,-4 h${bar - 8} q4,0 4,4 V${y(0) - 1} Z" class="f-expand-fill"/>` : "";
    const dn = v.restrict ? `<path d="M${x},${y(0) + 1} V${y(-v.restrict) - 4} q0,4 4,4 h${bar - 8} q4,0 4,-4 V${y(0) + 1} Z" class="f-restrict-fill"/>` : "";
    const gh = v.pot ? `${v.pot.expand > v.expand ? `<rect x="${x + 1}" y="${y(v.pot.expand)}" width="${bar - 2}" height="${y(v.expand) - y(v.pot.expand) - 2}" rx="4" class="f-ghostbar f-ghost-x"/>` : ""}${v.pot.restrict > v.restrict ? `<rect x="${x + 1}" y="${y(-v.restrict) + 2}" width="${bar - 2}" height="${y(-v.pot.restrict) - y(-v.restrict) - 2}" rx="4" class="f-ghostbar f-ghost-r"/>` : ""}` : "";
    const every = bw < 18 ? 5 : bw < 40 ? 2 : 1, isLast = i === years.length - 1, lbl = (v.y % every || (!isLast && every > 1 && years.length - 1 - i < every)) && !isLast ? "" : `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="f-axis">${v.y}</text>`;
    return `<g class="f-col" data-i="${i}" tabindex="0"><rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/>${up}${dn}${gh}${lbl}</g>`;
  }).join("");
  const line = years.map((v, i) => `${i ? "L" : "M"}${(L + i * bw + bw / 2).toFixed(1)},${y(v.net).toFixed(1)}`).join("");
  const dots = years.map((v, i) => `<circle cx="${(L + i * bw + bw / 2).toFixed(1)}" cy="${y(v.net).toFixed(1)}" r="4" class="f-dot"/>`).join("");
  const lastV = years[years.length - 1], lx = (L + (years.length - 1) * bw + bw / 2).toFixed(1);
  const potDot = pot.net !== lastV.net || pot.n !== lastV.n ? `<circle cx="${lx}" cy="${y(pot.net).toFixed(1)}" r="5" class="f-potdot"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" class="f-chart" id="${id}" role="img" aria-label="${t("Freiheitsindex nach Jahr")}">${grid}${cols}<path d="${line}" class="f-line"/>${dots}${potDot}</svg>
    <div class="f-legend"><span><i class="f-key f-expand-bg"></i>${t("Stärkungen (gewichtet)")}</span><span><i class="f-key f-restrict-bg"></i>${t("Einschränkungen (gewichtet)")}</span><span><i class="f-key-line"></i>${t("Bilanz")}</span>${potDot ? `<span><i class="f-key f-key-ghost"></i>${t("Möglich, wenn Beschlossenes und Geplantes in Kraft tritt (Bilanz {0})", fSigned(pot.net))}</span>` : ""}</div>
    <details class="f-table"><summary>${t("Als Tabelle")}</summary><table class="heat-table"><thead><tr><th>${t("Jahr")}</th><th>${t("Einschränkungen")}</th><th>${t("Stärkungen")}</th><th>${t("Bilanz")}</th><th>${t("Maßnahmen in Kraft")}</th></tr></thead><tbody>
      ${years.map(v => `<tr><td>${v.y}</td><td>−${v.restrict}</td><td>+${v.expand}</td><td><b>${fSigned(v.net)}</b></td><td>${v.n}</td></tr>`).join("")}</tbody></table></details>`;
}
function bindFreedom() {
  const tip = document.getElementById("tip");
  document.querySelectorAll("svg.f-chart").forEach(svg => bindFreedomChart(svg, tip));
}
function bindFreedomChart(svg, tip) {
  const show = (g, x, y) => {
    const v = (FREEDOM_YEARS[svg.id] || [])[Number(g.dataset.i)]; if (!v) return;
    svg.querySelectorAll(".f-col.hot").forEach(n => n.classList.remove("hot")); g.classList.add("hot");
    tip.innerHTML = `<b>${v.y}${v.y === new Date().getUTCFullYear() ? " · " + t("heute") : ""}</b>
      <div><span><i class="f-tipkey f-restrict-bg"></i>${t("Einschränkungen")}</span><span class="num">−${v.restrict}</span></div>
      <div><span><i class="f-tipkey f-expand-bg"></i>${t("Stärkungen")}</span><span class="num">+${v.expand}</span></div>
      <div><span><i class="f-tipkey f-line-bg"></i>${t("Bilanz")}</span><span class="num">${fSigned(v.net)}</span></div>
      <div class="tiny faint">${t("{0} Maßnahmen in Kraft", v.n)}</div>
      ${v.pot && v.pot.n !== v.n ? `<div class="f-tipsep"><span>${t("Möglich, wenn alles in Kraft tritt")}</span><span class="num">${fSigned(v.pot.net)}</span></div><div class="tiny faint">−${v.pot.restrict} / +${v.pot.expand}</div>` : ""}`;
    tip.hidden = false;
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 10, x + 14) + "px"; tip.style.top = Math.max(10, y - tip.offsetHeight - 12) + "px";
  };
  svg.querySelectorAll(".f-col").forEach(g => {
    g.addEventListener("pointermove", e => show(g, e.clientX, e.clientY));
    g.addEventListener("focus", () => { const b = g.getBoundingClientRect(); show(g, b.left + b.width / 2, b.top + 40); });
  });
  const hide = () => { tip.hidden = true; svg.querySelectorAll(".f-col.hot").forEach(n => n.classList.remove("hot")); };
  svg.addEventListener("pointerleave", hide); svg.addEventListener("focusout", hide);
}
const FREEDOM_STATUS = { in_force: "In Kraft", adopted: "Beschlossen, noch nicht in Kraft", proposed: "Im Verfahren", struck_down: "Vom Gericht gekippt", suspended: "Ausgesetzt", expired: "Ausgelaufen", replaced: "Abgelöst", ruling: "Gerichtsurteil" };
function freedomEntry(e, cats, draft, refs) {
  const date = d => fmtDate(dayNum(d));
  const dates = [t(e.status === "proposed" ? "Vorgelegt {0}" : e.status === "ruling" ? "Urteil vom {0}" : "Beschluss {0}", date(e.date)),
    e.inForceText ? t("in Kraft: {0}", e.inForceText) : e.inForce ? t("in Kraft ab {0}", date(e.inForce)) : "", e.until ? t("bis {0}", date(e.until)) : ""].filter(Boolean).join(" · ");
  return `<details class="f-entry f-edge-${e.direction}" id="f-${esc(e.id)}"><summary>
    <div class="f-meta">${freedomBadge(e)}<span class="f-chip">${t(FREEDOM_STATUS[e.status] || e.status)}</span><span class="tiny faint">${esc(freedomText(cats[e.category]))}${e.region ? " · " + esc(e.region) : ""}</span>
      <span class="f-weight" title="${t("Gewicht {0} von 3", e.weight)}">${e.weight ? `<span aria-hidden="true">${"●".repeat(e.weight)}${"○".repeat(3 - e.weight)}</span> ${t("Gewicht {0} von 3", e.weight)}` : t("zählt nicht")}</span></div>
    <h3>${esc(freedomText(e.title))}</h3>
    <p class="f-dates">${dates}</p></summary>
    <p class="f-sum">${esc(freedomText(e.summary))}</p>
    <ol class="f-src">${e.sources.map(s => `<li value="${refs.get(s.url)}"><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.label)}</a> <span class="faint">· ${t(s.kind === "official" ? "amtlich" : "unabhängig")}</span></li>`).join("")}</ol>
    ${draft && e.review ? `<p class="tiny f-review">${t("Zu prüfen")}: ${esc(e.review)}</p>` : ""}</details>`;
}
/** Short meter for the start page. */
function freedomTeaser() {
  const F = D.freedom; if (!F) return "";
  return `<section class="card glass">${cardTitle("shield", t("Freiheitsbarometer"), `<a href="#/freiheit">${t("Alle Einträge")} ›</a>`)}
    <p class="tiny muted" style="margin:0 0 10px">${t("Bilanz der geltenden Gesetze, die Grundrechte einschränken oder stärken. Gewichtet nach Reichweite, mit Quellen.")}</p>${freedomCompare(F, true)}
    <p class="tiny faint" style="margin:8px 0 0">● ${t("Bilanz heute")} · ○ ${t("möglich, wenn Beschlossenes und Geplantes in Kraft tritt")}</p></section>`;
}
const FREEDOM_FILTERS = { all: "Alle", restrict: "Einschränkungen", expand: "Stärkungen", mixed: "Gemischt", pending: "Im Verfahren" };
PAGES.freiheit = () => {
  const F = D.freedom;
  const head = pageHead(t("Freiheitsbarometer"), t("Wie Gesetze in Europa und den USA Grundrechte einschränken oder stärken, mit Quellen belegt"));
  if (!F) return head + `<div class="empty"><p class="muted">${D.freedomState === "failed" ? t("Daten nicht verfügbar") : t("Wird geladen …")}</p></div>`;
  if (!freedomCountry || !F.Countries[freedomCountry]) freedomCountry = freedomHome(F);
  const draft = F.Status === "draft";
  // The chosen country first, then the EU and the USA, each with all its cards.
  const others = ["EU", "US"].filter(c => c !== freedomCountry && F.Countries[c]);
  return head + `${draft ? `<p class="f-draft">${t("Entwurf: Die Einträge sind in Prüfung und noch nicht veröffentlicht.")}</p>` : ""}
    ${freedomPreamble(F)}
    <div class="grid">
      <section class="card glass span-all">${cardTitle("shield", t("Bilanz heute im Ländervergleich"), t("gemeinsame Skala"))}${freedomCompare(F)}
        ${note(`${t("Nach links wächst das Gewicht der geltenden Einschränkungen, nach rechts das der geltenden Stärkungen. Der Punkt zeigt die Bilanz heute. Ring und gestrichelte Flächen zeigen, wohin sie sich bewegt, wenn Beschlossenes und Geplantes in Kraft tritt. Ein Land antippen, um es unten zu zeigen.")}`)}</section>
      ${freedomCountryCards(F, freedomCountry, true)}
    </div>
    ${others.map(c => `<h2 class="f-country-head">${esc(freedomText(F.Countries[c]))}</h2><div class="grid">${freedomCountryCards(F, c, false)}</div>`).join("")}
    <div class="grid">
      <section class="card glass span-all">${cardTitle("list", t("Methode"))}<p style="margin:0 0 10px">${esc(freedomText(F.Method))}</p>
        <p class="tiny muted" style="margin:0">${t("Zum Abgleich: etablierte Indizes")}: ${F.Indices.map(i => `<a href="${esc(i.url)}" rel="noopener" target="_blank">${esc(i.name)}</a>`).join(" · ")}</p>
        <p class="tiny faint" style="margin:8px 0 0">${t("Stand {0}", fmtDate(dayNum(F.Updated)))} · <a href="../freedom.json">freedom.json</a></p></section>
    </div>` + footNote();
};
/** Preamble above the barometer: a speech, not counted; X posts load only after a click (privacy). */
function freedomPreamble(F) {
  const vs = F.Voices || [];
  if (!vs.length) return "";
  return `<section class="card glass f-preamble">${cardTitle("list", t("Präambel"), t("zählt nicht zur Bilanz"))}${vs.map(v => `<article class="f-voice">
      <h3>${esc(v.speaker)} <span class="faint">(${esc(v.party)})</span></h3>
      <p class="f-dates">${esc(freedomText(v.occasion))} · ${fmtDate(dayNum(v.date))}</p>
      ${(v.quotes || []).map(q => `<blockquote class="f-quote">„${esc(q.text)}“${q.ref ? `<footer class="tiny faint">${q.refUrl ? `<a href="${esc(q.refUrl)}" rel="noopener" target="_blank">${esc(freedomText(q.ref))}</a>` : esc(freedomText(q.ref))}</footer>` : ""}</blockquote>`).join("")}
      <p class="tiny muted">${esc(freedomText(v.note))}${v.quoteNote ? " " + esc(freedomText(v.quoteNote)) : ""}</p>
      <div class="f-embed" id="voice-${esc(v.id)}"><button type="button" class="f-poster" data-voice-load="${esc(v.id)}" data-voice-url="${esc(v.post)}" aria-label="${t("Video von X laden")}: ${esc(v.speaker)}">
          <span class="f-play" aria-hidden="true">▶</span><span class="f-postertext"><b>${esc(v.speaker)}</b><span>${esc(freedomText(v.occasion))}</span><span>${t("Video von X laden")}${v.duration ? " · " + esc(v.duration) : ""}</span></span></button>
        <p class="tiny faint">${t("Erst beim Klick werden Inhalte von X (Twitter) geladen; dabei werden Daten wie deine IP-Adresse an X übertragen.")} <a href="${esc(v.post)}" rel="noopener" target="_blank">${t("Auf X öffnen")}</a></p></div></article>`).join("")}</section>`;
}
function loadVoice(id, url) {
  const box = document.getElementById("voice-" + id); if (!box) return;
  const th = document.documentElement.dataset.theme, dark = th === "dark" || th === "black" || (th !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  box.innerHTML = `<blockquote class="twitter-tweet" data-dnt="true" data-theme="${dark ? "dark" : "light"}" data-media-max-width="560"><a href="${esc(url.replace("x.com", "twitter.com"))}"></a></blockquote>`;
  if (window.twttr?.widgets) { window.twttr.widgets.load(box); return; }
  const sc = document.createElement("script"); sc.src = "https://platform.twitter.com/widgets.js"; sc.async = true; document.head.appendChild(sc);
}
/** All cards of one country: trend, fundamental-rights areas, pending measures, entries and its reference list. */
function freedomCountryCards(F, code, main) {
  const draft = F.Status === "draft", cname = esc(freedomText(F.Countries[code]));
  const all = F.Entries.filter(e => e.country === code);
  const list = all.filter(e => (freedomFilter === "all" || (freedomFilter === "pending" ? freedomPending(e) : e.direction === freedomFilter)) && (!freedomCat || e.category === freedomCat))
    .sort((a, b) => b.date.localeCompare(a.date));
  const byCat = Object.keys(F.Categories).map(c => {
    const xs = all.filter(e => e.category === c && freedomActive(e, new Date().getUTCFullYear()));
    return { c, r: xs.filter(e => e.direction === "restrict").reduce((s, e) => s + e.weight, 0), x: xs.filter(e => e.direction === "expand").reduce((s, e) => s + e.weight, 0) };
  }).filter(v => v.r || v.x);
  const catMax = Math.max(1, ...byCat.map(v => Math.max(v.r, v.x)));
  const pending = all.filter(freedomPending).sort((a, b) => b.date.localeCompare(a.date));
  // One numbering per country: entries newest first, each source numbered once.
  const refs = new Map(), sources = [];
  for (const e of [...all].sort((a, b) => b.date.localeCompare(a.date))) for (const s of e.sources) if (!refs.has(s.url)) { refs.set(s.url, refs.size + 1); sources.push({ s, e }); }
  const entries = list.map(e => freedomEntry(e, F.Categories, draft, refs)).join("");
  return `
      <section class="card glass span-all">${cardTitle("chart", t("Verlauf seit {0}", freedomFrom()), cname)}${main ? `<div class="seg f-range" role="group" aria-label="${t("Zeitraum")}">${[FREEDOM_FROM, FREEDOM_LONG_FROM].map(y => `<button type="button" data-freedom-range="${y}" aria-pressed="${y === freedomFrom()}">${t("Seit {0}", y)}</button>`).join("")}</div>` : ""}${main ? freedomChart(all) : freedomChart(all, "freedomChart-" + code)}${main && freedomLong ? `<p class="tiny faint" style="margin:8px 0 0">${t("Vor 2015 sind nur die wichtigsten Maßnahmen erfasst, vor allem zu Überwachung und Terrorabwehr.")}</p>` : ""}</section>
      <section class="card glass">${cardTitle("list", t("Nach Grundrechtsbereich"), `${cname} · ${t("geltende Maßnahmen, gewichtet")}`)}<div class="f-cats">${byCat.map(v => `<button type="button" class="f-cat${freedomCat === v.c ? " on" : ""}" data-freedom-cat="${v.c}"><span class="f-catname">${esc(freedomText(F.Categories[v.c]))}</span>
          <span class="f-catbar"><span class="f-restrict-bg" style="width:${v.r / catMax * 50}%;right:50%"></span><span class="f-expand-bg" style="width:${v.x / catMax * 50}%;left:50%"></span></span><span class="f-catnum">−${v.r} / +${v.x}</span></button>`).join("") || `<p class="muted">${t("Keine")}</p>`}</div></section>
      <section class="card glass">${cardTitle("list", t("Im Verfahren"), `${cname} · ${t("zählt ab Inkrafttreten")}`)}<div class="rows">${pending.map(e => `<a class="row" href="#/freiheit" data-freedom-jump="${esc(e.id)}"><span class="grow">${esc(freedomText(e.title))}<br><small class="muted">${t(FREEDOM_STATUS[e.status] || e.status)}${e.inForceText ? " · " + esc(e.inForceText) : ""}</small></span>${freedomBadge(e)}</a>`).join("") || `<p class="muted">${t("Keine")}</p>`}</div></section>
      <section class="card glass span-all"${main ? ' id="f-list"' : ""}>${cardTitle("list", t("Einträge"), `${cname} · ${t("{0} von {1}", list.length, all.length)}`)}
        <div class="f-tools"><div class="seg" role="group" aria-label="${t("Filter")}">${Object.entries(FREEDOM_FILTERS).map(([k, v]) => `<button type="button" data-freedom-filter="${k}" aria-pressed="${k === freedomFilter}">${t(v)}</button>`).join("")}</div>
          ${freedomCat ? `<button type="button" class="btn" data-freedom-cat="">${esc(freedomText(F.Categories[freedomCat]))} ✕</button>` : ""}</div>
        ${!entries ? `<p class="muted">${t("Keine")}</p>` : main ? entries : `<details class="note f-more"><summary>${t("Anzeigen")}</summary>${entries}</details>`}</section>
      <section class="card glass span-all">${cardTitle("list", t("Quellenverzeichnis"), `${cname} · ${t("{0} Quellen", sources.length)}`)}
        <details class="note"><summary>${t("Anzeigen")}</summary><ol class="f-refs">${sources.map(({ s, e }) => `<li><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.label)}</a> <span class="faint">· ${t(s.kind === "official" ? "amtlich" : "unabhängig")} · </span><a class="faint" href="#/freiheit" data-freedom-jump="${esc(e.id)}">${esc(freedomText(e.title))}</a></li>`).join("")}</ol></details></section>`;
}

// MARK: - Sachsen-Anhalt

const SACHSEN_ANHALT = 14;
PAGES["sachsen-anhalt"] = () => {
  const id = SACHSEN_ANHALT, a = analytics(id);
  const result = D.results.filter(r => r.parl === id).sort((x, y) => y.t - x.t)[0];
  const next = D.elections.filter(e => e.parl === id && e.t >= today).sort((x, y) => x.t - y.t)[0];
  const laws = D.laws?.[id], running = laws ? laws.items.filter(isRunning).length : null;
  const extras = a ? parliamentExtras(id, a) : { resultCard: "", table: "" };
  return `<div class="st-hero glass"><div><div class="tiny faint" style="text-transform:uppercase;letter-spacing:.08em;font-weight:700">${t("Sonderteil")}</div><h1>Sachsen-Anhalt</h1>
      <p class="muted" style="margin:6px 0 0">${t("Wahltrend, Sitze und Regierung, dazu alle Gesetzesvorhaben des Landtags von Sachsen-Anhalt aus der Parlamentsdokumentation PADOKA.")}</p></div>
    <div class="facts" style="justify-content:flex-start">
      ${a?.leader && !a.stale ? `<div class="fact"><b>${esc(shortName(a.leader.id))} ${pct(a.leader.pct)} %</b><small>${t("vorn im Trend")}</small></div>` : ""}
      <div class="fact"><b>${DE[id].seats}</b><small>${t("Sitze im Landtag")}</small></div>
      ${result ? `<div class="fact"><b>${fmtDate(result.t, { month: "short", year: "numeric" })}</b><small>${t("letzte Wahl")}</small></div>` : ""}
      ${running != null ? `<div class="fact"><b>${running}</b><small>${t("laufende Gesetze")}</small></div>` : ""}
      ${next ? `<div class="fact"><b>${electionDate(next)}</b><small>${t("nächste Wahl")}</small></div>` : ""}</div></div>
    ` + sections("#/sachsen-anhalt", [
      ["uebersicht", t("Übersicht"), () => `${a ? trendCard(a, { title: t("Wahltrend Sachsen-Anhalt"), open: false }) + seatsCard(a) + forecastCard(a) + moversCard(a) : ""}
        <section class="card glass">${cardTitle("info", t("Landtag und Regierung"))}
        ${DE[id].note ? `<p class="small" style="margin:0 0 8px">${esc(t(DE[id].note))}</p>` : ""}
        <div class="flow links"><a class="chip-link" href="https://www.landtag.sachsen-anhalt.de" rel="noopener">${t("Landtag")}</a><a class="chip-link" href="https://padoka.landtag.sachsen-anhalt.de" rel="noopener">PADOKA</a><a class="chip-link" href="https://wahlergebnisse.sachsen-anhalt.de" rel="noopener">${t("Wahlergebnisse")}</a></div></section>`],
      ...(a ? [["koalitionen", t("Koalitionen"), () => coalitionsCard(a, 12)],
        ["umfragen", t("Umfragen"), () => historyCard(a, historyRange[id] || "1J") + momentumCard(a) + extras.resultCard + extras.table]] : []),
      ["gesetze", t("Gesetze"), () => legislationCard(id, t("Gesetzgebung im Landtag")) + pollTeaserCard([id])],
    ], route().raw) + footNote();
};
function sachsenAnhaltTeaser() {
  const id = SACHSEN_ANHALT, a = analytics(id), laws = D.laws?.[id];
  const running = laws ? laws.items.filter(isRunning).length : null;
  const gov = (DE[id].gov || []).map(g => esc(shortName(g))).join(" · ");
  return `<a class="card glass st-teaser" href="#/sachsen-anhalt"><div class="tiny faint" style="text-transform:uppercase;letter-spacing:.08em;font-weight:700">${t("Sonderteil")}</div>
    <b class="round" style="font-size:1.15rem">Sachsen-Anhalt</b><span class="small muted">${t("Wahltrend, Landtag, Gesetzesvorhaben und Regierung")}</span>
    <div class="facts" style="justify-content:flex-start">
      ${a?.leader && !a.stale ? `<div class="fact"><b>${esc(shortName(a.leader.id))} ${pct(a.leader.pct)} %</b><small>${t("vorn im Trend")}</small></div>` : ""}
      ${gov ? `<div class="fact"><b>${gov}</b><small>${t("Regierung")}</small></div>` : ""}
      <div class="fact"><b>${DE[id].seats}</b><small>${t("Sitze im Landtag")}</small></div>
      ${running != null ? `<div class="fact"><b>${running}</b><small>${t("laufende Gesetze")}</small></div>` : ""}</div>
    ${DE[id].note ? `<span class="small">${esc(t(DE[id].note))}</span>` : ""}
    ${a ? stack(a.trend) + legend(a.trend) : ""}<span class="chev" style="align-self:flex-end">›</span></a>`;
}

// MARK: - User polls (CloudKit public database, same records as the app)
/* Privacy: individual LawVote records are readable only by their creator. Everyone reads the totals from
   LawTally ("tally-<lawID>": law, parliament, yes, no, abstain, total, updated), which only the
   aggregator (GitHub Action with a server-to-server key) writes. Until the next aggregation, the client
   adds its own newer vote locally. */

/* Web API token "Votum Web" (CloudKit Console, iCloud.com.h3p.VotumApp, Production). It only works on
   https://h3pdesign.github.io and is meant to be public, like every CloudKit JS token. */
const CK = { container: "iCloud.com.h3p.VotumApp", token: "67463cc98dbf7de0252be6ec4e6ea62e9d8b857690a46fe6f0b0b9fc5e2f86d0", environment: "production" };
const POLL = { results: {}, tallies: {}, own: {}, states: {}, mine: {}, user: null, auth: "unknown", popular: null, popularState: "idle", message: null, sending: false };
try { POLL.mine = JSON.parse(localStorage.getItem("votum.polls.myVotes.v1") || "{}"); } catch (e) {}
try { POLL.own = JSON.parse(localStorage.getItem("votum.polls.pending.v1") || "{}"); } catch (e) {}
const VOTES = [["Dafür", "var(--up)"], ["Dagegen", "var(--down)"], ["Enthaltung", "var(--text-3)"]];
let ckPromise = null;
function cloudKit() {
  return ckPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.apple-cloudkit.com/ck/2/cloudkit.js";
    s.onload = () => {
      try {
        window.CloudKit.configure({ locale: LOCALE.toLowerCase().replace("-", "_"), containers: [{ containerIdentifier: CK.container, environment: CK.environment,
          apiTokenAuth: { apiToken: CK.token, persist: true, signInButton: { id: "apple-sign-in-button", theme: "black" }, signOutButton: { id: "apple-sign-out-button", theme: "black" } } }] });
        resolve(window.CloudKit.getDefaultContainer());
      } catch (e) { reject(e); }
    };
    s.onerror = () => reject(new Error("CloudKit JS"));
    document.head.append(s);
  });
}
async function recordName(user, lawID) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${user}|${lawID}`)));
  return "vote-" + [...digest.slice(0, 20)].map(b => b.toString(16).padStart(2, "0")).join("");
}
const TALLY_KEYS = ["yes", "no", "abstain"];
const tallyCounts = rec => TALLY_KEYS.map(k => Number(rec?.fields?.[k]?.value) || 0);
async function fetchOne(db, name) {
  const r = await db.fetchRecords([name]);
  const rec = (r.records || [])[0];
  return rec && !rec.serverErrorCode && rec.fields ? rec : null;
}
/** Own vote not yet in the tally: take the earlier counted choice out and the new one in. */
function withOwnVote(lawID, c, updated) {
  const own = POLL.own[lawID];
  if (!own || (updated && own.t <= updated)) return c;
  const out = [...c];
  if (own.counted != null && out[own.counted] > 0) out[own.counted]--;
  if (own.choice != null) out[own.choice]++;
  return out;
}
async function queryAll(db, query, keys, maxPages) {
  const out = [];
  let res = await db.performQuery(query, { desiredKeys: keys, resultsLimit: 200 });
  for (let page = 1; ; page++) {
    if (res.hasErrors) throw res.errors[0];
    out.push(...res.records);
    if (!res.moreComing || page >= maxPages) break;
    res = await db.performQuery(res);
  }
  return out;
}
const votesTotal = c => c.reduce((s, x) => s + x, 0);
/** Sets up Apple ID sign-in; CloudKit JS draws its button into #apple-sign-in-button, so this runs again after each render. */
async function setUpAuth() {
  try {
    const container = await cloudKit();
    const identity = await container.setUpAuth();
    const before = POLL.auth;
    POLL.user = identity?.userRecordName || null; POLL.auth = POLL.user ? "in" : "out";
    if (POLL.user) container.whenUserSignsOut().then(() => { POLL.user = null; POLL.auth = "out"; render(false); }).catch(() => {});
    else container.whenUserSignsIn().then(id => { POLL.user = id.userRecordName; POLL.auth = "in"; POLL.message = null; render(false); }).catch(() => {});
    if (before !== POLL.auth && before !== "unknown") render(false);
  } catch (e) { POLL.auth = "out"; }
}
function pollAfterRender() {
  if (document.getElementById("apple-sign-in-button") || document.getElementById("apple-sign-out-button")) setUpAuth();
}
async function loadPoll(lawID) {
  if (POLL.states[lawID] === "loading") return;
  POLL.states[lawID] = "loading";
  try {
    const container = await cloudKit(), db = container.publicCloudDatabase;
    await setUpAuth();
    if (POLL.user) {
      const rec = await fetchOne(db, await recordName(POLL.user, lawID));
      if (rec?.fields?.choice) remember(lawID, rec.fields.choice.value); else forget(lawID);
    }
    const tallyRec = await fetchOne(db, "tally-" + lawID);
    POLL.tallies[lawID] = { c: tallyCounts(tallyRec), updated: tallyRec?.fields?.updated?.value || 0 };
    POLL.results[lawID] = withOwnVote(lawID, POLL.tallies[lawID].c, POLL.tallies[lawID].updated);
    POLL.states[lawID] = "loaded";
  } catch (e) { POLL.states[lawID] = "failed"; }
  if (route().page === "gesetz") render(false);
}
function saveMine() {
  try { localStorage.setItem("votum.polls.myVotes.v1", JSON.stringify(POLL.mine)); localStorage.setItem("votum.polls.pending.v1", JSON.stringify(POLL.own)); } catch (e) {}
}
function remember(lawID, choice) { POLL.mine[lawID] = choice; saveMine(); }
function forget(lawID) { delete POLL.mine[lawID]; saveMine(); }
/** Records a change the tally does not know yet; counted = the choice the tally still holds for this user. */
function pending(lawID, from, to) {
  const before = POLL.own[lawID];
  POLL.own[lawID] = { counted: before ? before.counted : from ?? null, choice: to, t: Date.now() };
  const c = POLL.tallies[lawID]?.c || [0, 0, 0];
  POLL.results[lawID] = withOwnVote(lawID, c, POLL.tallies[lawID]?.updated || 0);
}
async function sendVote(lawID, parl, choice) {
  if (!POLL.user) { POLL.message = t("Zum Abstimmen mit deiner Apple-ID anmelden."); return render(false); }
  const previous = POLL.mine[lawID];
  if (previous === choice) return;
  POLL.sending = true; render(false);
  try {
    const db = (await cloudKit()).publicCloudDatabase;
    const name = await recordName(POLL.user, lawID);
    const existing = (await db.fetchRecords([name])).records?.[0];
    const earlier = existing?.fields?.choice?.value;
    const record = { recordType: "LawVote", recordName: name, fields: { law: { value: lawID }, choice: { value: choice }, parliament: { value: parl } } };
    if (existing) record.recordChangeTag = existing.recordChangeTag;
    const res = await db.saveRecords([record]);
    if (res.hasErrors) throw res.errors[0];
    pending(lawID, earlier ?? previous, choice);
    remember(lawID, choice); POLL.message = null;
  } catch (e) { POLL.message = t("Die Stimme konnte nicht gespeichert werden. Bitte später erneut versuchen."); }
  POLL.sending = false; render(false);
}
async function withdrawVote(lawID) {
  if (!POLL.user || POLL.mine[lawID] == null) return;
  POLL.sending = true; render(false);
  try {
    const db = (await cloudKit()).publicCloudDatabase;
    const res = await db.deleteRecords([await recordName(POLL.user, lawID)]);
    if (res.hasErrors && res.errors[0]?.ckErrorCode !== "NOT_FOUND") throw res.errors[0];
    pending(lawID, POLL.mine[lawID], null);
    forget(lawID); POLL.message = null;
  } catch (e) { POLL.message = t("Die Stimme konnte nicht zurückgenommen werden. Bitte später erneut versuchen."); }
  POLL.sending = false; render(false);
}
function resultBars(c) {
  const total = votesTotal(c);
  return `<div class="poll-result">${VOTES.map(([label, col], i) => `<div class="vote-row"><span>${t(label)}</span><span class="vote-track"><i style="width:${total ? c[i] / total * 100 : 0}%;background:${col}"></i></span><b class="num">${pct(total ? c[i] / total * 100 : 0, 0)} %</b></div>`).join("")}
    <small class="muted">${total === 1 ? t("1 Stimme") : t("{0} Stimmen", total.toLocaleString(LOCALE))}</small></div>`;
}
function pollCard(l, parl) {
  const q = isRunning(l) ? t("Sollte dieses Gesetz so beschlossen werden?") : t("Findest du dieses Gesetz richtig?");
  if (POLL.states[l.id] == null) setTimeout(() => loadPoll(l.id));
  const mine = POLL.mine[l.id], c = POLL.results[l.id], state = POLL.states[l.id];
  const buttons = `<div class="vote-buttons">${VOTES.map(([label, col], i) => `<button type="button" class="btn" data-vote="${i}" data-law="${esc(l.id)}" data-parl="${parl}" style="--c:${col}" aria-pressed="${mine === i}" ${POLL.sending || mine === i || POLL.auth !== "in" ? "disabled" : ""}>${t(label)}</button>`).join("")}</div>`;
  const signIn = POLL.auth !== "in" ? `<div class="signin"><span class="small muted">${t("Zum Abstimmen mit der Apple-ID anmelden – dieselbe Stimme wie in der App.")}</span><div id="apple-sign-in-button"></div><span class="tiny faint">${t("Zeigt Apple „Authentication Error“? Das liegt an Apple oder an den Kontoeinstellungen, oft am „Erweiterten Datenschutz für iCloud“. In der Votum-App kannst du immer abstimmen, es ist dieselbe Stimme.")}</span></div>` : "";
  const status = mine != null ? `<p class="small" style="color:var(--up);margin:10px 0 0">${t("Du hast mit „{0}“ abgestimmt. Wähle eine andere Antwort, um deine Stimme zu ändern.", t(VOTES[mine][0]))}
    ${POLL.auth === "in" ? ` <button type="button" class="linkish" data-withdraw="${esc(l.id)}" ${POLL.sending ? "disabled" : ""}>${t("Stimme zurücknehmen")}</button>` : ""}</p>` : "";
  return `<section class="card glass span-all">${cardTitle("people", t("Deine Meinung"))}<b>${q}</b>${buttons}${signIn}${status}
    <p class="privacy-note small"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg><span>${t("Deine Stimme wird in Apples iCloud (CloudKit) mit einer pseudonymen, nur für Votum gültigen Kennung gespeichert, damit jede Person einmal abstimmt und ihre Stimme ändern kann. Name und E-Mail-Adresse erhält Votum nicht. Angezeigt werden nur Summen.")} <a href="../datenschutz.html#umfragen">${t("Mehr zum Datenschutz")}</a></span></p>
    ${c && votesTotal(c) ? resultBars(c) : state === "loaded" ? `<p class="small muted">${t("Noch keine Stimmen.")}</p>` : state === "failed" ? `<p class="small" style="color:orange">${t("Das Ergebnis konnte nicht geladen werden.")}</p>` : `<p class="small muted">${t("Ergebnis wird geladen …")}</p>`}
    ${POLL.message ? `<p class="small" style="color:orange">${esc(POLL.message)}</p>` : ""}
    ${POLL.auth === "in" ? '<div id="apple-sign-out-button" class="signout"></div>' : ""}
    <p class="tiny faint" style="margin:12px 0 0">${t("Nicht repräsentativ: Stimmen der Votum-Nutzerinnen und -Nutzer, eine Stimme pro Apple-ID.")}</p></section>`;
}
function pollTeaserCard(parls) {
  if (!D.laws) return "";
  const items = parls.flatMap(parl => (D.laws[parl]?.items || []).filter(isRunning).slice(0, parls.length === 1 ? 4 : 3).map(l => ({ parl, l })));
  if (!items.length) return "";
  return `<section class="card glass">${cardTitle("people", t("Deine Meinung zählt"))}
    <p class="small muted" style="margin:-6px 0 8px">${t("Stimme über aktuelle Gesetzesvorhaben ab und sieh, wie die anderen abgestimmt haben.")}</p>
    <div class="rows">${items.map(({ parl, l }) => `<a class="row" href="${lawHref(parl, l.id)}"><span class="poll-dot ${POLL.mine[l.id] != null ? "done" : ""}">${POLL.mine[l.id] != null ? "✓" : ""}</span>
      <span class="grow"><b class="clamp2 small">${esc(lawTitle(l))}</b><small class="muted">${esc(parliamentName(parl))}</small></span>
      <span class="small" style="color:var(--accent);font-weight:600">${POLL.mine[l.id] != null ? t("Ergebnis") : t("Abstimmen")}</span></a>`).join("")}</div>
    <a class="small" href="#/meinungen" style="display:block;margin-top:10px;font-weight:600">${t("Vorhaben mit mehr als 10 Stimmen")} →</a></section>`;
}
/** Laws with more than 10 votes, most votes first, from the aggregated LawTally records. */
async function loadPopular() {
  if (POLL.popularState === "loading") return;
  POLL.popularState = "loading";
  try {
    const db = (await cloudKit()).publicCloudDatabase;
    const recs = await queryAll(db, { recordType: "LawTally", filterBy: [{ fieldName: "total", comparator: "GREATER_THAN", fieldValue: { value: 10 } }],
      sortBy: [{ fieldName: "total", ascending: false }] }, ["law", "parliament", "yes", "no", "abstain", "total"], 10);
    POLL.popular = recs.map(r => ({ law: r.fields.law?.value, parl: r.fields.parliament?.value, c: tallyCounts(r) }))
      .filter(x => x.law && x.parl != null && votesTotal(x.c) > 10)
      .sort((a, b) => votesTotal(b.c) - votesTotal(a.c) || (a.law < b.law ? -1 : 1));
    POLL.popularState = "loaded";
  } catch (e) { POLL.popularState = "failed"; }
  if (route().page === "meinungen" || route().page === "analysen") { const y = window.scrollY; render(false); window.scrollTo(0, y); }
}
PAGES.meinungen = () => {
  if (POLL.popularState === "idle") setTimeout(loadPopular);
  const list = (POLL.popular || []).map(x => {
    const l = findLaw(x.parl, x.law), total = votesTotal(x.c);
    return `<a class="row" href="${lawHref(x.parl, x.law)}"><span class="grow"><b class="clamp2">${esc(l ? lawTitle(l) : x.law)}</b><small class="muted">${esc(parliamentName(x.parl))} · ${t("{0} Stimmen", total)}</small>
      <span class="stack" style="margin-top:6px">${x.c.map((n, i) => `<i style="width:${n / total * 100}%;background:${VOTES[i][1]}"></i>`).join("")}</span></span></a>`;
  }).join("");
  return pageHead(t("Meiste Stimmen"), t("Gesetzesvorhaben mit mehr als 10 Stimmen")) + `<div class="grid"><section class="card glass span-all"><div class="rows split">
    ${list || `<p class="empty">${POLL.popularState === "loaded" ? t("Bisher hat kein Vorhaben mehr als 10 Stimmen.") : POLL.popularState === "failed" ? t("Die Übersicht konnte nicht geladen werden.") : t("Wird geladen …")}</p>`}</div>
    <p class="tiny faint" style="margin:10px 0 0">${t("Nicht repräsentativ: Stimmen der Votum-Nutzerinnen und -Nutzer, eine Stimme pro Apple-ID.")}</p></section></div>` + footNote();
};
/** Votum majority (yes/no, ties skipped) vs. each group's line in Bundestag roll-call votes (AgreementAnalyzer). */
function agreementCard() {
  if (POLL.popularState === "idle") setTimeout(loadPopular);
  const polls = D.partyData?.Bundestag?.Polls;
  if (!polls || !POLL.popular) return "";
  const users = Object.fromEntries(POLL.popular.map(x => [x.law, x.c])), matches = {}, compared = {};
  for (const p of polls) {
    const c = p.law && users[p.law];
    if (!c || c[0] === c[1]) continue;
    const u = c[0] > c[1] ? 0 : 1;
    for (const [key, pos] of Object.entries(p.positions || {})) {
      const cast = pos.yes + pos.no + pos.abstain;
      if (!cast) continue;
      const best = Math.max(pos.yes, pos.no, pos.abstain), line = pos.yes === best ? 0 : pos.no === best ? 1 : 2;
      if (line === 2) continue;
      compared[key] = (compared[key] || 0) + 1;
      if (line === u) matches[key] = (matches[key] || 0) + 1;
    }
  }
  const rows = Object.entries(compared).filter(([, n]) => n >= 3).map(([k, n]) => ({ id: +k, m: matches[k] || 0, n, share: (matches[k] || 0) / n * 100 }))
    .sort((a, b) => b.share - a.share || a.id - b.id);
  return `<section class="card glass">${cardTitle("people", t("Votum-Nutzer und Parteien"), t("Bundestag"))}
    ${rows.length ? rows.map(r => `<div class="spread-row"><span class="ellip">${esc(shortName(r.id))}</span><span class="spread-track"><i style="left:0;width:${r.share}%;background:${color(r.id)}"></i></span><span class="num small">${pct(r.share, 0)} %<small class="faint"> ${r.m}/${r.n}</small></span></div>`).join("")
      : `<p class="muted small">${t("Noch zu wenige Gesetze mit mehr als 10 Stimmen und namentlicher Abstimmung.")}</p>`}
    <p class="tiny faint" style="margin:10px 0 0">${t("Mehrheit der Votum-Stimmen (dafür oder dagegen) verglichen mit der Linie jeder Fraktion bei namentlichen Abstimmungen, ab drei Vergleichen. Nicht repräsentativ.")}</p></section>`;
}

// MARK: - Party details (parties.json: Wikidata, Wikipedia, abgeordnetenwatch)

function partyFacts(id) {
  const f = D.partyData?.Facts || {};
  if (id < 100000) return f[`DE:${id}`] || f[`DE:${canonical(id)}`] || (id === P.union ? f["DE:101"] : null);
  const cc = countryOfParty(id), short = D.parties[id]?.short;
  return cc && short ? f[`${cc}:${short}`] || null : null;
}
const SOCIAL = [["x", "X", "https://x.com/"], ["instagram", "Instagram", "https://www.instagram.com/"], ["facebook", "Facebook", "https://www.facebook.com/"],
  ["tiktok", "TikTok", "https://www.tiktok.com/@"], ["youtube", "YouTube", "https://www.youtube.com/channel/"], ["bluesky", "Bluesky", "https://bsky.app/profile/"]];
const ROLES = { Vorsitz: 1, Generalsekretariat: 1 };
function partyDetailCards(id) {
  const f = partyFacts(id);
  let html = "";
  if (f?.people?.length) {
    html += `<section class="card glass">${cardTitle("people", t("Personen"))}<div class="rows">${f.people.map(p => `<${p.wiki ? `a href="${esc(p.wiki)}" rel="noopener"` : "div"} class="row">
      <span class="initials" style="background:${color(id)};color:${textOn(id)}">${esc(p.name.split(/\s+/).map(w => w[0]).slice(0, 2).join(""))}</span>
      <span class="grow"><b>${esc(p.name)}</b><br><small class="muted">${esc(ROLES[p.role] ? t(p.role) : p.role)}</small></span>${p.wiki ? '<span class="chev">↗</span>' : ""}</${p.wiki ? "a" : "div"}>`).join("")}</div>
      <p class="tiny faint" style="margin:10px 0 0">${t("Quelle: Wikipedia (Infobox der Partei). Spitzenkandidaturen und Fraktionsvorsitz gibt es aus keiner verlässlichen automatischen Quelle.")}</p></section>`;
  }
  if (f) {
    const row = (k, v, html = false) => (v ? `<div class="kv"><span class="muted">${k}</span><span>${html ? v : esc(v)}</span></div>` : "");
    const links = SOCIAL.filter(([k]) => f.social?.[k]).map(([k, name, base]) => `<a class="chip-link" href="${esc(base + f.social[k])}" rel="noopener">${name}</a>`).join("");
    html += `<section class="card glass">${cardTitle("list", t("Eckdaten"))}${row(t("Gegründet"), f.founded)}${row(t("Mitglieder"), f.members ? `${f.members.count.toLocaleString(LOCALE)} (${f.members.year})` : "")}${row(t("Europapartei"), f.europarty?.name)}
      ${f.europarty?.group && EU_GROUPS[f.europarty.group] ? row(t("Fraktion im Europaparlament"), `<a href="#/eu/${f.europarty.group}">${esc(t(EU_GROUPS[f.europarty.group][1]))}</a>`, true) : ""}
      ${f.ideologies?.length ? `<div class="flow">${f.ideologies.map(i => `<span>${esc(i)}</span>`).join("")}</div>` : ""}
      ${f.website || links ? `<div class="flow links">${f.website ? `<a class="chip-link" href="${esc(f.website)}" rel="noopener">${t("Website")}</a>` : ""}${links}</div>` : ""}
      <p class="tiny faint" style="margin:10px 0 0">${t("Quelle")}: Wikidata (CC0)${f.wiki ? ` · <a href="${esc(f.wiki)}" rel="noopener">Wikipedia</a>` : ""}</p></section>`;
  }
  // Latest official result per parliament, with the gap to today's trend.
  const latest = {};
  for (const r of D.results) if (!latest[r.parl] || latest[r.parl].t < r.t) latest[r.parl] = r;
  const res = Object.values(latest).map(r => ({ r, v: r.shares.filter(s => canonical(s.id) === canonical(id)).reduce((t, x) => t + x.pct, 0) })).filter(x => x.v > 0).sort((a, b) => b.r.t - a.r.t);
  const seats = id < 100000 ? D.partyData?.Bundestag?.Seats?.[String(canonical(id))] : null;
  if (res.length || seats) {
    html += `<section class="card glass" data-grow="list">${cardTitle("ballot", t("Parlament und Wahlen"))}${seats ? `<div class="facts" style="justify-content:flex-start;margin-bottom:10px"><div class="fact"><b>${seats}</b><small>${t("Sitze im Bundestag")}</small></div></div>` : ""}
      ${res.length ? `<div class="label" style="margin-bottom:4px">${t("Letzte Wahlergebnisse")}</div><div class="rows split">${res.slice(0, 12).map(({ r, v }) => {
        const a = analytics(r.parl), now = a && !a.stale ? a.trend.filter(s => canonical(s.id) === canonical(id)).reduce((t, x) => t + x.pct, 0) : 0;
        return `<a class="row" href="#/p/${r.parl}"><span class="grow ellip">${esc(parliamentName(r.parl))}<br><small class="muted">${fmtDate(r.t, { month: "short", year: "numeric" })}</small></span><b class="num">${pct(v)} %</b>${now ? delta(now - v) : ""}</a>`; }).join("")}</div>
      <p class="tiny faint" style="margin:10px 0 0">${t("Amtliche Ergebnisse; ± zeigt den Abstand des heutigen Wahltrends zum Ergebnis.")}</p>` : ""}</section>`;
  }
  const bt = D.partyData?.Bundestag;
  if (bt && id < 100000) {
    const pos = poll => poll.positions[String(canonical(id))];
    const majority = p => { const cast = p.yes + p.no + p.abstain; if (!cast) return null; const m = Math.max(p.yes, p.no, p.abstain); return p.yes === m ? 0 : p.no === m ? 1 : 2; };
    const polls = bt.Polls.filter(x => pos(x) && majority(pos(x)) != null);
    if (polls.length) {
      const coh = polls.map(x => { const p = pos(x); return Math.max(p.yes, p.no, p.abstain) / (p.yes + p.no + p.abstain) * 100; });
      const cohesion = coh.reduce((t, x) => t + x, 0) / coh.length;
      const winning = polls.filter(x => x.accepted != null && majority(pos(x)) !== 2 && (majority(pos(x)) === 0) === x.accepted).length;
      const pills = [[t("Ja"), "var(--up)"], [t("Nein"), "var(--down)"], [t("Enth."), "var(--text-3)"]];
      html += `<section class="card glass" data-grow="list">${cardTitle("people", t("Abstimmungsverhalten"))}
        <div class="facts" style="justify-content:flex-start;margin-bottom:10px"><div class="fact"><b>${pct(cohesion, 0)} %</b><small>${t("Geschlossenheit")}</small></div><div class="fact"><b>${t("{0} von {1}", winning, polls.length)}</b><small>${t("Mit der Mehrheit")}</small></div></div>
        <div class="rows split">${polls.slice(0, 8).map(x => { const p = pos(x), m = majority(p);
          return `<a class="row" href="${esc(x.url || "#")}" rel="noopener"><span class="grow"><span class="clamp2 small">${esc(x.title.trim())}</span><small class="muted">${x.date ? fmtDate(dayNum(x.date)) : ""} · ${x.accepted ? t("angenommen") : t("abgelehnt")} · <span class="num">${p.yes} : ${p.no} : ${p.abstain}</span></small></span>
          <span class="vote-pill" style="--c:${pills[m][1]}">${pills[m][0]}</span></a>`; }).join("")}</div>
        ${note(`${t("Namentliche Abstimmungen im {0}. Geschlossenheit: Anteil der abgegebenen Stimmen, die der Mehrheit der eigenen Fraktion folgten. Quelle: abgeordnetenwatch.de (CC0).", esc(bt.Period))}`)}</section>`;
    }
  }
  return html;
}

// MARK: - Legislation (laws.json: DIP for the Bundestag, PADOKA for Sachsen-Anhalt)

const LAW_GROUPS = {
  eingebracht: { label: "Eingebracht", color: "#2f7cf6", text: "Der Gesetzentwurf liegt vor, wurde im Plenum aber noch nicht beraten." },
  beratung: { label: "In Beratung", color: "#f08a00", text: "Das Parlament berät: nach der ersten Lesung in den Ausschüssen, bis zur Schlussabstimmung." },
  beschlossen: { label: "Beschlossen", color: "#0fa3a3", text: "Das Parlament hat das Gesetz verabschiedet; beim Bund folgt noch der Bundesrat." },
  verkuendet: { label: "Verkündet", color: "#1f9d55", text: "Das Gesetz ist im Bundesgesetzblatt bzw. Gesetz- und Verordnungsblatt veröffentlicht und damit gültig." },
  gescheitert: { label: "Gescheitert", color: "#8e8e93", text: "Abgelehnt, zurückgezogen oder für erledigt erklärt." },
};
const LAW_TERMS = [
  ["Laufend", "Eingebracht oder in Beratung – das Verfahren ist noch offen."],
  ["1. Beratung (Lesung)", "Erste Aussprache im Plenum; danach wird der Entwurf meist an die Ausschüsse überwiesen."],
  ["Überwiesen", "Das Plenum hat den Entwurf an einen oder mehrere Fachausschüsse zur Beratung übergeben."],
  ["Im Ausschuss", "Der Fachausschuss berät den Entwurf, oft mit Anhörung von Sachverständigen."],
  ["Beschlussempfehlung liegt vor", "Der Ausschuss hat beraten und empfiehlt dem Plenum Annahme, Änderung oder Ablehnung."],
  ["2./3. Beratung", "Abschließende Beratung und Abstimmung im Plenum."],
  ["Geplant", "Die Beratung steht bereits auf der Tagesordnung einer kommenden Sitzung."],
  ["Vermittlungsverfahren", "Bundestag und Bundesrat suchen im Vermittlungsausschuss einen Kompromiss."],
  ["Zustimmung Bundesrat", "Zustimmungsgesetze brauchen die Mehrheit im Bundesrat, bei Einspruchsgesetzen kann er nur Einspruch einlegen."],
];
// The EU's ordinary legislative procedure: Commission proposal, Parliament and Council decide together.
const EU_LAW_GROUPS = {
  eingebracht: { label: "Eingebracht", color: "#2f7cf6", text: "Die Kommission hat den Vorschlag vorgelegt, er liegt beim zuständigen Ausschuss des Parlaments." },
  beratung: { label: "In Beratung", color: "#f08a00", text: "Ausschuss, Plenum und Verhandlungen mit dem Rat laufen, bis beide Seiten über denselben Text abgestimmt haben." },
  beschlossen: { label: "Beschlossen", color: "#0fa3a3", text: "Das Parlament hat den mit dem Rat geeinten Text angenommen; der Rat stimmt noch formell zu oder der Rechtsakt wird unterzeichnet." },
  verkuendet: { label: "Im Amtsblatt", color: "#1f9d55", text: "Der Rechtsakt ist im Amtsblatt der EU veröffentlicht und tritt zum genannten Datum in Kraft." },
  gescheitert: { label: "Gescheitert", color: "#8e8e93", text: "Vom Parlament abgelehnt." },
};
const EU_LAW_TERMS = [
  ["Laufend", "Eingebracht oder in Beratung – das Verfahren ist noch offen."],
  ["Im Ausschuss", "Der federführende Ausschuss des Parlaments erarbeitet einen Bericht mit Änderungen."],
  ["Trilog", "Parlament, Rat und Kommission verhandeln über einen gemeinsamen Text."],
  ["Vorläufige Einigung", "Parlament und Rat haben sich geeinigt; beide müssen den Text noch annehmen."],
  ["1. Lesung", "Das Plenum legt seinen Standpunkt fest. Stimmt der Rat ihm zu, ist der Rechtsakt erlassen."],
  ["2. Lesung", "Hat der Rat einen eigenen Standpunkt beschlossen, billigt oder ändert ihn das Parlament."],
  ["Amtsblatt", "Mit der Veröffentlichung im Amtsblatt der EU ist der Rechtsakt verkündet."],
];
const LAW_FILTERS = {
  laufend: { label: "Laufend", test: l => l.group === "eingebracht" || l.group === "beratung" },
  beschlossen: { label: "Beschlossen", test: l => l.group === "beschlossen" || l.group === "verkuendet" },
  gescheitert: { label: "Gescheitert", test: l => l.group === "gescheitert" },
  alle: { label: "Alle", test: () => true },
};
const isRunning = l => LAW_FILTERS.laufend.test(l);
const lawActivity = l => (l.updated || l.date) ? dayNum(l.updated || l.date) : null;
function lawTitle(l) {
  const m = l.title.match(/^Entwurf (?:eines|des) (?:([A-ZÄÖÜ][a-zäöüß]+)en )?Gesetzes/);
  if (!m) return l.title;
  return (m[1] ? m[1] + "es " : "") + "Gesetz" + l.title.slice(m[0].length);
}
const lawHref = (parl, id) => `#/gesetz/${parl}/${encodeURIComponent(id)}`;
function findLaw(parl, id) { return D.laws?.[parl]?.items.find(l => l.id === id) || null; }
function badge(l) {
  const g = LAW_GROUPS[l.group] || LAW_GROUPS.eingebracht;
  return `<span class="law-badge" style="--c:${g.color}">${esc(l.status)}</span>`;
}
function voteBars(vote, compact, parl) {
  if (!vote) return "";
  const adopted = /annahme/i.test(vote.result);
  let html = `<div class="vote ${compact ? "compact" : ""}"><div class="vote-head"><span class="${adopted ? "ok" : "no"}">${adopted ? "✓" : "✕"}</span> ${esc(vote.result)}${!compact && vote.date ? `<span class="faint" style="margin-left:auto">${fmtDate(dayNum(vote.date))}</span>` : ""}</div>`;
  if (vote.tally?.length === 3) {
    const total = Math.max(1, vote.tally.reduce((t, x) => t + x, 0));
    html += [["Ja", "var(--up)"], ["Nein", "var(--down)"], ["Enthaltung", "var(--text-3)"]].map(([label, c], i) =>
      `<div class="vote-row"><span>${t(label)}</span><span class="vote-track"><i style="width:${vote.tally[i] / total * 100}%;background:${c}"></i></span><b class="num">${vote.tally[i]}</b></div>`).join("");
    if (!compact) html += `<p class="tiny faint" style="margin:6px 0 0">${t("Namentliche Abstimmung, Stimmen der Abgeordneten.")}</p>`;
  } else if (!compact) html += `<p class="tiny faint" style="margin:6px 0 0">${parl === EUROPE ? t("Ohne namentliche Abstimmung oder ohne veröffentlichtes Ergebnis.") : t("Abstimmung per Handzeichen; ein namentliches Ergebnis liegt nicht vor.")}</p>`;
  return html + "</div>";
}
function lawRow(parl, l, compact = false) {
  const act = lawActivity(l), done = ["beschlossen", "verkuendet", "gescheitert"].includes(l.group);
  return `<a class="law-row" href="${lawHref(parl, l.id)}"><b class="${compact ? "clamp2" : "clamp3"}">${esc(lawTitle(l))}</b>
    ${l.vote && done ? voteBars(l.vote, true) : ""}
    <span class="law-meta">${badge(l)}${l.initiative?.length ? `<span class="muted ellip">${esc(l.initiative.join(", "))}</span>` : ""}<span class="faint" style="margin-left:auto;white-space:nowrap">${act ? fmtDate(act) : ""}</span></span></a>`;
}
function lawLegend(parl) {
  const eu = parl === EUROPE, groups = eu ? { ...LAW_GROUPS, ...EU_LAW_GROUPS } : LAW_GROUPS;
  return `<div class="legend-list">${Object.values(groups).map(g => `<div><span class="dot" style="background:${g.color}"></span><span><b>${t(g.label)}</b><br><small class="muted">${t(g.text)}</small></span></div>`).join("")}
    <hr>${(eu ? EU_LAW_TERMS : LAW_TERMS).map(([k, d]) => `<div><span></span><span><b class="small">${esc(k)}</b><br><small class="muted">${t(d)}</small></span></div>`).join("")}</div>`;
}
function legislationCard(parl, title = t("Gesetzgebung")) {
  const p = D.laws?.[parl];
  if (!p) return D.lawsState === "loading" ? `<section class="card glass">${cardTitle("ballot", title)}<p class="muted small">${t("Gesetzgebung wird geladen …")}</p></section>` : "";
  const running = p.items.filter(isRunning);
  const counter = (n, label, c, f) => `<a class="counter" href="#/gesetze/${parl}/${f}" style="--c:${c}"><b class="num">${n}</b><small>${label}</small></a>`;
  return `<section class="card glass" data-grow="list">${cardTitle("ballot", title)}
    <div class="counters">${counter(running.length, t("laufend"), "#f08a00", "laufend")}${counter(p.items.filter(LAW_FILTERS.beschlossen.test).length, t("beschlossen"), "#1f9d55", "beschlossen")}${counter(p.items.filter(LAW_FILTERS.gescheitert.test).length, t("gescheitert"), "#8e8e93", "gescheitert")}</div>
    <details class="explain"><summary>${t("Was bedeuten die Stände?")}</summary>${lawLegend(parl)}</details>
    <div class="rows">${running.slice(0, 3).map(l => lawRow(parl, l, true)).join("")}</div>
    <a class="btn wide" href="#/gesetze/${parl}/alle">${t("Alle {0} Gesetzesvorhaben", p.items.length)}</a>
    <p class="tiny faint" style="margin:10px 0 0">${t("Quelle")}: ${esc(p.source)}, ${t("{0}. Wahlperiode", p.period)}</p></section>`;
}
let lawQuery = "", lawArea = "";
function lawListPage(parl, filter = "laufend") {
  const p = D.laws?.[parl];
  if (!p) return pageHead(t("Gesetzgebung")) + `<p class="empty">${D.lawsState === "failed" ? t("Die Gesetzgebung konnte nicht geladen werden.") : t("Gesetzgebung wird geladen …")}</p>`;
  if (!LAW_FILTERS[filter]) filter = "laufend";
  const areas = [...new Set(p.items.flatMap(l => l.areas || []))].sort((a, b) => a.localeCompare(b, "de"));
  const backTo = parl === BUNDESTAG && homeParl() === BUNDESTAG ? ["#/inland", t("Inland")] : parl === EUROPE ? ["#/ausland", t("Ausland")] : [`#/p/${parl}`, parliamentName(parl)];
  return `<a class="back" href="${backTo[0]}">‹ ${esc(backTo[1])}</a>` +
    pageHead(esc(p.name), t("{0}. Wahlperiode · {1} Gesetzesvorhaben", p.period, p.items.length)) +
    `<div class="law-tools">
      <div class="seg" role="group" aria-label="${t("Status")}">${Object.entries(LAW_FILTERS).map(([k, f]) => `<a role="button" href="#/gesetze/${parl}/${k}" aria-pressed="${k === filter}">${t(f.label)}</a>`).join("")}</div>
      <input class="search" id="lawSearch" type="search" placeholder="${t("Titel, Initiator, Sachgebiet")}" value="${esc(lawQuery)}" aria-label="${t("Suche")}">
      <select class="pick" id="lawArea" aria-label="${t("Sachgebiet")}"><option value="">${t("Alle Sachgebiete")}</option>${areas.map(a => `<option ${a === lawArea ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>
    </div>
    <div class="grid"><section class="card glass span-all" id="lawList" data-parl="${parl}" data-filter="${filter}">${lawListBody(parl, filter)}</section>
    <section class="card glass span-all">${cardTitle("info", t("Stände erklärt"))}${lawLegend(parl)}</section></div>` + footNote();
}
function lawListBody(parl, filter) {
  const p = D.laws[parl], needle = lawQuery.trim().toLowerCase();
  const items = p.items.filter(l => LAW_FILTERS[filter].test(l) && (!lawArea || (l.areas || []).includes(lawArea)) &&
    (!needle || [l.title, l.abstract || "", ...(l.initiative || []), ...(l.areas || [])].some(x => x.toLowerCase().includes(needle))));
  return `<div class="rows split">${items.map(l => lawRow(parl, l)).join("") || `<p class="empty">${t("Für diesen Filter gibt es keine Einträge.")}</p>`}</div>
    <p class="tiny faint" style="margin:10px 0 0">${t("{0} von {1} Vorhaben", items.length, p.items.length)} · ${t("Quelle")}: ${esc(p.source)}</p>`;
}
function lawPage(parl, id) {
  const p = D.laws?.[parl], l = findLaw(parl, id);
  if (!l) return pageHead(t("Gesetzesvorhaben")) + `<p class="empty">${D.lawsState === "loading" ? t("Gesetzgebung wird geladen …") : t("Vorhaben nicht gefunden.")}</p>`;
  const info = (k, v) => (v ? `<div class="kv"><span class="muted">${k}</span><span>${esc(v)}</span></div>` : "");
  const steps = (l.steps || []).map((x, i, all) => `<div class="step ${i === all.length - 1 ? "last" : ""}"><i></i><div>
      <div class="small"><b class="num">${x.date ? fmtDate(dayNum(x.date)) : ""}</b> ${x.body ? `<span class="muted">${esc(x.body)}</span>` : ""}</div>
      <div>${esc(x.title)}</div>${x.result ? `<div class="small muted">${esc(x.result)}</div>` : ""}
      ${x.url ? `<a class="small" href="${esc(x.url)}" rel="noopener">${t("Dokument")} ↗</a>` : ""}</div></div>`).join("");
  const poll = D.partyData?.Bundestag?.Polls?.find(x => x.law === l.id);
  const groups = poll ? Object.entries(poll.positions).map(([pid, v]) => ({ id: +pid, ...v })).sort((a, b) => (b.yes + b.no + b.abstain + b.absent) - (a.yes + a.no + a.abstain + a.absent)) : [];
  const long = { day: "numeric", month: "long", year: "numeric" };
  return `<a class="back" data-back href="#/gesetze/${parl}/${isRunning(l) ? "laufend" : "alle"}">‹ ${esc(p.name)}</a>
    <div class="grid">
    <section class="card glass span-all">${badge(l)}<h1 style="font-size:clamp(1.3rem,2.4vw,1.8rem);margin:12px 0 8px">${esc(lawTitle(l))}</h1>${l.abstract ? `<p class="muted" style="margin:0;white-space:pre-line">${esc(l.abstract)}</p>` : ""}
      <div class="card-foot"><span class="tiny faint">${esc(p.name)}</span><span style="display:flex;gap:8px;flex-wrap:wrap">${l.url ? `<a class="btn primary" href="${esc(l.url)}" rel="noopener">${parl === BUNDESTAG ? t("Im DIP öffnen") : parl === EUROPE ? t("Im Legislative Observatory öffnen") : t("Dokument öffnen")} ↗</a>` : ""}<button class="btn" type="button" data-share="${esc(lawTitle(l))}">${t("Teilen")}</button></span></div></section>
    ${l.vote ? `<section class="card glass">${cardTitle("people", parl === BUNDESTAG ? t("Abstimmung im Bundestag") : parl === EUROPE ? t("Abstimmung im Europäischen Parlament") : DE[parl]?.code ? t("Abstimmung im Landtag") : t("Abstimmung") + " · " + esc(D.laws?.[parl]?.name || parliamentName(parl)))}${voteBars(l.vote, false, parl)}</section>` : ""}
    ${groups.length ? `<section class="card glass">${cardTitle("people", t("Stimmen der Fraktionen"), poll.accepted ? t("angenommen") : t("abgelehnt"))}
      ${groups.map(g => { const cast = g.yes + g.no + g.abstain + g.absent || 1; return `<a class="frak" href="#/partei/${g.id}"><span class="pill" style="background:${color(g.id)};color:${textOn(g.id)}">${esc(shortName(g.id))}</span>
        <span class="frak-bar"><i style="width:${g.yes / cast * 100}%;background:var(--up)"></i><i style="width:${g.no / cast * 100}%;background:var(--down)"></i><i style="width:${g.abstain / cast * 100}%;background:var(--text-3)"></i></span>
        <span class="num small">${g.yes} : ${g.no} : ${g.abstain}</span></a>`; }).join("")}
      <p class="tiny faint" style="margin:10px 0 0">${t("Ja : Nein : Enthaltung")}, ${poll.date ? fmtDate(dayNum(poll.date)) : ""}. ${t("Quelle")}: <a href="${esc(poll.url || "https://www.abgeordnetenwatch.de")}" rel="noopener">abgeordnetenwatch.de</a> (CC0).</p></section>` : ""}
    <section class="card glass">${cardTitle("info", t("Eckdaten"))}${info(t("Initiative"), (l.initiative || []).join(", "))}${info(t("Verfahren"), l.procedure)}${info(parl === EUROPE ? t("Federführender Ausschuss") : t("Sachgebiete"), (l.areas || []).join(", "))}
      ${info(parl === EUROPE ? t("An den Ausschuss überwiesen") : t("Eingebracht"), l.date ? fmtDate(dayNum(l.date), long) : "")}${info(t("Zuletzt"), lawActivity(l) ? fmtDate(lawActivity(l), long) : "")}
      ${info(t("Zustimmung Bundesrat"), l.consent)}${info(t("Verkündung"), l.promulgation)}</section>
    ${steps ? `<section class="card glass" data-grow="list">${cardTitle("line", t("Verlauf"))}<div class="steps">${steps}</div></section>` : ""}
    ${pollCard(l, parl)}
    </div>` + footNote();
}

function partyPage(id) {
  const party = D.parties[id];
  if (!party) return pageHead(t("Partei")) + `<p class="empty">${t("Unbekannte Partei.")}</p>`;
  const pr = profile(id), step = spectrumStep(pr);
  const ids = id === P.union ? [P.union, P.cdu, P.csu] : [id];
  const rows = [];
  for (const parl of D.byParl.keys()) {
    const a = analytics(parl); if (!a || a.stale) continue;
    const s = a.trend.find(x => ids.includes(x.id)); if (!s) continue;
    rows.push({ parl, pct: s.pct, d: a.change(s.id), pid: s.id, seats: a.seats.find(x => x.id === s.id)?.seats, gov: a.rules.gov?.some(g => ids.includes(g) || canonical(g) === canonical(id) && id === P.union) });
  }
  rows.sort((x, y) => (x.parl === BUNDESTAG ? -1 : y.parl === BUNDESTAG ? 1 : 0) || y.pct - x.pct);
  const main = rows[0];
  const ma = main && analytics(main.parl);
  const pts = ma ? ma.history : [];
  const avg = rows.length ? rows.reduce((s, r) => s + r.pct, 0) / rows.length : null;
  return `<a class="back" data-back href="${main ? `#/p/${main.parl}` : "#/inland"}">‹ ${t("Zurück")}</a>
    <div class="party-hero"><span class="party-badge" style="background:${color(id)};color:${textOn(id)}">${esc(party.short)}</span>
      <h1 style="margin:4px 0 0;font-size:1.35rem">${esc(party.name)}</h1>
      <div class="facts">${main ? `<div class="fact"><b>${pct(main.pct)} %</b><small>${esc(parliamentName(main.parl))}</small></div>` : ""}
        <div class="fact"><b>${rows.length}</b><small>${t("Parlamente")}</small></div>
        <div class="fact"><b>${rows.filter(r => r.gov).length}</b><small>${t("in Regierung")}</small></div>
        ${avg != null && rows.length > 1 ? `<div class="fact"><b>${pct(avg)} %</b><small>${t("Ø im Trend")}</small></div>` : ""}</div></div>
    <div class="grid">
      ${pr ? `<section class="card glass">${cardTitle("info", t("Über die Partei"))}<p style="margin:0 0 10px">${esc(pr.d)}</p><p class="small muted" style="margin:0">${esc(pr.f)}</p>
        ${step != null ? `<div class="spectrum" aria-label="${t("Einordnung")}: ${t(SPECTRUM[step + 3])}">${SPECTRUM.map((_, i) => `<i class="${i === step + 3 ? "on" : ""}"></i>`).join("")}</div>
        <div class="spectrum-labels"><span>${t("links")}</span><b style="color:var(--text)">${t(SPECTRUM[step + 3])}</b><span>${t("rechts")}</span></div>
        ${note(`${t("Links-rechts-Wert {0}auf einer Skala von 0 bis 10 laut Chapel Hill Expert Survey 2024, in sieben Stufen; Regeln des Herausgebers wie in der App.", pr.c != null ? pct(pr.c) + " " : "")}`)}` : ""}</section>` : ""}
      ${partyDetailCards(id)}
      <section class="card glass" data-grow="list">${cardTitle("ballot", t("In den Parlamenten"))}<div class="rows split">${rows.map(r => `<a class="row" href="#/p/${r.parl}"><span class="grow ellip">${esc(parliamentName(r.parl))}${r.gov ? `<span class="tag">${t("Regierung")}</span>` : ""}</span>
        <span class="num"><b>${pct(r.pct)} %</b></span>${delta(r.d)}<span class="num faint small" style="width:52px;text-align:right">${r.seats != null ? r.seats + " " + t("S.") : ""}</span></a>`).join("") || `<p class="muted small">${t("Derzeit in keinem Wahltrend.")}</p>`}</div></section>
      ${ma ? `<section class="card glass span-all">${cardTitle("line", t("Verlauf") + ": " + esc(parliamentName(main.parl)))}${lineChart(pts, [main.pid], { id: "party-" + id, height: 200 })}</section>` : ""}
    </div>` + footNote();
}

PAGES.info = () => pageHead(t("Mehr"), t("Über Votum und die Daten")) + `<div class="grid">
  <section class="card glass mobile-only">${cardTitle("list", t("Bereiche"))}<div class="rows">
    <a class="row" href="#/analysen"><span class="grow">${t("Analysen")}</span><span class="chev">›</span></a>
    <a class="row" href="#/freiheit"><span class="grow">${t("Freiheitsbarometer")}</span><span class="chev">›</span></a>
    <a class="row" href="#/unterstuetzen"><span class="grow">${t("Unterstützen")}</span><span class="chev">›</span></a></div></section>
  <section class="card glass prose">${cardTitle("info", t("Über Votum"))}
    <p>${t("Votum fasst die Sonntagsfragen aller großen Institute zu einem gewichteten Wahltrend zusammen – für den Bundestag, alle 16 Landtage, das Europaparlament und viele Länder Europas.")}</p>
    <p>${t("Die Web-Version rechnet mit denselben Regeln wie die App für iPhone und iPad. Die App bietet zusätzlich Widgets, Mitteilungen bei neuen Umfragen, Wahlkalender mit Erinnerungen und Farbthemen.")}</p>
    <p><a class="btn primary" href="../#app">${t("Zur App")}</a> <a class="btn" href="https://apps.apple.com/app/votum-politik-umfragen/id6847513547" rel="noopener">${t("Laden im App Store")}</a></p></section>
  <section class="card glass prose">${cardTitle("chart", t("So rechnet Votum"))}
    <ul><li><b>${t("Wahltrend")}:</b> ${t("je Institut die neueste Umfrage der letzten 45 Tage, gewichtet mit einer Halbwertszeit von 14 Tagen und der Wurzel der Befragtenzahl. Jede Partei zählt nur in den Umfragen, die sie einzeln ausweisen; Sonstige ist der Rest bis 100.")}</li>
    <li><b>${t("Sitze")}:</b> ${t("Sainte-Laguë/Schepers mit Sperrklausel (SSW ausgenommen), reguläre Sitzzahl ohne Überhang.")}</li>
    <li><b>${t("Koalitionen")}:</b> ${t("alle Bündnisse aus bis zu vier Parteien mit absoluter Mehrheit der Sitze.")}</li>
    <li><b>${t("Historisch")}:</b> ${t("Liegt die letzte Umfrage mehr als 120 Tage zurück, zeigt Votum die Werte nicht als aktuellen Trend.")}</li></ul></section>
  <section class="card glass prose">${cardTitle("list", t("Daten und Lizenzen"))}
    <ul><li>${t("Umfragen in Deutschland")}: <a href="https://dawum.de">DAWUM</a>, ODC Open Database License.</li>
    <li>${t("Ausland, Wahlergebnisse und Termine")}: <a href="https://github.com/h3pdesign/votum-data">votum-data</a> – ${t("Quelle je Umfrage verlinkt; für einige Länder Wikipedia (CC BY-SA 4.0).")}</li>
    <li>${t("USA")}: <a href="https://votehub.com/polls/">VoteHub</a> (CC BY 4.0), House Clerk, U.S. Senate, FEC, Wikipedia (CC BY-SA 4.0).</li>
    <li>${t("Karten: Natural Earth (gemeinfrei). Parteiprofile: Chapel Hill Expert Survey 2024.")}</li>
    <li>${t("Europawahl 2024")}: ${t("Europäisches Parlament")}.</li>
    <li>${t("Gesetzgebung")}: DIP (${t("Bundestag")}), PADOKA (Sachsen-Anhalt), ${t("Open-Data-Portal des Europäischen Parlaments")} (EU).</li></ul>
    <p class="small muted">${t("Votum ist kein Angebot einer Partei oder eines Umfrageinstituts. Kein Konto, keine Werbung, kein Tracking.")} <a href="../datenschutz.html">${t("Datenschutz")}</a></p></section>
  <section class="card glass">${cardTitle("target", t("Hauptland und Sprache"))}${homeSelect()}</section>
  <section class="card glass">${cardTitle("list", t("Mehr entdecken"))}<div class="rows">
    <a class="row" href="#/kalender"><span class="grow">${t("Wahlkalender")}</span><span class="chev">›</span></a>
    <a class="row" href="#/sachsen-anhalt"><span class="grow">${t("Sonderteil Sachsen-Anhalt")}</span><span class="chev">›</span></a>
    <a class="row" href="#/gesetze/0/laufend"><span class="grow">${t("Gesetzgebung im Bundestag")}</span><span class="chev">›</span></a>
    <a class="row" href="#/gesetze/17/laufend"><span class="grow">${t("EU-Gesetzgebung")}</span><span class="chev">›</span></a>
    <a class="row" href="#/unterstuetzen"><span class="grow">${t("Votum unterstützen")}</span><span class="chev">›</span></a></div></section>
  <section class="card glass">${cardTitle("globe", t("Darstellung"))}
    <div class="seg" role="group" aria-label="${t("Darstellung")}">${[["", "System"], ["light", "Hell"], ["dark", "Dunkel"], ["black", "Schwarz"]].map(([v, l]) => [v, t(l)]).map(([v, l]) => `<button type="button" data-theme-set="${v}" aria-pressed="${(document.documentElement.dataset.theme || "") === v}">${l}</button>`).join("")}</div></section>
</div>` + footNote();

// Support options: the same links as on h3pdesign.github.io.
const SUPPORT = [
  { icon: "cup", kind: "Einmalig", name: "Buy Me a Coffee", text: "Ein Kaffee als kleines Dankeschön, ganz ohne Konto.", cta: "Kaffee spendieren", url: "https://buymeacoffee.com/h3pdesign", primary: true },
  { icon: "heart", kind: "Einmalig", name: "PayPal", text: "Ein frei wählbarer Betrag, direkt per PayPal.", cta: "Per PayPal unterstützen", url: "https://paypal.me/h3pdesign" },
  { icon: "people", kind: "Monatlich", name: "Patreon", text: "Regelmäßige Unterstützung für künftige Apps und Updates.", cta: "Auf Patreon unterstützen", url: "https://www.patreon.com/h3p" },
  { icon: "globe", kind: "Monatlich", name: "GitHub Sponsors", text: "Unterstützt die offene Arbeit dort, wo die Projekte entstehen – auch die Daten hinter Votum.", cta: "Sponsor werden", url: "https://github.com/sponsors/h3pdesign" },
];
PAGES.unterstuetzen = () => pageHead(t("Unterstützen"), t("Votum ist kostenlos, werbefrei und ohne Tracking")) + `<div class="grid">
  <section class="card glass prose span-all">${cardTitle("heart", t("Votum unterstützen"))}
    <p>${t("Votum entsteht unabhängig, ohne Partei, Institut oder Werbung im Hintergrund. Wenn dir die App oder die Web-Version hilft, kannst du die Entwicklung freiwillig unterstützen. Unterstützung schaltet keine zusätzlichen Funktionen frei – alles bleibt für alle frei verfügbar.")}</p>
    <p><a class="btn bmc" href="https://buymeacoffee.com/h3pdesign" target="_blank" rel="noopener">${ICON.cup}${t("Spendier mir einen Kaffee")}</a></p></section>
  ${SUPPORT.map(o => `<section class="card glass prose">${cardTitle(o.icon, o.name, `<span class="tag">${t(o.kind)}</span>`)}
    <p>${t(o.text)}</p>
    <p><a class="btn${o.primary ? " primary" : ""}" href="${o.url}" target="_blank" rel="noopener">${t(o.cta)} →</a></p></section>`).join("")}
  <section class="card glass prose">${cardTitle("bolt", t("In der App"))}
    <p>${t("In Votum für iPhone und iPad findest du unter Mehr ein Trinkgeld per In-App-Kauf. Auch das schaltet keine Funktionen frei.")}</p>
    <p><a class="btn" href="https://apps.apple.com/app/votum-politik-umfragen/id6847513547" rel="noopener">${t("Laden im App Store")}</a></p></section>
  <section class="card glass prose">${cardTitle("info", t("Danke!"))}
    <p>${t("Auch ohne Geld hilfst du: Erzähl anderen von Votum, bewerte die App im App Store oder melde Fehler und Wünsche auf GitHub.")}</p>
    <p><a class="btn" href="https://github.com/h3pdesign/votum-data/issues" target="_blank" rel="noopener">${t("Feedback auf GitHub")}</a></p></section>
</div>` + footNote();

// MARK: - Router, theme, boot

function themeButton() {
  const t = document.documentElement.dataset.theme || "";
  const label = window.t(t === "dark" ? "Dunkel" : t === "black" ? "Schwarz" : t === "light" ? "Hell" : "System");
  return `<button class="theme-btn" type="button" data-theme-cycle aria-label="${window.t("Darstellung")}: ${label}"><svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/></svg>${label}</button>`;
}
function setTheme(t) {
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { t ? localStorage.setItem("votum.theme", t) : localStorage.removeItem("votum.theme"); } catch (e) {}
  render(false);
}

function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  return { page: parts[0] || "inland", arg: parts[1] != null ? Number(parts[1]) : null, raw: parts[1], rest: parts.slice(2).map(decodeURIComponent) };
}
function render(scroll = true) {
  const { page, arg, raw, rest } = route();
  const view = document.getElementById("view");
  const home = homeParl();
  const tab = (page === "gesetze" || page === "gesetz") && arg === US_CONGRESS ? "usa" : page === "gesetze" || page === "gesetz" ? (arg === home || home === BUNDESTAG && arg < 1000 && arg !== EUROPE ? "inland" : "ausland") : page === "p" ? (arg === home || home === BUNDESTAG && arg != null && arg < 1000 ? "inland" : "ausland") : page === "partei" || page === "kalender" ? "" : page === "eu" ? "ausland" : page === "sachsen-anhalt" ? "inland" : page;
  applyLanguage();
  document.querySelectorAll("#tabs a").forEach(a => { if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  // On phones these tabs live under Mehr, so Mehr shows as current there.
  const underMore = !!document.querySelector(`#tabs a.more-tab[data-tab="${tab}"]`);
  document.querySelector('#tabs a[data-tab="info"]').classList.toggle("holds-current", underMore);
  let html;
  if (page === "p" && arg != null) html = parliamentPage(arg);
  else if (page === "partei" && arg != null) html = partyPage(arg);
  else if (page === "gesetze" && arg != null) html = lawListPage(arg, rest[0]);
  else if (page === "gesetz" && arg != null) html = lawPage(arg, rest.join("/"));
  else if (page === "eu" && raw) html = euGroupPage(raw);
  else html = (PAGES[page] || PAGES.inland)();
  view.innerHTML = html;
  document.getElementById("themeBtn").innerHTML = themeButton().replace(/^<button[^>]*>|<\/button>$/g, "");
  const title = view.querySelector("h1")?.textContent;
  document.title = title ? `${title} – Votum` : `Votum – ${t("Web-Version")}`;
  const bar = view.querySelector(".sections"), here = bar?.querySelector("[aria-current]");
  if (here) bar.scrollLeft = here.offsetLeft - (bar.clientWidth - here.offsetWidth) / 2;
  bindCharts();
  bindFreedom();
  layoutGrids();
  pollAfterRender();
  if (scroll) { window.scrollTo(0, 0); view.focus({ preventScroll: true }); }
  document.getElementById("stand").textContent = D.stand.de ? `${t("Daten vom")} ${new Date(D.stand.de).toLocaleString(LOCALE, { dateStyle: "short", timeStyle: "short" })}${D.stand.live ? " · live" : ""}` : "";
}

let appNavs = 0;
document.addEventListener("click", e => {
  const fj = e.target.closest("a[data-freedom-jump]");
  const fg = e.target.closest("a[data-freedom-go]");
  if (fg) freedomCountry = fg.dataset.freedomGo;
  if (fj) { e.preventDefault(); if (!document.getElementById("f-" + fj.dataset.freedomJump)) { freedomFilter = "all"; freedomCat = ""; render(false); } const entry = document.getElementById("f-" + fj.dataset.freedomJump); if (entry) { for (let d = entry; d; d = d.parentElement?.closest("details")) d.open = true; layoutGrids(); entry.scrollIntoView({ behavior: "smooth", block: "start" }); } return; }
  if (e.target.closest("a[data-back]") && appNavs > 0) { e.preventDefault(); history.back(); return; }
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.share != null) {
    const data = { title: b.dataset.share, url: location.href };
    if (navigator.share) navigator.share(data).catch(() => {});
    else navigator.clipboard?.writeText(location.href).then(() => { b.textContent = t("Link kopiert"); });
    return;
  }
  if (b.dataset.vote != null) { sendVote(b.dataset.law, Number(b.dataset.parl), Number(b.dataset.vote)); return; }
  if (b.dataset.withdraw != null) { withdrawVote(b.dataset.withdraw); return; }
  if (b.dataset.overlay != null) {
    showOverlay = !showOverlay;
    try { localStorage.setItem("votum.electionOverlay", showOverlay ? "1" : "0"); } catch (e) {}
    const at = [...document.querySelectorAll("[data-overlay]")].indexOf(b);
    render(false);
    document.querySelectorAll("[data-overlay]")[at]?.focus({ preventScroll: true });
    return;
  }
  if (b.dataset.usRange) { const [k, r] = b.dataset.usRange.split(":"); usRange[k] = r; const y = window.scrollY; render(false); window.scrollTo(0, y); return; }
  if (b.dataset.freedom) { freedomCountry = b.dataset.freedom; freedomCat = ""; const y = window.scrollY; render(false); window.scrollTo(0, y); return; }
  if (b.dataset.voiceLoad) { loadVoice(b.dataset.voiceLoad, b.dataset.voiceUrl); return; }
  if (b.dataset.freedomRange) { freedomLong = b.dataset.freedomRange === String(FREEDOM_LONG_FROM); const y = window.scrollY; render(false); window.scrollTo(0, y); return; }
  if (b.dataset.freedomFilter) { freedomFilter = b.dataset.freedomFilter; const y = window.scrollY; render(false); window.scrollTo(0, y); return; }
  if (b.dataset.freedomCat != null) { freedomCat = b.dataset.freedomCat; freedomFilter = "all"; render(false); document.getElementById("f-list")?.scrollIntoView({ block: "start" }); return; }
  if (b.dataset.lawParl != null) { feedLawParl = b.dataset.lawParl === "" ? null : Number(b.dataset.lawParl); feedLimit = 16; render(false); return; }
  if (b.dataset.filter) { feedFilter = b.dataset.filter; feedLimit = 16; render(false); }
  else if (b.id === "moreBtn") { feedLimit += 30; render(false); }
  else if (b.dataset.range) {
    const { page, arg } = route();
    historyRange[page === "p" ? arg : page === "inland" ? homeParl() : page === "sachsen-anhalt" ? SACHSEN_ANHALT : insightParl] = b.dataset.range; render(false);
  } else if (b.dataset.inst) { insightInst = Number(b.dataset.inst); render(false); }
  else if (b.hasAttribute("data-theme-cycle") || b.id === "themeBtn") {
    const order = ["", "light", "dark", "black"], cur = document.documentElement.dataset.theme || "";
    setTheme(order[(order.indexOf(cur) + 1) % order.length]);
  } else if (b.hasAttribute("data-theme-set")) setTheme(b.dataset.themeSet);
});
document.addEventListener("input", e => {
  if (e.target.id === "lawSearch") { lawQuery = e.target.value; const box = document.getElementById("lawList"); box.innerHTML = lawListBody(Number(box.dataset.parl), box.dataset.filter); }
});
document.addEventListener("change", e => {
  if (e.target.id === "lawArea") { lawArea = e.target.value; const box = document.getElementById("lawList"); box.innerHTML = lawListBody(Number(box.dataset.parl), box.dataset.filter); return; }
  if (e.target.id === "langPick" || e.target.classList.contains("lang-select")) { const v = e.target.value; if (v) localStorage.setItem(LANG_KEY, v); else localStorage.removeItem(LANG_KEY); render(false); return; }
  if (e.target.id === "homePick") { const v = Number(e.target.value); if (v) localStorage.setItem(HOME_KEY, v); else localStorage.removeItem(HOME_KEY); render(false); return; }
  if (e.target.id === "instPick") { insightInst = Number(e.target.value); const y = window.scrollY; render(false); window.scrollTo(0, y); return; }
  if (e.target.id === "bvlPick") { bvlParty = Number(e.target.value); const y = window.scrollY; render(false); window.scrollTo(0, y); return; }
  if (e.target.id === "parlPick") { insightParl = Number(e.target.value); insightInst = null; render(false); }
});
// Opening a note changes the height of its card ("toggle" does not bubble).
document.addEventListener("toggle", e => { if (e.target.closest("#view .grid")) layoutGrids(); }, true);
window.addEventListener("hashchange", () => { appNavs++; render(); });
let lastWidth = window.innerWidth, resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { layoutGrids(); if (Math.abs(window.innerWidth - lastWidth) > 60) { lastWidth = window.innerWidth; const y = window.scrollY; render(false); window.scrollTo(0, y); } }, 250);
});

async function getJSON(url, timeout = 30000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(timer); }
}

async function boot() {
  const [de, intl, maps, profiles, eu] = await Promise.allSettled([
    getJSON("../germany.json"), getJSON("../international.json"), getJSON("data/maps.json"), getJSON("data/party-profiles.json"), getJSON("data/europe-2024.json"),
  ]);
  if (de.status !== "fulfilled" && intl.status !== "fulfilled") {
    document.getElementById("view").innerHTML = `<div class="empty"><h2>${t("Daten nicht verfügbar")}</h2><p>${t("Bitte später erneut versuchen.")}</p></div>`;
    return;
  }
  if (intl.status === "fulfilled") { ingest(intl.value, true); ingestVotum(intl.value.Votum || {}); D.stand.intl = intl.value.Database?.Last_Update; }
  if (de.status === "fulfilled") { ingest(de.value, false); D.stand.de = de.value.Database?.Last_Update; }
  if (maps.status === "fulfilled") D.maps = maps.value;
  if (profiles.status === "fulfilled") D.profiles = profiles.value;
  if (eu.status === "fulfilled") D.eu = eu.value;
  render();
  D.lawsState = "loading";
  getJSON("../laws.json").then(v => {
    D.laws = {};
    for (const x of v.Parliaments || []) D.laws[Number(x.ID)] = { id: Number(x.ID), name: x.Name, period: x.Period, source: x.Source, items: x.Items || [] };
    D.lawsState = "loaded";
  }).catch(() => { D.lawsState = "failed"; }).finally(() => { const y = window.scrollY; render(false); window.scrollTo(0, y); });
  D.usaState = "loading";
  getJSON("../usa.json").then(v => { D.usa = v; D.usaState = "loaded"; }).catch(() => { D.usaState = "failed"; }).finally(() => { if (route().page === "usa" || route().page === "feed") { const y = window.scrollY; render(false); window.scrollTo(0, y); } });
  getJSON("../freedom.json").then(v => { D.freedom = v; }).catch(() => { D.freedomState = "failed"; }).finally(() => { if (route().page === "freiheit" || route().page === "inland") { const y = window.scrollY; render(false); window.scrollTo(0, y); } });
  getJSON("../parties.json").then(v => { D.partyData = v; cache.delete("eugroups"); if (route().page === "partei" || route().page === "analysen") { const y = window.scrollY; render(false); window.scrollTo(0, y); } }).catch(() => {});
  // Fresher German polls straight from DAWUM when the browser may read them.
  try {
    const live = await getJSON("https://api.dawum.de/", 25000);
    const t = live.Database?.Last_Update;
    if (t && (!D.stand.de || new Date(t) > new Date(D.stand.de))) {
      const y = window.scrollY;
      ingest(live, false); D.stand.de = t; D.stand.live = true;
      render(false); window.scrollTo(0, y);
    }
  } catch (e) { /* mirror stays */ }
}
document.fonts?.ready.then(() => layoutGrids());
boot();
