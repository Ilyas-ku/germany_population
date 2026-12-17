"""Build index.html: map of planned urban and transport projects in Frankfurt am Main.

Layers
- Städtebauliche Entwicklungsmaßnahmen (planAS WFS entwicklungsmasznahmen: sem-rv, sem-iv)
- Bebauungspläne im Verfahren with Aufstellungsbeschluss since 2015 (planAS WFS bebauungsplaene_geltungsbereiche: bplan_iv)
- Rail projects: drawn schematically between geocoded reference points (Nominatim/OSM), see TRANSPORT.
Base: Stadtteile (WFS_Stadtgebietsgliederung) and the Main (SGK_Gewaesser, Gewaesserflaeche, LAGE = Main (Fluss)).
"""
import json
from pathlib import Path
from shapely.geometry import shape, mapping
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "sources"
SINCE = "2015"


def load(name):
    return json.load(open(SRC / name, encoding="utf-8"))["features"]


def rnd(geom, tol):
    g = mapping(geom.simplify(tol, preserve_topology=True))
    def r(x):
        return [r(i) for i in x] if isinstance(x[0], (list, tuple)) else [round(x[0], 5), round(x[1], 5)]
    polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    return r(polys)


P = {k: v[:2] for k, v in json.load(open(SRC / "nominatim_points.json", encoding="utf-8")).items() if v}
P["Gateway Gardens"] = [8.59383, 50.05572]  # centroid of Stadtbezirk 327 (city WFS)
mid = lambda a, b: [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2]

HS = "https://www.hessenschau.de/wirtschaft/neue-bruecke-und-groesseres-schienennetz-frankfurt-baut-s--und-u-bahnen-aus-v2,frankfurt-gesamtplan-schiene-2035-100.html"
GVP = "Gesamtverkehrsplan Schiene 2035: рекомендация (Magistrat, дек 2025), решение StVV не проверено"
TRANSPORT = [
    # status: build = в строительстве, db = планирование DB, gvp = предложение GVP Schiene 2035
    dict(n="Regionaltangente West (RTW)", s="build", via=["Eschborn Süd", "Frankfurt-Sossenheim", "Frankfurt Höchst Bahnhof",
         "Frankfurt Flughafen Regionalbahnhof", "Gateway Gardens", "Bahnhof Frankfurt Stadion", "NeuIsenburg"],
         d="Кольцевая S-Bahn-линия на западе. Строится; ввод по плану конец 2030 (ранее 2028, 2029). Ветка на Bad Homburg и северный участок через Praunheim не нанесены.",
         src="https://www.hessenschau.de/wirtschaft/neue-bahnlinie-zuege-auf-regionaltangente-west-erst-ende-2030--wenn-es-gut-laeuft-v2,rtw-verspaetung100.html"),
    dict(n="U5 Europaviertel", s="build", via=["Platz der Republik", "Güterplatz", "Emser Brücke"],
         d="Продление U5 от Platz der Republik в Europaviertel. Строится; ввод 2029 (SBEV, сен 2025), стоимость 587 млн €. Западная конечная (Europaviertel West) не нанесена.",
         src="https://www.sbev-frankfurt.de/fileadmin/SBEV/Presse/Documents/250902__SBEV__Presseinformation_-_Sachstand_Stadtbahn_Europaviertel.pdf"),
    dict(n="Nordmainische S-Bahn", s="build", via=["Ostendstraße", "Danziger Platz", "Bahnhof Mainkur"],
         d="Новая S-Bahn Frankfurt – Maintal – Hanau, с подземной станцией у Danziger Platz. Строится с 2025; срок ввода в источниках расходится (2030 / 2032).",
         src="https://www.deutschebahn.com/de/presse/presse-regional/pr-frankfurt-de/presseinformationen-regional/Es-geht-los-Bau-der-Nordmainischen-S-Bahn-startet-13429106"),
    dict(n="Fernbahntunnel + Tiefbahnhof", s="db", pt="Frankfurt Hauptbahnhof",
         d="Тоннель дальнего следования с подземным вокзалом под Hauptbahnhof. Стадия Genehmigungsplanung; ввод ожидается в 2040-е. Трасса не нанесена (варианты «West A» и восток через Mainwasen).",
         src="https://www.deutschebahn.com/de/presse/presse-regional/pr-frankfurt-de/presseinformationen-regional/Fernbahntunnel-Frankfurt-DB-InfraGO-stellt-Vorzugsvariante-fuer-oestliche-Anbindung-vor-14094250"),
    dict(n="Трамвай 12 до Sportzentrum Bornheim", s="gvp", via=["Seckbacher Landstraße", "Sportzentrum Bornheim"],
         d="Продление линии 12 («малый проект»). " + GVP, src=HS),
    dict(n="Трамвай 12/20: новый мост через Майн", s="gvp", via=["Baseler Platz", "Westhafen Frankfurt", "Theodor-Stern-Kai"],
         d="От Baseler Platz к Westhafen, новый мост, далее по Theodor-Stern-Kai. ~89 млн €. " + GVP, src=HS),
    dict(n="Трамвай 18/19: Börneplatz – Alte Brücke – Lokalbahnhof", s="gvp", via=["Börneplatz", "Alte Brücke", "Lokalbahnhof"],
         d="Новый участок через Alte Brücke. ~55 млн €. " + GVP, src=HS),
    dict(n="Трамвай 12 в Goldstein на Straßburger Straße", s="gvp", pt="Strassburger",
         d="Перенос участка линии 12 из городского леса на Straßburger Straße. Точка условная. " + GVP, src=HS),
    dict(n="Трамвай Höchst – Zeilsheim", s="gvp", via=["Frankfurt Höchst Bahnhof", "Zeilsheim"],
         d="Новая трасса на западе; рекомендована доработка и новая оценка. " + GVP, src=HS),
    dict(n="Трамвай Höchst – Main-Taunus-Zentrum", s="gvp", via=["Frankfurt Höchst Bahnhof", "Main-Taunus-Zentrum"],
         d="Новая трасса на западе; рекомендована доработка и новая оценка. " + GVP, src=HS),
    dict(n="U8 до Sachsenhäuser Warte", s="gvp", via=["Südbahnhof Frankfurt", "Sachsenhäuser Warte"],
         d="Продление A-линии ~1,6 км по Darmstädter Landstraße; вариант частично наземный ~126 млн €. " + GVP, src=HS),
    dict(n="U7 до Riedschule (Enkheim)", s="gvp", via=["Enkheim", "Riedschule Enkheim"],
         d="Наземное продление 1,4 км, к новому району «Leuchte» и Riedbad. ~36 млн €. Начальная точка условная (Hessen-Center). " + GVP, src=HS),
    dict(n="U4 в Bergen", s="gvp", via=["Seckbacher Landstraße", "Atzelberg", "Seckbach", "BergerMarkt"],
         d="3,3 км, в основном в тоннеле, через Atzelberg и центр Seckbach к Berger Marktstraße. ~348 млн €. " + GVP, src=HS),
    dict(n="U5 ответвление на Eckenheim", s="gvp", pt="Marbachweg/Sozialzentrum",
         d="Ответвление ~1,8 км от Marbachweg/Sozialzentrum в сторону Eckenheim/Eschersheim. ~54,5 млн €. Трасса не нанесена. " + GVP, src=HS),
    dict(n="S-Bahn-остановка Ludwig-Landmann-Straße", s="gvp", xy=mid("Frankfurt West Bahnhof", "Frankfurt-Rödelheim Bahnhof"),
         d="Новая остановка между Frankfurt-West и Rödelheim для Schönhofviertel; только углублённое изучение. ~4,2 млн €. Точка условная. " + GVP, src=HS),
]
for t in TRANSPORT:
    if "via" in t:
        t["line"] = [[round(P[k][0], 5), round(P[k][1], 5)] for k in t.pop("via")]
    else:
        xy = t.pop("xy", None) or P[t.pop("pt")]
        t["pt"] = [round(xy[0], 5), round(xy[1], 5)]

