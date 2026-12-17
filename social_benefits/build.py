"""Build SGB II (Bürgergeld) recipients per 1,000 residents for the 7 largest German cities.

Reads the source files in sources/ (see SOURCES.md) and writes:
  sgb2_stadtbezirke.csv  - main districts of each city (Frankfurt: Stadtteile)
  sgb2_kleinraeumig.csv  - finer units where available (Berlin PLR, Hamburg Stadtteile, Frankfurt Stadtteile)
Needs openpyxl and poppler's pdftotext.
"""
import csv
import html
import json
import re
import subprocess
import sys
from pathlib import Path

import openpyxl

HERE = Path(__file__).resolve().parent
RAW = HERE / "sources"

FIELDS = ["city", "level", "code", "name", "ref_period", "recipients", "recipients_def",
          "population", "population_date", "per_1000", "note"]


def pdftext(path):
    return subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True,
                          text=True, check=True).stdout


def num(s):
    """'1 234' / '1.234' / '1234' -> int."""
    return int(re.sub(r"[ .\u00a0]", "", s))


def row(city, level, code, name, period, rec, rdef, pop, pdate, note=""):
    return dict(city=city, level=level, code=code, name=name, ref_period=period,
                recipients=round(rec, 1) if isinstance(rec, float) else rec, recipients_def=rdef,
                population=pop, population_date=pdate,
                per_1000=round(1000 * rec / pop, 1) if rec is not None else None, note=note)


def check(label, parts, total, tol):
    s = sum(parts)
    diff = total - s
    ok = abs(diff) <= tol * total
    print(f"  check {label}: sum of parts {s:,.0f} vs total {total:,.0f} (diff {diff:,.0f}) {'OK' if ok else 'MISMATCH'}")
    if not ok:
        sys.exit(f"sum check failed for {label}")


# ---------------------------------------------------------------- Hamburg
def hamburg():
    ws = openpyxl.load_workbook(RAW / "hamburg/Stadtteilprofile2025.xlsx", read_only=True).worksheets[0]
    rows = [r for r in ws.iter_rows(values_only=True)]
    hdr = rows[1]
    c_pop = 1
    c_rec = next(i for i, h in enumerate(hdr) if h and str(h).startswith("Leistungs-empfänger: innen nach SGB II"))
    data = [(r[0], r[c_pop], r[c_rec]) for r in rows[3:] if r[0] and isinstance(r[c_pop], (int, float))]
    bezirke = ["Hamburg-Mitte", "Altona", "Eimsbüttel", "Hamburg-Nord", "Wandsbek", "Bergedorf", "Harburg"]
    # Names "Eimsbüttel", "Wandsbek", "Bergedorf", "Harburg" exist as both Stadtteil and Bezirk: Bezirk rows come last.
    tail = data[-8:]
    assert [t[0] for t in tail] == bezirke + ["Hamburg"], [t[0] for t in tail]
    stadtteile = data[:-8]
    out_b, out_s = [], []
    rdef = "Leistungsempfänger:innen nach SGB II"
    for name, pop, rec in tail[:-1]:
        out_b.append(row("Hamburg", "Bezirk", "", name, "2024-12", rec, rdef, pop, "2024-12-31"))
    for name, pop, rec in stadtteile:
        if pop and isinstance(rec, (int, float)):
            out_s.append(row("Hamburg", "Stadtteil", "", name, "2024-12", rec, rdef, pop, "2024-12-31"))
    total = tail[-1]
    check("Hamburg Bezirke", [t[2] for t in tail[:-1]], total[2], 0.01)
    check("Hamburg Stadtteile", [s[2] for s in stadtteile if isinstance(s[2], (int, float))], total[2], 0.01)
    city = row("Hamburg", "Stadt", "", "Hamburg", "2024-12", total[2], rdef, total[1], "2024-12-31")
    return out_b + [city], out_s


