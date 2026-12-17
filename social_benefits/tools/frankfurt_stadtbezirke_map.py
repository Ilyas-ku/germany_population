"""Build frankfurt_map_stadtbezirke.html: SGB II per 1,000 residents in Frankfurt Stadtbezirke, December 2025.

Geometry: sources/frankfurt/stadtbezirke_wfs.geojson (WFS_Stadtgebietsgliederung, layer Stadtbezirke).
Data: same ASW tables as build.py. Uses frankfurt_map.html as the page template.
"""
import json, re, html, sys
from pathlib import Path
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from build import FFM_MERGE  # noqa: E402

RAW = ROOT / "sources/frankfurt"


def tables(path):
    t = path.read_text(encoding="utf-8")
    return [[[html.unescape(re.sub("<[^>]+>", "", c)).strip() for c in re.findall(r"<t[hd].*?</t[hd]>", tr, re.S)]
             for tr in re.findall(r"<tr.*?</tr>", tb, re.S)] for tb in re.findall(r"<table.*?</table>", t, re.S)]


n = lambda s: int(s.replace(".", ""))
big = [t for t in tables(RAW / "rlb_stadtbezirke_2024_2025.html") if len(t) > 50]
rec, st_of, st_of_k, tot = {}, {}, {}, {}
for yi, year in ((1, 2025),):
    st = None
    for r in big[yi][1:]:
        if re.match(r"^\d\d - ", r[0]):
            st, r = r[0], r[1:]
        if "insgesamt" in r[0]:
            tot[year] = n(r[1]); continue
        code = r[0].split()[0]
        rec[(code, year)] = n(r[1])
        st_of[code] = st[5:]
        st_of_k[code] = st[:2]
# The 2024 tab is not used: its Stadtbezirk values do not add up to the official 2024 Stadtteil totals
# (sources/frankfurt/rlb_stadtteile_2024.json) for 40 of 45 Stadtteile. 2025 adds up exactly; checked here.
off = {d["STADTTEILE"]: d["INSGESAMT_1"] for d in json.load(open(RAW / "rlb_stadtteile_2025.json"))}
agg = {}
for (c, y), v in rec.items():
    agg[st_of_k[c]] = agg.get(st_of_k[c], 0) + v
assert all(agg[k] == off[k] for k in agg), "2025 Stadtbezirke do not add up to Stadtteile"

e = [t for t in tables(RAW / "einwohner_stadtbezirke_2000_2025.html") if len(t) > 50][0]
assert e[0][-2:] == ["2024", "2025"]
pop, ptot = {}, {}
for r in e[2:]:
    if r[0] == "Gesamt":
        ptot = {2025: n(r[-1])}; continue
    if re.match(r"^\d\d - ", r[0]):
        r = r[1:]
    code = FFM_MERGE.get(r[0], r[0])
    for k, y in ((-2, 2024), (-1, 2025)):
        pop[(code, y)] = pop.get((code, y), 0) + n(r[k])

geo = json.load(open(RAW / "stadtbezirke_wfs.geojson"))["features"]
groups = {}
for f in geo:
    c = f"{int(f['properties']['STBZ_ID']):03d}"
    groups.setdefault(FFM_MERGE.get(c, c), []).append(shape(f["geometry"]))
codes = sorted({c for c, _ in rec})
NODATA = set(groups) - set(codes)  # 327 Gateway Gardens: in geometry, no rows in either table
assert NODATA == {"327"} and set(codes) <= set(groups), set(groups) ^ set(codes)

merged = {}
for a, b in FFM_MERGE.items():
    merged.setdefault(b, []).append(a)


def rnd(g):
    m = mapping(g.simplify(0.00008, preserve_topology=True))
    def r(x):
        return [r(i) for i in x] if isinstance(x[0], (list, tuple)) else [round(x[0], 5), round(x[1], 5)]
    return m["type"], r(m["coordinates"])


D = []
for c in codes:
    t, coords = rnd(unary_union(groups[c]))
    name = f"{st_of[c]} {c}" + (f"+{'+'.join(merged[c])}" if c in merged else "")
    D.append(dict(k=c, n=name, r25=rec[(c, 2025)], p25=pop[(c, 2025)], t=t, c=coords))
X = []
for c in sorted(NODATA):
    t, coords = rnd(unary_union(groups[c]))
    X.append(dict(k=c, n="Gateway Gardens 327", t=t, c=coords))

D25 = sorted(D, key=lambda o: o["r25"] / o["p25"])
lo, hi = D25[0], D25[-1]
print(f"{len(D)} units; min {lo['n']} {1000*lo['r25']/lo['p25']:.1f}, max {hi['n']} {1000*hi['r25']/hi['p25']:.1f}; "
      f"min pop {min(o['p25'] for o in D)}; totals {tot} {ptot}")

s = (ROOT / "frankfurt_map.html").read_text(encoding="utf-8")
s = re.sub(r"const D=\[.*?\];\n", lambda m: "const D=" + json.dumps(D, ensure_ascii=False, separators=(",", ":")) + ";\n", s, count=1, flags=re.S)
s = re.sub(r"const CITY25=\{[^}]*\},CITY24=\{[^}]*\};",
           "const X=" + json.dumps(X, separators=(",", ":")) + f";const CITY25={{r:{tot[2025]},p:{ptot[2025]}}};", s)
