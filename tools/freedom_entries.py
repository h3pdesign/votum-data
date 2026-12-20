# Source of docs/freedom.json: edit entries here, then run  python3 tools/freedom_entries.py > docs/freedom.json
import json
def S(label, url, kind): return {"label": label, "url": url, "kind": kind}
E = []
def add(id, country, cat, direction, weight, status, date, title_de, title_en, sum_de, sum_en, sources, in_force=None, until=None, review=None, region=None, in_force_text=None):
    e = dict(id=id, country=country, category=cat, direction=direction, weight=weight, status=status, date=date,
             inForce=in_force, until=until, title={"de": title_de, "en": title_en}, summary={"de": sum_de, "en": sum_en}, sources=sources)
    if region: e["region"] = region
    if in_force_text: e["inForceText"] = in_force_text
    if review: e["review"] = review
    E.append(e)

# ---------- Deutschland ----------
add("de-vds-2015", "DE", "privacy", "restrict", 3, "suspended", "2015-10-16",
 "Vorratsdatenspeicherung (Speicherpflicht für Verkehrsdaten)", "Data retention act (traffic data)",
 "Pflicht für Anbieter, Verkehrs- und Standortdaten anlasslos 4 bis 10 Wochen zu speichern. Wurde vor dem Start 2017 ausgesetzt; nach dem EuGH-Urteil SpaceNet (2022) unanwendbar.",
 "Required providers to retain traffic and location data for 4 to 10 weeks without suspicion. Suspended before it started in 2017; inapplicable after the CJEU SpaceNet ruling (2022).",
 [S("EuGH C-793/19 SpaceNet", "https://curia.europa.eu/juris/liste.jsf?num=C-793/19", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2026/vorratsdatenspeicherung-bundestag-beschliesst-drei-monate-speicherfrist/", "independent")],
 in_force=None, until="2022-09-20")
add("de-bnd-2016", "DE", "privacy", "restrict", 2, "struck_down", "2016-12-23",
 "BND-Gesetz: Ausland-Ausland-Fernmeldeaufklärung", "BND Act: foreign-to-foreign signals intelligence",
 "Gesetzliche Grundlage für die strategische Überwachung von Kommunikation zwischen Ausländern im Ausland. Das Bundesverfassungsgericht erklärte sie 2020 in wesentlichen Teilen für verfassungswidrig; 2021 neu gefasst.",
 "Legal basis for bulk interception of communications between foreigners abroad. The Federal Constitutional Court found key parts unconstitutional in 2020; rewritten in 2021.",
 [S("BVerfG 1 BvR 2835/17", "https://www.bundesverfassungsgericht.de/SharedDocs/Pressemitteilungen/DE/2020/bvg20-037.html", "official"),
  S("Gesellschaft für Freiheitsrechte (Klägerin)", "https://freiheitsrechte.org/en/bnd-gesetz-2", "independent"),
  S("Reporter ohne Grenzen", "https://rsf.org/en/news/worldwide-mass-surveillance-germanys-intelligence-service-declared-unconstitutional-landmark-ruling", "independent")],
 in_force="2017-01-01", until="2020-05-19")
add("de-netzdg-2017", "DE", "speech", "restrict", 2, "replaced", "2017-06-30",
 "Netzwerkdurchsetzungsgesetz (NetzDG)", "Network Enforcement Act (NetzDG)",
 "Große Plattformen mussten offensichtlich rechtswidrige Inhalte binnen 24 Stunden löschen, sonst drohten Bußgelder. Kritik: Anreiz zum übermäßigen Löschen. Seit 2024 weitgehend durch den Digital Services Act abgelöst.",
 "Large platforms had to remove manifestly unlawful content within 24 hours or face fines. Critics warned of over-removal. Largely superseded by the Digital Services Act in 2024.",
 [S("Gesetzestext", "https://www.gesetze-im-internet.de/netzdg/", "official"),
  S("Human Rights Watch", "https://www.hrw.org/de/news/2018/02/14/deutschland-netzdg-mangelhafter-ansatz-gegen-online-vergehen", "independent")],
 in_force="2017-10-01", until="2024-05-14")
add("de-trojaner-2017", "DE", "privacy", "restrict", 2, "in_force", "2017-06-22",
 "Staatstrojaner in der Strafprozessordnung", "State spyware in criminal procedure",
 "Erlaubt Quellen-Telekommunikationsüberwachung und Online-Durchsuchung von Geräten im Strafverfahren. Das Bundesverfassungsgericht beschränkte 2025 die Quellen-TKÜ auf schwere Straftaten, hielt den Rest aber für verfassungsgemäß.",
 "Allows interception at the source and remote searches of devices in criminal cases. In 2025 the Federal Constitutional Court limited source interception to serious crimes and upheld the rest.",
 [S("BVerfG 1 BvR 180/23", "https://www.bundesverfassungsgericht.de/SharedDocs/Pressemitteilungen/EN/2025/bvg25-069.html", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2025/bundesverfassungsgericht-teilerfolg-gegen-staatstrojaner/", "independent")],
 in_force="2017-08-24")
add("de-baypag-2018", "DE", "assembly", "restrict", 1, "in_force", "2018-05-15",
 "Bayern: Polizeiaufgabengesetz („drohende Gefahr“)", "Bavaria: Police Tasks Act (\"impending danger\")",
 "Erlaubt der bayerischen Polizei Eingriffe schon bei „drohender Gefahr“, einschließlich längerer Präventivhaft. Landesrecht, gilt nur in Bayern.",
 "Lets Bavarian police intervene at the stage of an \"impending danger\", including longer preventive detention. State law, applies in Bavaria only.",
 [S("Bayerisches GVBl. 2018, S. 301", "https://www.bayern.landtag.de/www/ElanTextAblage_WP17/GVBl/2018/2018_09/GVBL-2018-09%20S%20301%2017-20425.pdf", "official"),
  S("Legal Tribune Online", "https://www.lto.de/recht/hintergruende/h/bayern-polizeiaufgabengesetz-landtag-beschlossen-proteste-verfassungsklagen", "independent")],
 in_force="2018-05-25", region="Bayern")
add("de-notbremse-2021", "DE", "assembly", "restrict", 3, "expired", "2021-04-22",
 "Bundesnotbremse (Ausgangssperren, Kontaktbeschränkungen)", "Federal emergency brake (curfews, contact limits)",
 "Bundesweit automatische nächtliche Ausgangssperren und Kontaktbeschränkungen bei hohen Corona-Inzidenzen. Befristet bis Ende Juni 2021; vom Bundesverfassungsgericht als verfassungsgemäß bestätigt.",
 "Automatic nationwide night curfews and contact limits at high COVID incidence. Limited to end of June 2021; upheld by the Federal Constitutional Court.",
 [S("BVerfG 1 BvR 781/21", "https://www.bundesverfassungsgericht.de/SharedDocs/Pressemitteilungen/DE/2021/bvg21-101.html", "official"),
  S("Legal Tribune Online", "https://www.lto.de/recht/hintergruende/h/bverfg-1bvr78121-1bvr97121-corona-bundes-notbremse-massnahmen-kontakt-ausgang-schule-kinder-covid-grundrechte", "independent")],
 in_force="2021-04-23", until="2021-06-30")
add("de-versg-nrw-2021", "DE", "assembly", "restrict", 1, "in_force", "2021-12-17",
 "NRW: Versammlungsgesetz", "North Rhine-Westphalia: Assembly Act",
 "Neues Landesversammlungsrecht mit u. a. einem „Militanzverbot“ und Kontrollstellen. Landesrecht, gilt nur in NRW.",
 "New state assembly law including a \"militancy ban\" and checkpoints. State law, applies in NRW only.",
 [S("recht.nrw.de: VersG NRW", "https://recht.nrw.de/lrgv/gesetz/07012022-versammlungsgesetz-des-landes-nordrhein-westfalen-versammlungsgesetz-nrw-versg/", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2023/versammlungsgesetz-nrw-verfassungsbeschwerde-gegen-einschraenkung-der-versammlungsfreiheit-eingereicht/", "independent")],
 in_force="2022-01-07", region="Nordrhein-Westfalen")
add("de-lobbyreg-2022", "DE", "civil", "expand", 1, "in_force", "2021-03-25",
 "Lobbyregistergesetz", "Lobbying Register Act",
 "Pflichtregister für Interessenvertretung gegenüber Bundestag und Bundesregierung; mehr Transparenz.",
 "Mandatory register for lobbying of the Bundestag and federal government; more transparency.",
 [S("Gesetzestext", "https://www.gesetze-im-internet.de/lobbyrg/", "official"),
  S("Deutscher Bundestag", "https://www.bundestag.de/dokumente/textarchiv/2021/kw12-de-lobbyregister-798182", "official"),
  S("Verfassungsblog", "https://verfassungsblog.de/lobbyrg/", "independent")],
 in_force="2022-01-01")
add("de-hinschg-2023", "DE", "civil", "expand", 1, "in_force", "2023-05-12",
 "Hinweisgeberschutzgesetz", "Whistleblower Protection Act",
 "Schützt Personen, die Missstände in Unternehmen und Behörden melden, vor Repressalien. Setzt die EU-Whistleblower-Richtlinie um.",
 "Protects people who report wrongdoing in companies and authorities from retaliation. Implements the EU Whistleblower Directive.",
 [S("Gesetzestext", "https://www.gesetze-im-internet.de/hinschg/", "official"),
  S("Whistleblower-Netzwerk", "https://www.whistleblower-net.de/", "independent")],
 in_force="2023-07-02")
add("de-compact-2024", "DE", "press", "restrict", 1, "struck_down", "2024-07-16",
 "Verbot des Magazins „Compact“", "Ban of the magazine \"Compact\"",
 "Das Bundesinnenministerium verbot die Compact-Magazin GmbH als Verein. Das Bundesverwaltungsgericht hob das Verbot 2025 auf: Die Äußerungen rechtfertigten unter Abwägung mit der Presse- und Meinungsfreiheit kein Verbot.",
 "The Federal Interior Ministry banned Compact-Magazin GmbH as an association. The Federal Administrative Court lifted the ban in 2025, weighing press and speech freedom.",
 [S("BVerwG 6 A 4.24", "https://www.bverwg.de/pm/2025/48", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2026/compact-verfassungsfeindlich-aber-nicht-verboten/", "independent")],
 in_force="2024-07-16", until="2025-06-24")
add("de-bverfg-gg-2024", "DE", "judiciary", "expand", 2, "in_force", "2024-12-19",
 "Grundgesetz schützt Struktur des Bundesverfassungsgerichts", "Basic Law protects the Constitutional Court's structure",
 "Amtszeit, Altersgrenze, Zahl der Richter und Senate sowie die Bindungswirkung der Urteile stehen nun im Grundgesetz und sind nur noch mit Zweidrittelmehrheit änderbar.",
 "Term, age limit, number of judges and senates and the binding effect of rulings are now in the Basic Law and need a two-thirds majority to change.",
 [S("Deutscher Bundestag", "https://www.bundestag.de/dokumente/textarchiv/2024/kw51-de-bundesverfassungsgericht-1033220", "official"),
  S("Legal Tribune Online", "https://www.lto.de/recht/nachrichten/n/bverfg-grundgesetz-verfassungsaenderung-bundesrat-resilienz", "independent")],
 in_force="2024-12-28")
add("de-ip-2026", "DE", "privacy", "restrict", 3, "adopted", "2026-12-18",
 "IP-Adressspeicherung (drei Monate)", "IP address retention (three months)",
 "Internetanbieter müssen anlasslos drei Monate speichern, welchem Anschluss sie wann welche IP-Adresse zugeteilt haben. Inhalte und besuchte Seiten werden nicht gespeichert. Vom Bundestag beschlossen; Pflicht ab 2027.",
 "Internet providers must retain, without suspicion, for three months which connection was assigned which IP address and when. Content and sites visited are not stored. Passed by the Bundestag; obligation from 2027.",
 [S("Deutscher Bundestag", "https://www.bundestag.de/dokumente/textarchiv/2026/kw26-de-ip-adressen-1191866", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2026/vorratsdatenspeicherung-bundestag-beschliesst-drei-monate-speicherfrist/", "independent")],
 in_force="2027-06-01", in_force_text="Mitte 2027")
add("de-sicherheitspaket-2026", "DE", "privacy", "restrict", 3, "proposed", "2026-04-29",
 "Überwachungspaket: biometrischer Internetabgleich und Datenanalyse", "Surveillance package: biometric web matching and data analysis",
 "Drei Gesetzentwürfe der Bundesregierung: Polizei soll Fotos von Verdächtigen mit Bildern aus dem Internet abgleichen und Daten automatisiert analysieren dürfen. Im parlamentarischen Verfahren.",
 "Three government bills: police could match suspects' photos against images from the internet and run automated data analysis. In parliament.",
 [S("Deutscher Bundestag (hib 431/2026)", "https://www.bundestag.de/presse/hib/kurzmeldungen-1182468", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2026/faq-das-ueberwachungspaket-der-bundesregierung/", "independent")])

# ---------- Dänemark ----------
add("dk-blasphemy-2017", "DK", "speech", "expand", 1, "in_force", "2017-06-02",
 "Blasphemie-Paragraf abgeschafft", "Blasphemy law repealed",
 "Das Folketing strich § 140 des Strafgesetzbuchs, der Gotteslästerung unter Strafe stellte.",
 "The Folketing repealed section 140 of the Criminal Code, which made blasphemy a crime.",
 [S("Folketinget L 170 (som vedtaget)", "https://www.eu.dk/ripdf/samling/20161/lovforslag/l170/20161_l170_som_vedtaget.pdf", "official"),
  S("End Blasphemy Laws", "https://end-blasphemy-laws.org/2017/06/blasphemy-law-abolished-denmark/", "independent"),
  S("CIVICUS Monitor", "https://monitor.civicus.org/explore/blasphemy-law-scrapped-healthy-press-freedom-denmark/", "independent")],
 in_force="2017-06-03", in_force_text="Juni 2017")
add("dk-veil-2018", "DK", "assembly", "restrict", 1, "in_force", "2018-05-31",
 "Verbot der Gesichtsverhüllung im öffentlichen Raum", "Ban on face coverings in public",
 "Verbietet das Verhüllen des Gesichts in der Öffentlichkeit, mit Bußgeld. Betrifft vor allem Burka und Nikab.",
 "Bans covering the face in public, punishable by a fine. Mainly affects burqa and niqab.",
 [S("Folketinget L 219 (som vedtaget)", "https://www.eu.dk/ripdf/samling/20171/lovforslag/l219/20171_l219_som_vedtaget.pdf", "official"),
  S("Amnesty International", "https://amnesty.org/en/latest/news/2018/05/denmark-face-veil-ban-a-discriminatory-violation-of-womens-rights", "independent"),
  S("Human Rights Watch", "https://www.hrw.org/news/2018/06/01/denmarks-face-veil-ban-latest-harmful-trend", "independent")],
 in_force="2018-08-01")
add("dk-whistle-2021", "DK", "civil", "expand", 1, "in_force", "2021-06-29",
 "Whistleblower-Gesetz", "Whistleblower Protection Act",
 "Schützt Hinweisgeber in Unternehmen und Behörden; setzt die EU-Richtlinie um.",
 "Protects whistleblowers in companies and authorities; implements the EU directive.",
 [S("Retsinformation, LOV 1436/2021", "https://www.retsinformation.dk/eli/lta/2021/1436/pdf", "official"),
  S("Lovguiden", "https://www.lovguiden.dk/loven/lov-om-beskyttelse-af-whistleblowere/1", "independent")],
 in_force="2021-12-17")
add("dk-logning-2022", "DK", "privacy", "restrict", 3, "in_force", "2022-03-29",
 "Logning: allgemeine Speicherung von Verkehrsdaten", "Logging: general retention of traffic data",
 "Nach EuGH-Vorgaben neu geregelt: Anbieter speichern Verkehrsdaten aller Nutzer ein Jahr lang, gestützt auf eine Bedrohung der nationalen Sicherheit. Wird jährlich per Verordnung verlängert, zuletzt bis März 2027.",
 "Reworked after CJEU rulings: providers retain all users' traffic data for one year, justified by a national security threat. Renewed each year by order, latest until March 2027.",
 [S("Retsinformation, BEK 397/2026", "https://www.retsinformation.dk/eli/lta/2026/397/dan/pdf", "official"),
  S("Institut for Menneskerettigheder", "https://menneskeret.dk/files/media/document/Logning%20af%20teledata%20i%20et%20menneskeretligt%20perspektiv%20notat.pdf", "independent")],
 in_force="2022-03-30")
add("dk-quran-2023", "DK", "speech", "restrict", 1, "in_force", "2023-12-07",
 "Verbot unangemessener Behandlung religiöser Schriften", "Ban on improper treatment of religious texts",
 "Stellt das öffentliche Verbrennen, Zerreißen oder Beschmutzen von Schriften mit großer religiöser Bedeutung (z. B. Koran, Bibel) unter Strafe. Begründet mit der Sicherheitslage nach Koranverbrennungen 2023.",
 "Criminalises publicly burning, tearing or defiling texts of significant religious importance (e.g. Quran, Bible). Justified by the security situation after Quran burnings in 2023.",
 [S("Lovtidende, LOV 1554/2023", "https://lovtidende.dk/api/pdf/240851", "official"),
  S("Library of Congress", "https://www.loc.gov/item/global-legal-monitor/2023-12-14/denmark-parliament-approves-government-amendment-of-penal-code-criminalizing-inappropriate-treatment-of-holy-texts/", "independent")],
 in_force="2023-12-14")
add("dk-u15-2026", "DK", "speech", "restrict", 2, "proposed", "2026-09-07",
 "Altersgrenze 15 für soziale Medien", "Age limit of 15 for social media",
 "Gesetzentwurf: Kinder unter 15 dürfen bestimmte soziale Medien und Videoplattformen nicht mehr nutzen, auch bestehende Konten. Plattformen sollen das Alter prüfen. Anhörung im September 2026, Einbringung ins Folketing Anfang 2027, geplantes Inkrafttreten 1. Juli 2027.",
 "Draft bill: children under 15 may no longer use certain social media and video platforms, including existing accounts. Platforms are to verify age. Consultation in September 2026, introduction early 2027, planned entry into force 1 July 2027.",
 [S("Digitaliseringsministeriet", "https://fudm.dk/aktuelt/pressemeddelelser/2026/september/nu-kommer-aldersgraense-regering-og-aftalepartier-saetter-haardt-ind-mod-sociale-medier", "official"),
  S("Plesner", "https://plesner.com/en/news/new-draft-bill-social-media-age-limits-denmark", "independent"),
  S("AP / PBS", "https://www.pbs.org/newshour/world/denmarks-government-aims-to-ban-access-to-social-media-for-children-aged-under-15", "independent")],
 in_force_text="geplant 1. Juli 2027")
add("dk-ombud-2026", "DK", "press", "restrict", 2, "adopted", "2026-12-17",
 "Medienombudsmann", "Media Ombudsman Act",
 "Neue unabhängige Behörde, die Influencer, Blogs und Online-Medien (in der Regel ab 15.000 Followern, nur bei Nachrichten und Tatsachenbehauptungen) an „gute Veröffentlichungspraxis“ bindet und Gegendarstellungen anordnen kann; Nichtbefolgen wird mit Bußgeld bestraft. Mit 67 zu 41 Stimmen beschlossen. Kritiker wie Justitia sehen Risiken für die Meinungsfreiheit, die Regierung spricht von Verantwortung für alle Medien.",
 "New independent body that holds influencers, blogs and online media (usually from 15,000 followers, only for news and factual claims) to \"good publication practice\" and can order replies; non-compliance is fined. Passed 67 to 41. Critics such as Justitia see risks for free speech; the government frames it as equal accountability for all media.",
 [S("Folketinget L 83", "https://www.ft.dk/samling/20261/lovforslag/l83/index.htm", "official"),
  S("Kulturministeriet: politische Einigung", "https://kum.dk/fileadmin/_kum/4_Ministeriet/Politiske_aftaler/2025/Aftale_om_opdatering_af_medieansvarssystemet.pdf", "official"),
  S("Nordisk Post", "https://www.nordiskpost.com/2026/12/19/denmark-media-ombudsman-law-free-speech/", "independent")],
 in_force="2027-01-01", in_force_text="1. Jan. 2027 (Teile später, Datum bestimmt der Minister)")

# ---------- EU ----------
add("eu-gdpr-2016", "EU", "privacy", "expand", 3, "in_force", "2016-04-27",
 "Datenschutz-Grundverordnung (DSGVO)", "General Data Protection Regulation (GDPR)",
 "Einheitliche Datenschutzrechte für alle in der EU: Auskunft, Löschung, Widerspruch, hohe Bußgelder bei Verstößen.",
 "Uniform data protection rights across the EU: access, erasure, objection, high fines for breaches.",
 [S("EUR-Lex 2016/679", "https://eur-lex.europa.eu/eli/reg/2016/679/oj", "official"),
  S("noyb", "https://noyb.eu/node/1611", "independent")],
 in_force="2018-05-25")
add("eu-cjeu-lqdn-2020", "EU", "privacy", "expand", 0, "ruling", "2020-10-06",
 "EuGH: allgemeine Vorratsdatenspeicherung nur ausnahmsweise", "CJEU: general data retention only as an exception",
 "Urteil La Quadrature du Net: anlasslose Speicherung von Verkehrsdaten ist nur bei ernster Bedrohung der nationalen Sicherheit und befristet zulässig. Urteile zählen nicht selbst in den Index, sondern beenden oder begrenzen die betroffenen Maßnahmen.",
 "La Quadrature du Net ruling: suspicionless retention of traffic data is allowed only for a serious threat to national security and for a limited time. Rulings do not count in the index themselves; they end or limit the measures concerned.",
 [S("EuGH C-511/18", "https://curia.europa.eu/juris/liste.jsf?num=C-511/18", "official"),
  S("La Quadrature du Net", "https://www.laquadrature.net/en/", "independent")])
add("eu-rol-2020", "EU", "judiciary", "expand", 2, "in_force", "2020-12-16",
 "Rechtsstaatsmechanismus für EU-Gelder", "Rule-of-law conditionality for EU funds",
 "EU-Mittel können gekürzt werden, wenn Verstöße gegen die Rechtsstaatlichkeit den EU-Haushalt gefährden. 2022 erstmals gegen Ungarn angewendet.",
 "EU funds can be cut where rule-of-law breaches threaten the EU budget. First used against Hungary in 2022.",
 [S("EUR-Lex 2020/2092", "https://eur-lex.europa.eu/eli/reg/2020/2092/oj", "official"),
  S("Human Rights Watch", "https://www.hrw.org/news/2022/02/16/eu-top-court-approves-linking-eu-funds-rule-law", "independent")],
 in_force="2021-01-01")
add("eu-whistle-2019", "EU", "civil", "expand", 1, "in_force", "2019-10-23",
 "Whistleblower-Richtlinie", "Whistleblower Directive",
 "EU-weiter Mindestschutz für Hinweisgeber; Umsetzungsfrist Dezember 2021.",
 "EU-wide minimum protection for whistleblowers; transposition deadline December 2021.",
 [S("EUR-Lex 2019/1937", "https://eur-lex.europa.eu/eli/dir/2019/1937/oj", "official"),
  S("Lovguiden (Umsetzung DK)", "https://www.lovguiden.dk/loven/lov-om-beskyttelse-af-whistleblowere/1", "independent"),
  S("Whistleblower-Netzwerk (Umsetzung DE)", "https://www.whistleblower-net.de/", "independent")],
 in_force="2021-12-17")
add("eu-chat1-2021", "EU", "privacy", "restrict", 2, "in_force", "2021-07-14",
 "Chatkontrolle 1.0 (Übergangsverordnung)", "Chat Control 1.0 (interim regulation)",
 "Erlaubt Anbietern, private Nachrichten freiwillig nach Missbrauchsdarstellungen zu durchsuchen, als Ausnahme von der ePrivacy-Richtlinie. Im Juli 2026 bis 3. April 2028 verlängert; Ende-zu-Ende-verschlüsselte Dienste sind ausgenommen.",
 "Lets providers voluntarily scan private messages for child sexual abuse material, as an exception to the ePrivacy Directive. Extended in July 2026 until 3 April 2028; end-to-end encrypted services are excluded.",
 [S("EUR-Lex 2021/1232", "https://eur-lex.europa.eu/eli/reg/2021/1232/oj", "official"),
  S("Euronews: Verlängerung 2026", "https://de.euronews.com/2026/07/28/eu-verlaengert-chatkontrolle-streit", "independent"),
  S("netzpolitik.org", "https://netzpolitik.org/2026/verlaengerung-der-ausnahmeregelung-rat-liess-chatkontrolle-verhandlungen-sehenden-auges-scheitern/", "independent")],
 in_force="2021-08-02", until="2028-04-03")
add("eu-tco-2021", "EU", "speech", "restrict", 1, "in_force", "2021-04-29",
 "Verordnung gegen terroristische Online-Inhalte", "Terrorist Content Online Regulation",
 "Behörden können Plattformen anweisen, terroristische Inhalte binnen einer Stunde zu entfernen, auch grenzüberschreitend ohne richterliche Anordnung.",
 "Authorities can order platforms to remove terrorist content within one hour, also across borders and without a court order.",
 [S("EUR-Lex 2021/784", "https://eur-lex.europa.eu/eli/reg/2021/784/oj", "official"),
  S("EDRi", "https://edri.org/our-work/european-parliament-confirms-new-online-censorship-powers/", "independent")],
 in_force="2022-06-07")
add("eu-csar-2022", "EU", "privacy", "restrict", 3, "proposed", "2022-05-11",
 "Chatkontrolle 2.0 (CSA-Verordnung)", "Chat Control 2.0 (CSA Regulation)",
 "Entwurf, nach dem Anbieter per Anordnung private Kommunikation nach Missbrauchsdarstellungen durchsuchen müssten. Rat und Parlament verhandeln; im Dezember 2026 ohne Einigung.",
 "Proposal under which providers could be ordered to scan private communications for abuse material. Council and Parliament are negotiating; no deal as of December 2026.",
 [S("EUR-Lex COM(2022) 209", "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52022PC0209", "official"),
  S("Patrick Breyer", "https://www.patrick-breyer.de/en/chat-control-2-0-trilogue-update-no-mass-scanning-deal-for-now-european-parliament-stands-firm-against-search-plans/", "independent")])
add("eu-dsa-2022", "EU", "speech", "mixed", 3, "in_force", "2022-10-19",
 "Digital Services Act", "Digital Services Act",
 "Pflichten für Plattformen beim Umgang mit illegalen Inhalten und systemischen Risiken, zugleich neue Rechte für Nutzer (Begründung, Beschwerde, Transparenz). Bewertung umstritten, daher „gemischt“.",
 "Duties for platforms on illegal content and systemic risks, plus new user rights (reasons, appeals, transparency). Assessment contested, hence \"mixed\".",
 [S("EUR-Lex 2022/2065", "https://eur-lex.europa.eu/eli/reg/2022/2065/oj", "official"),
  S("EDRi", "https://edri.org/our-work/the-dsa-fails-to-reign-in-the-most-harmful-digital-platform-businesses-but-it-is-still-useful/", "independent")],
 in_force="2024-02-17")
add("eu-cjeu-spacenet-2022", "EU", "privacy", "expand", 0, "ruling", "2022-09-20",
 "EuGH SpaceNet: deutsche Vorratsdatenspeicherung unionsrechtswidrig", "CJEU SpaceNet: German data retention breaches EU law",
 "Das deutsche Gesetz von 2015 ist mit EU-Recht unvereinbar. Gezielte Speicherung und IP-Adressen bleiben unter Bedingungen möglich.",
 "Germany's 2015 law is incompatible with EU law. Targeted retention and IP addresses remain possible under conditions.",
 [S("EuGH C-793/19", "https://curia.europa.eu/juris/liste.jsf?num=C-793/19", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2026/vorratsdatenspeicherung-bundestag-beschliesst-drei-monate-speicherfrist/", "independent")])
add("eu-cjeu-lqdn2-2024", "EU", "privacy", "restrict", 0, "ruling", "2024-04-30",
 "EuGH: IP-Speicherung auch für einfache Straftaten möglich", "CJEU: IP retention possible for ordinary crime",
 "Urteil La Quadrature du Net II: allgemeine Speicherung von IP-Adressen ist zur Verfolgung von Straftaten generell zulässig, wenn sie streng von anderen Daten getrennt wird.",
 "La Quadrature du Net II: general retention of IP addresses is allowed to prosecute crime in general if strictly separated from other data.",
 [S("EuGH C-470/21", "https://curia.europa.eu/juris/liste.jsf?num=C-470/21", "official"),
  S("La Quadrature du Net", "https://www.laquadrature.net/en/", "independent")])
add("eu-slapp-2024", "EU", "press", "expand", 1, "in_force", "2024-04-11",
 "Anti-SLAPP-Richtlinie", "Anti-SLAPP Directive",
 "Schutz von Journalisten und Aktivisten vor missbräuchlichen Klagen in grenzüberschreitenden Fällen; Umsetzung bis Mai 2026.",
 "Protects journalists and activists from abusive lawsuits in cross-border cases; transposition by May 2026.",
 [S("EUR-Lex 2024/1069", "https://eur-lex.europa.eu/eli/dir/2024/1069/oj", "official"),
  S("IPI / MFRR", "https://ipi.media/as-deadline-passes-mfrr-renews-call-for-urgent-transposition-of-eu-anti-slapp-directive/", "independent")],
 in_force="2026-05-07")
add("eu-emfa-2024", "EU", "press", "expand", 2, "in_force", "2024-04-11",
 "Europäisches Medienfreiheitsgesetz (EMFA)", "European Media Freedom Act (EMFA)",
 "Schützt redaktionelle Unabhängigkeit und Quellen, verbietet Spähsoftware gegen Journalisten bis auf eng begrenzte Ausnahmen, schafft Transparenz bei Medieneigentum und staatlicher Werbung.",
 "Protects editorial independence and sources, bans spyware against journalists save narrow exceptions, requires transparency of media ownership and state advertising.",
 [S("EUR-Lex 2024/1083", "https://eur-lex.europa.eu/eli/reg/2024/1083/oj", "official"),
  S("IPI", "https://ipi.media/eu-after-entry-into-force-political-will-now-crucial-for-european-media-freedom-act-success/", "independent")],
 in_force="2025-08-08")
add("eu-aiact-2024", "EU", "privacy", "mixed", 2, "in_force", "2024-06-13",
 "KI-Verordnung: verbotene Praktiken", "AI Act: prohibited practices",
 "Verbietet u. a. Social Scoring und das ungezielte Sammeln von Gesichtsbildern, erlaubt aber Echtzeit-Gesichtserkennung durch Polizei in Ausnahmefällen. Daher „gemischt“.",
 "Bans social scoring and untargeted scraping of face images, among others, but allows real-time police facial recognition in exceptional cases. Hence \"mixed\".",
 [S("EUR-Lex 2024/1689", "https://eur-lex.europa.eu/eli/reg/2024/1689/oj", "official"),
  S("EDRi", "https://edri.org/our-work/how-to-fight-biometric-mass-surveillance-after-the-ai-act-a-legal-and-practical-guide/", "independent")],
 in_force="2025-02-02")

# ---------- Ergänzungen (Runde 2) ----------
add("de-hass-2021", "DE", "speech", "restrict", 2, "in_force", "2020-06-18",
 "Gesetz gegen Rechtsextremismus und Hasskriminalität", "Act against right-wing extremism and hate crime",
 "Höhere Strafen für Beleidigung im Netz, Schutz nach § 188 StGB auch für Kommunalpolitiker, neue Straftatbestände bei Drohungen. Plattformen müssen bestimmte Posts samt IP-Adresse an das BKA melden (ab Februar 2022). Ziel ist Schutz vor Hass, Kritiker sahen Risiken für Meinungsfreiheit und Datenschutz.",
 "Higher penalties for online insults, protection under section 188 of the Criminal Code extended to local politicians, new threat offences. Platforms must report certain posts with IP address to the Federal Criminal Police (from February 2022). Aimed at curbing hate; critics saw risks to speech and privacy.",
 [S("Deutscher Bundestag: Beschluss", "https://www.bundestag.de/dokumente/textarchiv/2020/kw25-de-rechtsextremismus-701104", "official"),
  S("beck-aktuell", "https://www.beck-aktuell.de/heute-im-recht/rechtspolitik-gesetzgebung/gesetzespaket-gegen-hass-und-hetze-tritt-am-03-april-in-kraft-2021-04-01", "independent")],
 in_force="2021-04-03")
add("de-vsr-2021", "DE", "privacy", "restrict", 2, "in_force", "2021-06-10",
 "Staatstrojaner für alle Geheimdienste", "State spyware for all intelligence services",
 "Das Gesetz zur Anpassung des Verfassungsschutzrechts erlaubt den Verfassungsschutzämtern, dem MAD und dem BND das Hacken von Geräten (Quellen-TKÜ). Anbieter müssen bei der Installation helfen. Verfassungsbeschwerden sind anhängig.",
 "The act amending intelligence law allows the domestic intelligence offices, military counterintelligence and the BND to hack devices (source interception). Providers must help install the software. Constitutional complaints are pending.",
 [S("Deutscher Bundestag: Abstimmung", "https://www.bundestag.de/parlament/plenum/abstimmung/abstimmung/?id=742", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2021/verfassungsschutz-und-bundespolizei-bundestag-beschliesst-staatstrojaner-fuer-geheimdienste-und-vor-straftaten/", "independent")],
 in_force="2021-07-09", in_force_text="Juli 2021")
add("de-130-2022", "DE", "speech", "restrict", 1, "in_force", "2022-10-20",
 "Volksverhetzung: Leugnen von Völkermord und Kriegsverbrechen", "Incitement: denial of genocide and war crimes",
 "Neuer § 130 Abs. 5 StGB: öffentliches Billigen, Leugnen oder gröbliches Verharmlosen von Völkermord, Verbrechen gegen die Menschlichkeit und Kriegsverbrechen wird strafbar, wenn es den öffentlichen Frieden stören kann. Ohne öffentliche Debatte in ein anderes Gesetz eingefügt, was Kritik auslöste.",
 "New section 130(5) of the Criminal Code: publicly condoning, denying or grossly trivialising genocide, crimes against humanity and war crimes becomes a crime if it can disturb public peace. Added to an unrelated bill without public debate, which drew criticism.",
 [S("Deutscher Bundestag (hib 572/2022)", "https://www.bundestag.de/presse/hib/kurzmeldungen-916934", "official"),
  S("netzpolitik.org", "https://netzpolitik.org/2022/meinungsfreiheit-im-netz-paragraf-zur-volksverhetzung-verschaerft/", "independent"),
  S("Legal Tribune Online", "https://www.lto.de/recht/hintergruende/h/volksverhetzung-voelkermord-kriegsverbechen-groeblich-verharmlosen-billigen-leugnen-130-stgb-holocaust", "independent")],
 in_force="2022-10-22", in_force_text="Oktober 2022")
add("de-bpolg-2026", "DE", "privacy", "restrict", 2, "adopted", "2026-09-25",
 "Neues Bundespolizeigesetz", "New Federal Police Act",
 "Die Bundespolizei erhält Befugnisse zur Telekommunikationsüberwachung bei Extremismus und Schleusung sowie anlasslose Stichprobenkontrollen in Waffen- und Messerverbotszonen an Bahnhöfen und in Zügen. Im zweiten Anlauf mit Kanzlermehrheit beschlossen.",
 "The Federal Police gain telecom interception powers for extremism and smuggling, plus suspicion-less random checks in weapon and knife ban zones at stations and on trains. Passed with an absolute majority at the second attempt.",
 [S("Deutscher Bundestag", "https://www.bundestag.de/dokumente/textarchiv/2026/kw39-de-bundespolizeigesetz-1211314", "official"),
  S("beck-aktuell", "https://www.beck-aktuell.de/heute-im-recht/rechtspolitik-gesetzgebung/bundestag-billigt-bundespolizeigesetz-reform-befugnisse-tk-ueberwachung-abschiebungshaft-kontrollen-2026-09-25", "independent"),
  S("Legal Tribune Online", "https://www.lto.de/recht/hintergruende/h/neues-bundespolizei-gesetz-zweimal-beschlossen-kanzlermehrheit", "independent")],
 review="Inkrafttreten nach Verkündung eintragen.")
add("dk-donation-2021", "DK", "civil", "restrict", 1, "in_force", "2021-03-13",
 "Verbot von Spenden aus antidemokratischen Quellen", "Ban on donations from anti-democratic sources",
 "Empfänger in Dänemark dürfen von Personen und Organisationen auf einer staatlichen Verbotsliste nicht mehr als 10.000 Kronen pro Jahr annehmen, auch von ausländischen Staatsstellen. Über die Liste entscheidet der Integrationsminister; Verstöße kosten Bußgeld. Ziel ist der Schutz der Demokratie.",
 "Recipients in Denmark may not accept more than DKK 10,000 a year from people or organisations on a state prohibition list, including foreign state bodies. The integration minister decides the list; breaches are fined. Aimed at protecting democracy.",
 [S("Retsinformation, LOV 414/2021", "https://www.retsinformation.dk/eli/lta/2021/414/pdf", "official"),
  S("The Copenhagen Post", "https://cphpost.dk/?p=122893", "independent")],
 in_force="2021-03-15")
add("dk-deepfake-2026", "DK", "speech", "mixed", 1, "proposed", "2026-10-08",
 "Schutz von Gesicht und Stimme vor Deepfakes", "Protecting face and voice from deepfakes",
 "Gesetzentwurf: Realistische Deepfakes von Gesicht und Stimme einer Person dürfen ohne deren Zustimmung nicht geteilt werden. Satire, Parodie und Kritik bleiben erlaubt. Schützt Persönlichkeitsrechte, schränkt aber auch Veröffentlichungen ein, daher „gemischt“.",
 "Bill: realistic deepfakes of a person's face and voice may not be shared without consent. Satire, parody and criticism stay allowed. Protects personal rights but also limits publication, hence \"mixed\".",
 [S("EU-Kommission, IP Helpdesk", "https://intellectual-property-helpdesk.ec.europa.eu/news-events/news/denmarks-proposed-copyright-rules-deepfakes-2026-06-01_en", "official"),
  S("Euronews", "https://www.euronews.com/2026/10/08/denmark-introduces-a-bill-protecting-peoples-faces-and-voices-from-deepfakes", "independent"),
  S("Verfassungsblog", "https://verfassungsblog.de/copyrighting-voice-and-image/", "independent")],
 in_force_text="geplant Anfang 2027")
add("eu-europol-2022", "EU", "privacy", "restrict", 1, "in_force", "2022-06-08",
 "Europol-Verordnung: große Datensätze", "Europol Regulation: large datasets",
 "Europol darf große Datensätze auch über Personen ohne festgestellten Bezug zu Straftaten verarbeiten und Daten direkt mit Privatunternehmen austauschen; bereits gesammelte Datensätze wurden rückwirkend legalisiert. Der EU-Datenschutzbeauftragte klagte dagegen.",
 "Europol may process large datasets including people with no established link to crime and exchange data directly with private companies; existing datasets were legalised retroactively. The EU data protection supervisor went to court against it.",
 [S("EUR-Lex 2022/991", "https://eur-lex.europa.eu/eli/reg/2022/991/oj", "official"),
  S("EDPS", "https://edps.europa.eu/press-publications/press-news/press-releases/2022/amended-europol-regulation-weakens-data", "official"),
  S("eucrim", "https://eucrim.eu/news/amended-europol-regulation-in-force-criticism-remains/", "independent")],
 in_force="2022-06-28")
add("eu-omnibus-2025", "EU", "privacy", "restrict", 3, "proposed", "2025-11-19",
 "Digital-Omnibus: Änderungen an DSGVO und ePrivacy", "Digital Omnibus: changes to GDPR and ePrivacy",
 "Kommissionsvorschlag zur „Vereinfachung“: u. a. pseudonymisierte Daten für manche Empfänger nicht mehr als personenbezogen, berechtigtes Interesse für KI-Training, Ausnahmen bei Auskunft, Transparenz und Cookie-Einwilligung. Rat hat am 21. Oktober 2026 seine Position beschlossen; Parlament berät.",
 "Commission \"simplification\" proposal: pseudonymised data no longer personal for some recipients, legitimate interest for AI training, exceptions for access requests, transparency and cookie consent. Council agreed its position on 21 October 2026; Parliament is deliberating.",
 [S("EDPB/EDPS-Stellungnahme", "https://www.edpb.europa.eu/node/9297_en", "official"),
  S("EDRi", "https://edri.org/our-work/eu-governments-call-it-simplification-but-their-data-omnibus-deal-considerably-weakens-our-rights/", "independent"),
  S("noyb", "https://noyb.eu/node/1611", "independent")],
 review="Datum des Kommissionsvorschlags (November 2025) im Amtsblatt prüfen.")

# ---------- Maßnahmen gegen die AfD (Runde 3) ----------
add("de-afd-verdacht-2021", "DE", "parties", "restrict", 2, "in_force", "2021-02-25",
 "Verfassungsschutz beobachtet die AfD als Verdachtsfall", "Domestic intelligence monitors the AfD as a suspected case",
 "Das Bundesamt für Verfassungsschutz stuft die AfD als rechtsextremistischen Verdachtsfall ein und darf sie mit nachrichtendienstlichen Mitteln beobachten. Die Verwaltungsgerichte Köln (2022) und Münster (2024) bestätigten das. Befürworter sehen wehrhafte Demokratie, Kritiker einen Eingriff in den Wettbewerb der Parteien.",
 "The Federal Office for the Protection of the Constitution classifies the AfD as a suspected right-wing extremist case and may monitor it with intelligence methods. The administrative courts of Cologne (2022) and Münster (2024) upheld this. Supporters see a defensive democracy, critics an intervention in party competition.",
 [S("OVG NRW 5 A 1218/22", "https://justiz.nrw/JM/Presse/presse_weitere/PresseOVG/33_240702/5-A-1218_22-_AfD_.pdf", "official"),
  S("Bundesamt für Verfassungsschutz", "https://verfassungsschutz.de/SharedDocs/pressemitteilungen/EN/2024/press-release-2024-1-afd.html", "official"),
  S("Legal Tribune Online", "https://www.lto.de/recht/nachrichten/n/ovg-muenster-5-a1216-22-5-a1217-22-5-a1218-22-afd-verdachtsfall-rechtsextremismus-verfassungsschutz-einstufung-reaktionen", "independent")],
 in_force="2022-03-08", in_force_text="seit März 2022 (nach VG Köln)")
add("de-afd-gesichert-2025", "DE", "parties", "restrict", 2, "suspended", "2025-05-02",
 "Einstufung der AfD als „gesichert rechtsextremistisch“", "Classification of the AfD as \"confirmed right-wing extremist\"",
 "Das Bundesamt für Verfassungsschutz stufte die AfD im Mai 2025 hoch und sagte wenige Tage später zu, das bis zu einer Gerichtsentscheidung nicht umzusetzen. Das VG Köln untersagte die Einstufung im Eilverfahren am 26. Februar 2026 vorläufig; das Hauptverfahren läuft. Zählt nicht, weil nie wirksam.",
 "The domestic intelligence office upgraded the AfD's classification in May 2025 and days later agreed not to apply it until a court ruled. The Cologne administrative court provisionally barred the classification on 26 February 2026; the main case is pending. Does not count because it never took effect.",
 [S("Legal Tribune Online: Stillhaltezusage", "https://www.lto.de/recht/nachrichten/n/13l110925-vg-koeln-verfassungsschutz-gibt-stillhaltezusage-ab-afd", "independent"),
  S("beck-aktuell: VG Köln 13 L 1109/25", "https://www.beck-aktuell.de/heute-im-recht/rechtsprechung/vg-koeln-13l1109-25-einstufung-afd-gesichert-rechtsextremistisch-2026-02-26", "independent"),
  S("ZDFheute", "https://www.zdfheute.de/politik/deutschland/afd-gericht-einstufung-rechtsextrem-100.html", "independent")],
 review="Amtliche Quelle (Pressemitteilung BfV 2025 oder VG Köln) noch ergänzen.")
add("de-afd-verbot", "DE", "parties", "restrict", 3, "proposed", "2025-01-30",
 "Debatte über ein AfD-Verbotsverfahren", "Debate on banning the AfD",
 "Ein Parteiverbot kann nur das Bundesverfassungsgericht auf Antrag von Bundestag, Bundesrat oder Bundesregierung aussprechen. Ein Gruppenantrag kam im Januar 2025 im Bundestag zur Beratung, wurde aber nicht beschlossen. Bis November 2026 ist kein Antrag gestellt; SPD und Linke fordern ihn, die Koalition ist uneins.",
 "Only the Federal Constitutional Court can ban a party, on application by the Bundestag, Bundesrat or federal government. A cross-party motion was debated in the Bundestag in January 2025 but not adopted. As of November 2026 no application has been filed; SPD and Left call for one, the coalition is divided.",
 [S("ZDFheute", "https://www.zdfheute.de/politik/deutschland/afd-gericht-einstufung-rechtsextrem-100.html", "independent"),
  S("politfacts: Stand November 2026", "https://politfacts.de/demokratie-politik/afd-verbot-pruefung", "independent")],
 review="Amtliche Quelle (Bundestags-Drucksache des Gruppenantrags 2025) und Datum prüfen.")

# ---------- EU: weitere Einschränkungen (Runde 4) ----------
add("eu-idfinger-2019", "EU", "privacy", "restrict", 3, "in_force", "2019-06-20",
 "Pflicht-Fingerabdrücke im Personalausweis", "Mandatory fingerprints in identity cards",
 "Neue Personalausweise in allen Mitgliedstaaten müssen zwei Fingerabdrücke auf dem Chip speichern; gilt seit August 2021 und betrifft praktisch alle Bürger. Der EuGH hielt das 2024 mit dem Datenschutz für vereinbar, erklärte die Verordnung aber wegen falscher Rechtsgrundlage für ungültig; sie gilt bis zur Neufassung, spätestens Ende 2026, weiter.",
 "New identity cards in all member states must store two fingerprints on the chip; applies since August 2021 and affects practically all citizens. In 2024 the CJEU found this compatible with data protection but annulled the regulation for its wrong legal basis; it stays in force until replaced, at the latest end of 2026.",
 [S("EUR-Lex 2019/1157", "https://eur-lex.europa.eu/eli/reg/2019/1157/oj", "official"),
  S("EuGH C-61/22 (FRA-Rechtsprechungsdatenbank)", "https://fra.europa.eu/en/caselaw-reference/cjeu-case-c-6122-judgment", "official"),
  S("EDRi", "https://edri.org/our-work/mandatory-fingerprints-on-ids-will-be-up-for-re-negotiation/", "independent"),
  S("eucrim", "https://eucrim.eu/news/cjeu-ruling-on-fingerprints-in-identity-cards/", "independent")],
 in_force="2021-08-02")
add("eu-rt-2022", "EU", "press", "restrict", 2, "in_force", "2022-03-01",
 "Sendeverbot für RT und Sputnik", "Broadcast ban on RT and Sputnik",
 "Als Sanktion nach dem russischen Angriff auf die Ukraine verbietet der Rat die Verbreitung von RT und Sputnik in der EU, auch online; später auf weitere russische Staatsmedien ausgeweitet. Das EU-Gericht bestätigte das Verbot 2022. Medienrechtler kritisierten, dass ein politisches Gremium ohne Medienaufsicht ein Sendeverbot verhängt.",
 "As a sanction after Russia's attack on Ukraine, the Council bans the distribution of RT and Sputnik in the EU, online too; later extended to further Russian state media. The General Court upheld the ban in 2022. Media lawyers criticised a political body imposing a broadcast ban without a media regulator.",
 [S("EuG T-125/22, Pressemitteilung", "https://curia.europa.eu/jcms/upload/docs/application/pdf/2022-07/cp220132en.pdf", "official"),
  S("Inforrm (Voorhoof)", "https://inforrm.org/2022/05/08/eu-silences-russian-state-media-a-step-in-the-wrong-direction-dirk-voorhoof/", "independent"),
  S("Columbia Global Freedom of Expression", "https://globalfreedomofexpression.columbia.edu/publications/eu-silences-russian-state-media-a-step-in-the-wrong-direction/", "independent")],
 in_force="2022-03-02")
add("eu-pruem-2024", "EU", "privacy", "restrict", 1, "in_force", "2024-03-13",
 "Prüm II: automatischer Abgleich von Gesichtsbildern", "Prüm II: automated exchange of facial images",
 "Polizeibehörden der Mitgliedstaaten können künftig automatisiert Gesichtsbilder und Polizeiakten abgleichen, zusätzlich zu DNA, Fingerabdrücken und Kfz-Daten. Zivilgesellschaftliche Organisationen bezweifeln Notwendigkeit und Verhältnismäßigkeit.",
 "Police in member states can automatically search facial images and police records, in addition to DNA, fingerprints and vehicle data. Civil society organisations question necessity and proportionality.",
 [S("EUR-Lex 2024/982", "https://eur-lex.europa.eu/eli/reg/2024/982/oj", "official"),
  S("EDRi", "https://edri.org/?p=51001", "independent"),
  S("eucrim", "https://eucrim.eu/news/prum-ii-regulation-enters-into-force/", "independent")],
 in_force="2024-04-25", in_force_text="April 2024, Anwendung schrittweise")
add("eu-ees-2025", "EU", "privacy", "restrict", 1, "in_force", "2017-11-30",
 "Einreise-/Ausreisesystem (EES)", "Entry/Exit System (EES)",
 "Bei der Einreise in den Schengenraum werden von Nicht-EU-Bürgern Gesichtsbild und Fingerabdrücke erfasst und zentral gespeichert. Seit 12. Oktober 2025 in Betrieb. Betrifft Drittstaatsangehörige, nicht EU-Bürger.",
 "Non-EU travellers entering the Schengen area have their facial image and fingerprints recorded and stored centrally. Operating since 12 October 2025. Affects third-country nationals, not EU citizens.",
 [S("EU-Kommission", "https://home-affairs.ec.europa.eu/news/new-entryexit-system-went-live-12-october-2025-10-13_en", "official"),
  S("EDPS", "https://www.edps.europa.eu/press-publications/press-news/press-releases/2025/supervising-entry-operations-entryexit-system_de", "official"),
  S("eucrim", "https://eucrim.eu/news/gradual-roll-out-of-entryexit-system-started/", "independent")],
 in_force="2025-10-12")
add("eu-hybrid-2025", "EU", "speech", "restrict", 1, "in_force", "2025-12-15",
 "Sanktionen gegen Publizisten wegen „Informationsmanipulation“", "Sanctions on commentators for \"information manipulation\"",
 "Unter dem 2024 geschaffenen Sanktionsregime gegen russische hybride Bedrohungen listet der Rat auch westliche Publizisten und Analysten, etwa den Schweizer Ex-Oberst Jacques Baud: Vermögen eingefroren, Einreise verboten. Kritiker sehen eine Sanktion von Meinungsäußerungen ohne Gerichtsverfahren.",
 "Under the 2024 sanctions regime against Russian hybrid threats, the Council also lists Western commentators and analysts, such as Swiss ex-colonel Jacques Baud: assets frozen, entry banned. Critics see opinions being sanctioned without a court procedure.",
 [S("EU, Listung Dezember 2025", "https://euneighbourseast.eu/news/latest-news/russian-hybrid-threats-eu-sanctions-twelve-individuals-and-two-entities-over-information-manipulation-and-cyber-attacks/", "official"),
  S("Verfassungsblog", "https://verfassungsblog.de/the-eu-sanctions-against-jacques-baud-and-the-crisis-of-freedom-of-expression/", "independent"),
  S("Euronews", "https://www.euronews.com/my-europe/2025/12/18/who-are-the-westerners-sanctioned-by-the-eu-for-spreading-russian-propaganda", "independent")],
 in_force="2025-12-15")
add("eu-cash-2024", "EU", "privacy", "restrict", 2, "adopted", "2024-05-31",
 "Bargeldobergrenze 10.000 Euro", "Cash payment limit of EUR 10,000",
 "Die Geldwäscheverordnung verbietet Händlern ab Juli 2027, Barzahlungen über 10.000 Euro anzunehmen; Staaten dürfen niedrigere Grenzen setzen. Ab 3.000 Euro müssen Kunden identifiziert werden. Ziel ist Geldwäschebekämpfung, Kritiker sehen einen Eingriff in die finanzielle Privatsphäre.",
 "The Anti-Money Laundering Regulation bars traders from accepting cash payments above EUR 10,000 from July 2027; states may set lower limits. Customers must be identified from EUR 3,000. Aimed at money laundering; critics see an intrusion into financial privacy.",
 [S("EUR-Lex 2024/1624", "https://eur-lex.europa.eu/eli/reg/2024/1624/oj", "official"),
  S("Europäisches Parlament", "https://www.europarl.europa.eu/news/en/press-room/20240419IPR20586/", "official"),
  S("eucrim", "https://eucrim.eu/news/the-eu-new-aml-single-rulebook-regulation/", "independent")],
 in_force="2027-07-10", in_force_text="10. Juli 2027")

data = {
  "Version": 1,
  "Updated": "2026-12-20",
  "Status": "draft",
  "Countries": {"DK": {"de": "Dänemark", "en": "Denmark"}, "DE": {"de": "Deutschland", "en": "Germany"}, "EU": {"de": "Europäische Union", "en": "European Union"}},
  "Categories": {
    "press": {"de": "Presse & Medien", "en": "Press & media"},
    "speech": {"de": "Meinung & Internet", "en": "Speech & internet"},
    "privacy": {"de": "Privatsphäre & Überwachung", "en": "Privacy & surveillance"},
    "assembly": {"de": "Versammlung & öffentlicher Raum", "en": "Assembly & public space"},
    "judiciary": {"de": "Justiz & Rechtsstaat", "en": "Courts & rule of law"},
    "civil": {"de": "Zivilgesellschaft & Transparenz", "en": "Civil society & transparency"},
    "parties": {"de": "Parteien & politischer Wettbewerb", "en": "Parties & political competition"}
  },
  "Method": {
    "de": "Jede Maßnahme hat ein Gewicht: 1 = betrifft eine Gruppe, eine Region oder einen engen Bereich, 2 = betrifft viele Menschen, 3 = betrifft praktisch alle (z. B. alle Kommunikationsdaten) oder die Grundstruktur des Staates. Einschränkungen zählen negativ, Stärkungen positiv, gemischte Maßnahmen mit 0. Gezählt wird nur, was am Jahresende in Kraft ist; aufgehobene, ausgesetzte oder vom Gericht gekippte Maßnahmen fallen ab dem Datum heraus. Entwürfe und beschlossene, noch nicht geltende Gesetze stehen in der Liste, zählen aber erst ab Inkrafttreten. Gerichtsurteile zählen nicht selbst, sie beenden oder begrenzen Maßnahmen. Jeder Eintrag braucht eine amtliche und eine unabhängige Quelle.",
    "en": "Each measure has a weight: 1 = affects one group, region or narrow area, 2 = affects many people, 3 = affects practically everyone (e.g. all communications data) or the basic structure of the state. Restrictions count negative, strengthening measures positive, mixed measures as 0. Only measures in force at year end count; repealed, suspended or struck-down measures drop out from that date. Proposals and passed laws not yet in force are listed but count only from entry into force. Court rulings do not count themselves; they end or limit measures. Every entry needs an official and an independent source."
  },
  "Indices": [
    {"name": "V-Dem Liberal Democracy Index", "url": "https://v-dem.net/data_analysis/CountryGraph/"},
    {"name": "Freedom House – Freedom in the World", "url": "https://freedomhouse.org/countries/freedom-world/scores"},
    {"name": "RSF – World Press Freedom Index", "url": "https://rsf.org/en/index"},
    {"name": "EU Rule of Law Report", "url": "https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/upholding-rule-law/rule-law/rule-law-mechanism/2025-rule-law-report_en"}
  ],
  "Entries": sorted(E, key=lambda e: e["date"])
}
print(json.dumps(data, ensure_ascii=False, indent=1))