# ---------------------------------------------------------------- München
def muenchen():
    def load(p):
        return list(csv.DictReader(open(p, encoding="utf-8")))
    rec = load(RAW / "muenchen/indikat_regel-leistungsberechtigte.csv")
    bev = load(RAW / "muenchen/indikat_bevoelkerungsdichte.csv")
    y = "2024"
    tot = {r["Raumbezug"]: float(r["Basiswert 2"]) for r in rec if r["Jahr"] == y and r["Ausprägung"] == "erwerbsfähig"}
    pop = {r["Raumbezug"]: r["Basiswert 1"] for r in bev if r["Jahr"] == y}
    city_pop = int(float(pop["Stadt München"]))
    known = {k: int(float(v)) for k, v in pop.items() if v not in ("X", "") and k != "Stadt München"}
    missing = [k for k in tot if k != "Stadt München" and k not in known]
    assert missing == ["08 Schwanthalerhöhe"], missing
    known["08 Schwanthalerhöhe"] = city_pop - sum(known.values())  # suppressed ('X') in source: residual
    rdef = "(Regel-)Leistungsberechtigte SGB II, erwerbsfähig + nicht erwerbsfähig"
    out = []
    for k, v in tot.items():
        if k == "Stadt München":
            continue
        code, name = k.split(" ", 1)
        note = "Bevölkerung im Datensatz unterdrückt ('X'), als Rest Stadt minus übrige Bezirke berechnet" if code == "08" else ""
        out.append(row("München", "Stadtbezirk", code, name, "2024", v, rdef, known[k], "2024-12-31", note))
    check("München Stadtbezirke", [r["recipients"] for r in out], tot["Stadt München"], 0.01)
    out.append(row("München", "Stadt", "", "München", "2024", tot["Stadt München"], rdef, city_pop, "2024-12-31"))
    return out


# ---------------------------------------------------------------- Köln
KOELN_BEZ = ["Innenstadt", "Rodenkirchen", "Lindenthal", "Ehrenfeld", "Nippes", "Chorweiler", "Porz", "Kalk", "Mülheim"]


def koeln():
    txt = (RAW / "koeln/stadtteilinformationen_2025.txt").read_text(encoding="utf-8")
    def body(a, b):
        # first occurrence of each heading is the table of contents; tables span several pages
        starts = [m.start() for m in re.finditer(re.escape(a), txt)]
        ends = [m.start() for m in re.finditer(re.escape(b), txt)]
        return txt[starts[1]:ends[1]]
    t1 = body("Tabelle 1:", "Tabelle 2:")
    t18 = body("Tabelle 18:", "Tabelle 19:")
    pat = r"^ ?{n} +{name} +(.*)$"
    out = []
    rdef = "Leistungsberechtigte SGB II (Regel- + sonstige Leistungsberechtigte)"
    for i, name in enumerate(KOELN_BEZ, 1):
        nm = name if name != "Chorweiler" else r"Chorw ?eiler"
        l1 = re.search(pat.format(n=i, name=nm), t1, re.M).group(1)
        l18 = re.search(pat.format(n=i, name=nm), t18, re.M).group(1)
        # Table 1 columns: area, recreation %, density, total, Hauptwohnsitz, Nebenwohnsitz
        pop_hw = num(l1.split()[-2])
        # Table 18: counts Dez24, Dez25 use space as thousands separator -> parse via regex on the leading part
        m = re.match(r"((?:\d{1,3})(?: \d{3})?) +((?:\d{1,3})(?: \d{3})?) +", l18)
        dez25 = num(m.group(2))
        out.append(row("Köln", "Stadtbezirk", str(i), name, "2025-12", dez25, rdef, pop_hw, "2025-12-31"))
    # cross-check with the city web page (Dez 2025 by Stadtbezirk)
    page = (RAW / "koeln/statistik-soziale-grundsicherung-koeln.html").read_text(encoding="utf-8")
    i0 = page.find("Leistungsberechtigte in den Stadtbezirken im Dezember 2025</h2>")
    seg = page[i0:i0 + 6000]
    web = [num(x) for x in re.findall(r"<td[^>]*>\s*([\d ]+)\s*</td>\s*</tr>", seg)[:9]]
    assert web == [r["recipients"] for r in out], (web, [r["recipients"] for r in out])
    print("  check Köln: PDF table 18 equals web page table for all 9 Stadtbezirke")
    city_rec = 104646  # web page, 'Leistungsberechtigte insgesamt' Dez 2025 (incl. not assignable to a Bezirk)
    city_pop = sum(num(re.search(pat.format(n=i, name=(n if n != "Chorweiler" else r"Chorw ?eiler")), t1, re.M).group(1).split()[-2])
                   for i, n in enumerate(KOELN_BEZ, 1))
    check("Köln Stadtbezirke", [r["recipients"] for r in out], city_rec, 0.01)
    out.append(row("Köln", "Stadt", "", "Köln", "2025-12", city_rec, rdef, city_pop, "2025-12-31",
                   "Stadtsumme enthält ~850 keinem Bezirk zuordenbare Fälle"))
    return out