AREAS = []
for f in load("sem-rv.geojson") + load("sem-iv.geojson"):
    p = f["properties"]
    AREAS.append(dict(k="sem", id=p["projekt_nr"], n=p["titel"].strip(" -"), st=p["status"], ha=p["area_ha"],
                      dt=p.get("inkrafttreten") or p.get("untersuchungsbeschluss"), url=p.get("link_planas"),
                      c=rnd(shape(f["geometry"]), 0.00005)))
for f in load("bplan_iv.geojson"):
    p = f["properties"]
    if (p.get("aufstellungsbeschluss") or "0") < SINCE:
        continue
    AREAS.append(dict(k="bp", id=p["projekt_nr"], n=p["titel"].strip(), st=p["status"], ha=p["area_ha"],
                      dt=p["aufstellungsbeschluss"], url=p.get("link_planas"), c=rnd(shape(f["geometry"]), 0.00003)))

stt = load("stadtteile_wfs.geojson")
BASE = [rnd(shape(f["geometry"]), 0.0001) for f in stt]
OUTLINE = rnd(unary_union([shape(f["geometry"]) for f in stt]).buffer(0), 0.0001)
city = unary_union([shape(f["geometry"]) for f in stt]).buffer(0.002)
MAIN = rnd(unary_union([shape(f["geometry"]) for f in load("main_fluss_wfs.geojson")]).intersection(city), 0.00008)

n_bp = sum(a["k"] == "bp" for a in AREAS)
print(f"areas: {len(AREAS)} ({n_bp} B-Pläne since {SINCE}), transport: {len(TRANSPORT)}")

data = dict(areas=AREAS, tr=TRANSPORT, base=BASE, outline=OUTLINE, main=MAIN)
html = (ROOT / "template.html").read_text(encoding="utf-8")
html = html.replace("/*DATA*/", "const DATA=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";")
html = html.replace("{N_BP}", str(n_bp)).replace("{SINCE}", SINCE)
(ROOT / "index.html").write_text(html, encoding="utf-8")