s = s.replace("grid-template-columns:9.5em", "grid-template-columns:12.5em")
s = s.replace("и изменение к 2024", "")
s = re.sub(r"<h1>.*?</h1>", "<h1>Bürgergeld во Франкфурте по 115 Stadtbezirke</h1>", s, flags=re.S)
s = re.sub(r'<p class="lead">.*?</p>',
           '<p class="lead">Получатели Bürgergeld (SGB II) на 1000 жителей в Stadtbezirke Франкфурта-на-Майне, декабрь 2025. '
           'Это самая мелкая единица, по которой город публикует эти данные. Stadtteil-уровень: <code>frankfurt_map.html</code>.</p>', s, flags=re.S)
s = re.sub(r"<title>.*?</title>", "<title>Bürgergeld во Франкфурте по Stadtbezirke</title>", s)
s = re.sub(r'<meta name="claude:search" content="[^"]*">',
           '<meta name="claude:search" content="Хороплетная карта 115 Stadtbezirke Франкфурта-на-Майне: получатели Bürgergeld (SGB II) на 1000 жителей, декабрь 2025. Наведение показывает числа; рядом рейтинг полосами.">', s)
fmt = lambda x: f"{x:,}".replace(",", " ")
mtxt = "; ".join(k + "+" + "+".join(sorted(v)) for k, v in sorted(merged.items()))
notes = f'''<div class="notes">
  <p><b>Что считается.</b> Получатели SGB II: Regelleistungsberechtigte плюс sonstige Leistungsberechtigte, декабрь, данные Bundesagentur für Arbeit. Население — регистр жителей на 31.12. По городу {fmt(tot[2025])} получателей (2025), {fmt(tot[2025] - sum(o["r25"] for o in D))} из них не отнесены к Stadtbezirk.</p>
  <p><b>Объединения.</b> В таблице получателей город сам объединил часть Stadtbezirke: {mtxt}. Население и границы объединены так же. В названии: Stadtteil и код Stadtbezirk.</p>
  <p><b>Размер.</b> В Stadtbezirk от {fmt(min(o["p25"] for o in D))} до {fmt(max(o["p25"] for o in D))} жителей; в малых показатель менее устойчив.</p>
  <p><b>Только 2025.</b> Значения 2024 на уровне Stadtbezirke не сходятся с официальными итогами по Stadtteile, поэтому изменение не показано. Значения 2025 сходятся точно во всех 45 Stadtteile.</p>
  <p><b>Gateway Gardens (327)</b> есть в границах города, но не в таблицах получателей и населения: закрашен серым.</p>
  <p><b>Источники.</b> <a href="https://statistikportal.frankfurt.de/ASW/ASW.dll?aw=Soziales%2FRegelleistungsberechtigte+in+der+Grundsicherung+f%C3%BCr+Arbeitsuchende">Statistikportal Frankfurt: Regelleistungsberechtigte</a> и «Einwohnerinnen und Einwohner nach Geschlecht», уровень Stadtbezirke; границы — <a href="https://geowebdienste.frankfurt.de/WFS_Stadtgebietsgliederung?service=WFS&amp;request=GetCapabilities">WFS Stadtgebietsgliederung</a>, слой Stadtbezirke (упрощены). Лицензия данных: dl-de/by-2-0.</p>
</div>
</main>'''
s = re.sub(r'<div class="notes">.*?</div>\n</main>', lambda m: notes, s, flags=re.S)
JS = [  # template edits: 2025 only, grey no-data polygons
    ("o.v24=1000*o.r24/o.p24;o.dv=Math.round(10*(o.v25-o.v24))/10||0", ""),
    ("const city25=1000*CITY25.r/CITY25.p,city24=1000*CITY24.r/CITY24.p;", "const city25=1000*CITY25.r/CITY25.p;"),
    (" ['',fmt(city25-city24,1).replace(/^(?=\\d)/,'+'),'к декабрю 2024 ('+fmt(city24)+')'],\n", ""),
    ("D.forEach(o=>each(o,", "D.concat(X).forEach(o=>each(o,"),
    ("join('')}\"/>`).join('');\n}", "join('')}\"/>`).join('')+X.map(o=>`<path class=\"nd\" fill=\"var(--empty)\" stroke=\"var(--line)\" d=\"${(o.t==='Polygon'?[o.c]:o.c).map(p=>p.map(r=>'M'+r.map(P).join('L')+'Z').join('')).join('')}\"><title>${o.n}: нет данных</title></path>`).join('');\n}"),
    ("на 1000 (2024: ${fmt(o.v24)})", "на 1000"),
    ("document.getElementById('legend').innerHTML=s.cols.map((c,i)=>`<div><i style=\"background:${c}\"></i>${lab(i)}</div>`).join('');",
     "document.getElementById('legend').innerHTML=s.cols.map((c,i)=>`<div><i style=\"background:${c}\"></i>${lab(i)}</div>`).join('')+'<div><i style=\"background:var(--empty)\"></i>нет данных</div>';"),
]
for a, b in JS:
    assert s.count(a) == 1, a
    s = s.replace(a, b)
s = re.sub(r'<div class="tabs".*?</div>\n', "", s, count=1, flags=re.S)
s, k = re.subn(r"for\(const \[id,m\] of \[\['m-rate'.*?render\(\)\}\);\n", "", s, count=1, flags=re.S)
assert k == 1
s = s.replace("'Рейтинг районов, на 1000 жителей'", "'Рейтинг Stadtbezirke, на 1000 жителей'")
(ROOT / "frankfurt_map_stadtbezirke.html").write_text(s, encoding="utf-8")