# ---------------------------------------------------------------- Stuttgart
def stuttgart():
    ws = openpyxl.load_workbook(RAW / "stuttgart/komunis_7.2.2_buergergeld_stadtbezirke.xlsx", read_only=True,
                                data_only=True)["aktuell"]
    rows = [[c for c in r] for r in ws.iter_rows(values_only=True)]
    title = " ".join(str(c) for r in rows[:4] for c in r if c)
    assert "Dezember 2025" in title, title
    rec = {}
    for r in rows:
        vals = [c for c in r if c is not None]
        if len(vals) >= 3 and isinstance(vals[0], str) and isinstance(vals[2], (int, float)):
            rec[vals[0].strip()] = vals[2]  # [name, Bedarfsgemeinschaften, Personen, ...]
    # population: Einwohner 30.11.2026 minus change since 30.11.2025 -> 30.11.2025
    txt = pdftext(RAW / "stuttgart/einwohnerentwicklung_2026-11.pdf")
    pop = {}
    for m in re.finditer(r"^ ([A-ZÄÖÜ][\wäöüß ]+?) {3,}(\d{1,3}(?: \d{3})?) {3,}([+-]) ?(\d{1,3}(?: \d{3})?) ", txt, re.M):
        name, now, sign, ch = m.group(1).strip(), num(m.group(2)), m.group(3), num(m.group(4))
        pop[name] = now - (ch if sign == "+" else -ch)
    skip = {"Inneres Stadtgebiet", "Äußeres Stadtgebiet", "Nicht zuzuordnen", "Stuttgart"}
    rdef = "Bürgergeld-Empfänger SGB II, Personen (erwerbsfähige + nicht erwerbsfähige + sonstige)"
    out = []
    for name, v in rec.items():
        if name in skip:
            continue
        out.append(row("Stuttgart", "Stadtbezirk", "", name, "2025-12", v, rdef, pop[name], "2025-11-30",
                       "Bevölkerung 30.11.2025 = Stand 30.11.2026 minus Veränderung seit 30.11.2025"))
    assert len(out) == 23, len(out)
    check("Stuttgart Stadtbezirke", [r["recipients"] for r in out], rec["Stuttgart"], 0.01)
    check("Stuttgart Bevölkerung", [r["population"] for r in out], pop["Landeshauptstadt Stuttgart"], 0.0001)
    out.append(row("Stuttgart", "Stadt", "", "Stuttgart", "2025-12", rec["Stuttgart"], rdef,
                   pop["Landeshauptstadt Stuttgart"], "2025-11-30"))
    return out


# ---------------------------------------------------------------- Berlin
BERLIN_BEZ = {"01": "Mitte", "02": "Friedrichshain-Kreuzberg", "03": "Pankow", "04": "Charlottenburg-Wilmersdorf",
              "05": "Spandau", "06": "Steglitz-Zehlendorf", "07": "Tempelhof-Schöneberg", "08": "Neukölln",
              "09": "Treptow-Köpenick", "10": "Marzahn-Hellersdorf", "11": "Lichtenberg", "12": "Reinickendorf"}


def berlin():
    txt = pdftext(RAW / "berlin/drucksache_19-25558.pdf")
    lor = {}
    for m in re.finditer(r"^(\d{8}) +202412 +(\d) +(\d) .*? (\d+) +(\d+) +(\d+)\s*$", txt, re.M):
        lor[m.group(1)] = dict(level=int(m.group(2)), zuo=int(m.group(3)), pibg=int(m.group(4)),
                               lb=int(m.group(5)), rlb=int(m.group(6)))
    mss = list(csv.DictReader(open(RAW / "berlin/mss2025_indexind_542_attributes.csv", encoding="utf-8")))
    assert all(r["zeit"] == "202412" for r in mss)
    ew = {r["plr_id"]: int(r["ew"]) for r in mss}
    names = {r["plr_id"]: r["plr_name"] for r in mss}
    rdef = "Leistungsberechtigte SGB II (Regel- + sonstige Leistungsberechtigte)"
    out_b, out_p = [], []
    for b, name in BERLIN_BEZ.items():
        pop = sum(v for k, v in ew.items() if k[:2] == b)
        out_b.append(row("Berlin", "Bezirk", b, name, "2024-12", lor[b + "000000"]["lb"], rdef, pop, "2024-12-31"))
    total = lor["00000000"]
    check("Berlin Bezirke (+ nicht zuordenbar)", [r["recipients"] for r in out_b] + [lor["99999999"]["lb"]], total["lb"], 0.001)
    out_b.append(row("Berlin", "Stadt", "", "Berlin", "2024-12", total["lb"], rdef, sum(ew.values()), "2024-12-31",
                     f"Stadtsumme enthält {lor['99999999']['lb']:,} keinem Bezirk zuordenbare Fälle"))
    plr = {k: v for k, v in lor.items() if v["level"] == 4}
    for k, v in sorted(plr.items()):
        if not ew.get(k):
            continue
        out_p.append(row("Berlin", "Planungsraum", k, names[k], "2024-12", v["lb"], rdef, ew[k], "2024-12-31",
                         "unter 300 Einwohner: Quote unsicher" if ew[k] < 300 else ""))
    check("Berlin PLR (+ nicht zuordenbar)", [r["recipients"] for r in out_p] + [lor["99999999"]["lb"]], total["lb"], 0.001)
    print(f"  Berlin PLR: {len(plr)} in Anlage 2, {len(out_p)} with residents")
    return out_b, out_p + [out_b[-1]]


# ---------------------------------------------------------------- Düsseldorf
def duesseldorf():
    out = []
    rdef = "Personen in Bedarfsgemeinschaften nach SGB II"
    city = None
    for i in range(1, 11):
        txt = pdftext(RAW / f"duesseldorf/Stadtbezirk{i:02d}.pdf")
        assert "Stand: 31. Dezember 2025" in txt
        pop = re.search(r"^Bevölkerung +(\d{1,3}(?: \d{3})?) +(\d{1,3}(?: \d{3})?)\s*$", txt, re.M)
        rec = re.search(r"^Personen in Bedarfsgemeinschaften nach SGB II +(\d{1,3}(?: \d{3})?) +(\d{1,3}(?: \d{3})?)\s*$", txt, re.M)
        out.append(row("Düsseldorf", "Stadtbezirk", str(i), f"Stadtbezirk {i}", "2025-12", num(rec.group(1)), rdef,
                       num(pop.group(1)), "2025-12-31"))
        c = (num(rec.group(2)), num(pop.group(2)))
        assert city in (None, c)
        city = c
    check("Düsseldorf Stadtbezirke", [r["recipients"] for r in out], city[0], 0.015)
    check("Düsseldorf Bevölkerung", [r["population"] for r in out], city[1], 0.0001)
    out.append(row("Düsseldorf", "Stadt", "", "Düsseldorf", "2025-12", city[0], rdef, city[1], "2025-12-31",
                   "Stadtsumme enthält keinem Bezirk zuordenbare Fälle"))
    return out


# ---------------------------------------------------------------- Frankfurt
def frankfurt():
    keys = json.load(open(RAW / "frankfurt/stadtteile_keys.json", encoding="utf-8"))
    rdef = "Regelleistungsberechtigte SGB II inkl. sonstige Leistungsberechtigte"
    out = []
    for year in ("2025",):
        rec = {r["STADTTEILE"]: r["INSGESAMT_1"] for r in json.load(open(RAW / f"frankfurt/rlb_stadtteile_{year}.json"))}
        pop = {}
        for r in json.load(open(RAW / f"frankfurt/bevoelkerung_altersgruppen_stadtteile_{year}.json")):
            s = sum(v for k, v in r.items() if k not in ("STADTTEIL", "GESCHLECHT"))
            pop[r["STADTTEIL"]] = pop.get(r["STADTTEIL"], 0) + s
        assert "15" not in pop and "15" not in rec  # Flughafen counted within 14 in both tables
        for k, v in rec.items():
            if k in ("98", "99"):
                continue
            name = re.sub(r" \(.*\)$", "", keys[k])
            out.append(row("Frankfurt am Main", "Stadtteil", k, name, f"{year}-12", v, rdef, pop[k], f"{year}-12-31",
                           "inkl. Flughafen" if k == "14" else ""))
        check("Frankfurt Stadtteile", [r["recipients"] for r in out], rec["99"], 0.01)
        out.append(row("Frankfurt am Main", "Stadt", "", "Frankfurt am Main", f"{year}-12", rec["99"], rdef,
                       sum(pop.values()), f"{year}-12-31", "Stadtsumme enthält nicht zuordenbare Fälle"))
    return out


# ---------------------------------------------------------------- finest levels
def koeln_stadtteile():
    txt = (RAW / "koeln/stadtteilinformationen_2025.txt").read_text(encoding="utf-8")
    def body(a, b):
        s = [m.start() for m in re.finditer(re.escape(a), txt)]
        e = [m.start() for m in re.finditer(re.escape(b), txt)]
        return txt[s[1]:e[1]]
    t1, t18 = body("Tabelle 1:", "Tabelle 2:"), body("Tabelle 18:", "Tabelle 19:")
    pop, rec = {}, {}
    for m in re.finditer(r"^(\d{3}) +(.+?) {2,}[\d,]+ +[\d,]+ +[\d.]+ +([\d.]+) +([\d.]+) +([\d.]+)\s*$", t1, re.M):
        pop[m.group(1)] = (m.group(2).strip(), num(m.group(4)))
    for line in t18.splitlines():
        m = re.match(r"^(\d{3}) +(.+?) {2,}(.*)$", line)
        if m:
            rec[m.group(1)] = num(re.split(r" {2,}", m.group(3).strip())[1])  # Dez 2025
    assert set(pop) == set(rec) and len(rec) == 86, (len(pop), len(rec))
    rdef = "Leistungsberechtigte SGB II (Regel- + sonstige Leistungsberechtigte)"
    out = [row("Köln", "Stadtteil", k, pop[k][0].replace("Chorw eiler", "Chorweiler"), "2025-12", rec[k], rdef,
               pop[k][1], "2025-12-31") for k in sorted(rec)]
    check("Köln Stadtteile", [r["recipients"] for r in out], 104646, 0.01)
    return out


FFM_MERGE = {"050": "040", "060": "040", "326": "325", "328": "325", "329": "325", "484": "483", "533": "532", "592": "591"}


def frankfurt_stadtbezirke():
    def tables(path):
        t = path.read_text(encoding="utf-8")
        return [[[html.unescape(re.sub("<[^>]+>", "", c)).strip() for c in re.findall(r"<t[hd].*?</t[hd]>", tr, re.S)]
                 for tr in re.findall(r"<tr.*?</tr>", tb, re.S)] for tb in re.findall(r"<table.*?</table>", t, re.S)]
    n = lambda s: int(s.replace(".", ""))
    big = [t for t in tables(RAW / "frankfurt/rlb_stadtbezirke_2024_2025.html") if len(t) > 50]
    assert len(big) == 2  # tabs 2024, 2025
    rec, st_of, total, st = {}, {}, None, None
    for r in big[1][1:]:
        if re.match(r"^\d\d - ", r[0]):
            st, r = r[0], r[1:]
        if "insgesamt" in r[0]:
            total = n(r[1]); continue
        code = r[0].split()[0]
        rec[code], st_of[code] = n(r[1]), st
    e = [t for t in tables(RAW / "frankfurt/einwohner_stadtbezirke_2000_2025.html") if len(t) > 50][0]
    assert e[0][-1] == "2025"
    pop, ptotal = {}, None
    for r in e[2:]:
        if r[0] == "Gesamt":
            ptotal = n(r[-1]); continue
        if re.match(r"^\d\d - ", r[0]):
            r = r[1:]
        code = FFM_MERGE.get(r[0], r[0])
        pop[code] = pop.get(code, 0) + n(r[-1])
    assert set(pop) == set(rec), set(pop) ^ set(rec)
    rdef = "Regelleistungsberechtigte SGB II inkl. sonstige Leistungsberechtigte"
    merged = {}
    for a, b in FFM_MERGE.items():
        merged.setdefault(b, []).append(a)
    out = [row("Frankfurt am Main", "Stadtbezirk", k, f"{st_of[k][5:]} {k}", "2025-12", rec[k], rdef, pop[k], "2025-12-31",
               ("inkl. Stadtbezirke " + ", ".join(merged[k])) if k in merged else "") for k in sorted(rec)]
    check("Frankfurt Stadtbezirke", [r["recipients"] for r in out], total, 0.01)
    check("Frankfurt Stadtbezirke Bevölkerung", [r["population"] for r in out], ptotal, 0.0001)
    out.append(row("Frankfurt am Main", "Stadt", "", "Frankfurt am Main", "2025-12", total, rdef, ptotal, "2025-12-31",
                   "Stadtsumme enthält nicht zuordenbare Fälle"))
    return out


def duesseldorf_stadtteile():
    rdef = "Personen in Bedarfsgemeinschaften nach SGB II"
    out, city = [], None
    for f in sorted((RAW / "duesseldorf/stadtteilprofile_txt").glob("*.txt")):
        txt = f.read_text(encoding="utf-8")
        assert "Stand: 31. Dezember 2025" in txt, f
        def cols(label):
            line = re.search(rf"^{label}  .*$", txt, re.M).group(0)
            return [num(v) for v in re.split(r" {2,}", line.strip())[1:]]
        pop, rec = cols("Bevölkerung"), cols("Personen in Bedarfsgemeinschaften nach SGB II")
        assert len(pop) == 3 and len(rec) in (2, 3), (f, pop, rec)
        m = re.match(r"(.+?)(\d{3})$", f.stem)
        name = re.sub(r"(?<=[a-zäöü])(?=[A-ZÄÖÜ])", "-", m.group(1)).replace("Sued", "Süd")
        r_st = rec[0] if len(rec) == 3 else None
        out.append(row("Düsseldorf", "Stadtteil", m.group(2), name, "2025-12", r_st, rdef,
                       pop[0], "2025-12-31", "" if r_st is not None else "Wert im Profil nicht ausgewiesen"))
        c = (rec[-1], pop[-1])
        assert city in (None, c), (f, c)
        city = c
    assert len(out) == 50
    check("Düsseldorf Stadtteile", [r["recipients"] or 0 for r in out], city[0], 0.015)
    check("Düsseldorf Stadtteile Bevölkerung", [r["population"] for r in out], city[1], 0.0001)
    return out


def write(path, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {path.name}: {len(rows)} rows")


def main():
    print("Hamburg");    hh_b, hh_s = hamburg()
    print("München");    muc = muenchen()
    print("Köln");       koe = koeln()
    print("Stuttgart");  stg = stuttgart()
    print("Berlin");     ber_b, ber_p = berlin()
    print("Düsseldorf"); dus = duesseldorf()
    print("Frankfurt");  ffm = frankfurt()
    write(HERE / "sgb2_stadtbezirke.csv", ber_b + hh_b + muc + koe + ffm + stg + dus)
    print("Feinste Ebenen")
    koe_s, ffm_s, dus_s = koeln_stadtteile(), frankfurt_stadtbezirke(), duesseldorf_stadtteile()
    city = lambda rows: [r for r in rows if r["level"] == "Stadt"]
    write(HERE / "sgb2_kleinraeumig.csv",
          ber_p + hh_s + city(hh_b) + muc + koe_s + city(koe) + ffm_s + stg + dus_s + city(dus))


if __name__ == "__main__":
    main()
