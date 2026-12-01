"""Build the map data for the Zensus 2022 hexagon map.

Inputs (see README):
  RAW/km1/   1 km grid CSVs extracted from the destatis Zensus 2022 grid ZIPs
             (+ Zensus 2011 "spitze Werte" 1 km grid for population change)
  RAW/m100/  Zensus2022_Bevoelkerungszahl_100m-Gitter.csv (used only as weights)
  RAW/vg/    BKG VG250-EW GeoPackage (municipality boundaries)

Every unit (hexagon, municipality, district, state, Germany) is built from the
same additive base sums of 1 km cells, so all levels are consistent.
1 km cells are split between municipalities in proportion to their 100 m
population; hexagons take whole 1 km cells by cell centre.
"""
import json
import math
import os
import sys

import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
from shapely.geometry import Polygon

RAW = sys.argv[1] if len(sys.argv) > 1 else "/tmp/claude-0"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "docs", "data")
KM1 = os.path.join(RAW, "km1")
GPKG = os.path.join(RAW, "vg", "vg250-ew_ebenen_1231", "DE_VG250.gpkg")
HEX_AREA_KM2 = 50.0

# ---------------------------------------------------------------- base sums
# file -> {column: base variable}. Count columns are summed directly.
COUNT_FILES = {
    "Zensus2022_Bevoelkerungszahl_1km-Gitter.csv": {"Einwohner": "pop"},
    "Zensus2022_Alter_in_10er-Jahresgruppen_1km-Gitter.csv": {
        c: f"a10_{i}" for i, c in enumerate(
            ["Unter10", "a10bis19", "a20bis29", "a30bis39", "a40bis49", "a50bis59", "a60bis69", "a70bis79", "a80undaelter"])},
    "Zensus2022_Alter_in_5_Altersklassen_1km-Gitter.csv": {
        "Unter18": "a5_u18", "a18bis29": "a5_18", "a30bis49": "a5_30", "a50bis64": "a5_50", "a65undaelter": "a5_65"},
    "Zensus2022_Staatsangehoerigkeit_Gruppen_1km-Gitter.csv": {
        "Deutschland": "nat_de", "Ausland_Sonstige": "nat_for", "EU27_Land": "nat_eu",
        "Sonstiges_Europa": "nat_eur", "Sonstige_Welt": "nat_world", "Sonstige": "nat_oth"},
    "Zensus2022_Geburtsland_Gruppen_1km-Gitter.csv": {
        "Deutschland": "bir_de", "Ausland_Sonstige": "bir_for", "EU27_Land": "bir_eu",
        "Sonstiges_Europa": "bir_eur", "Sonstige_Welt": "bir_world", "Sonstige": "bir_oth"},
    "Zensus2022_Staatsangehoerigkeit_nach_Laendern_1km-Gitter.csv": {
        "Insgesamt_Bevoelkerung": "c_tot", "Tuerkei": "c_tr", "Polen": "c_pl", "Ukraine": "c_ua",
        "Rumaenien": "c_ro", "Italien": "c_it", "Kroatien": "c_hr", "Griechenland": "c_gr",
        "Russ_Foederation": "c_ru", "Bosn_u_Herzegowina": "c_ba", "Kasachstan": "c_kz",
        "Niederlande": "c_nl", "Oesterreich": "c_at"},
    "Zensus2022_Zahl_der_Staatsangehoerigkeiten_1km-Gitter.csv": {
        "EineStaatsang": "cit_one", "Mehrere_deutsch_und_auslaendisch": "cit_dual",
        "Mehrere_nur_auslaendisch": "cit_multfor", "Nicht_bekannt": "cit_unk"},
    "Zensus2022_Religion_1km-Gitter.csv": {
        "Roemisch_katholisch": "rel_cat", "Evangelisch": "rel_ev", "Sonstige_keine_ohneAngabe": "rel_oth"},
    "Zensus2022_Familienstand_1km-Gitter.csv": {
        "Ledig": "ms_single", "Verheiratet": "ms_married", "Verwitwet": "ms_widowed", "Geschieden": "ms_divorced",
        "EingetrLebenspartnerschaft": "ms_lp", "EingetrLebenspartVerstorben": "ms_lpdead",
        "EingetrLebenspartAufgehoben": "ms_lpend", "OhneAngabe": "ms_na"},
    "Zensus2022_Groesse_des_privaten_Haushalts_1km-Gitter.csv": {
        "1_Person": "hh_1", "2_Personen": "hh_2", "3_Personen": "hh_3", "4_Personen": "hh_4",
        "5_Personen": "hh_5", "6_Personen_und_mehr": "hh_6"},
    "Zensus2022_Typ_priv_HH_Familie_1km-Gitter.csv": {
        "EinpersHH_SingleHH": "ht_single", "Paare_ohneKind": "ht_couple", "Paare_mitKind": "ht_couplekids",
        "Alleinerziehende": "ht_singlepar", "MehrpersHHohneKernfam": "ht_other"},
    "Zensus2022_Seniorenstatus_eines_privaten_Haushalts_1km-Gitter.csv": {
        "HH_nurSenioren": "hs_only", "HH_mitSenioren": "hs_with", "HH_ohneSenioren": "hs_none"},
    "Zensus2022_Typ_der_Kernfamilie_nach_Kindern_1km-Gitter.csv": {
        "Insgesamt_Familie": "fam_tot", "Ehep_mind_1Kind_unter18": "fam_k1", "EingetrLP_mind_1Kind_unter18": "fam_k2",
        "NichtehelLG_mind_1Kind_unter18": "fam_k3", "Vater_mind_1Kind_unter18": "fam_k4",
        "Mutter_mind_1Kind_unter18": "fam_k5"},
    "Zensus2022_Wohnungen_nach_Zahl_der_Raeume_1km-Gitter.csv": {
        "Insgesamt_Wohnungen": "dw", "1Raum": "rm_1", "2Raeume": "rm_2", "3Raeume": "rm_3", "4Raeume": "rm_4",
        "5Raeume": "rm_5", "6Raeume": "rm_6", "7undmehrRaeume": "rm_7"},
    "Zensus2022_Flaeche_der_Wohnung_10m2_Intervalle_1km-Gitter.csv": {
        c: "fs_" + c for c in ["unter30", "30bis39", "40bis49", "50bis59", "60bis69", "70bis79", "80bis89", "90bis99",
                               "100bis109", "110bis119", "120bis129", "130bis139", "140bis149", "150bis159",
                               "160bis169", "170bis179", "180undmehr"]},
    "Zensus2022_Geb_Gebaeudetyp_Groesse_1km-Gitter.csv": {
        "Insgesamt_Gebaeude": "bld", "FreiEFH": "bt_efh1", "EFH_DHH": "bt_efh2", "EFH_Reihenhaus": "bt_efh3",
        "Freist_ZFH": "bt_zfh1", "ZFH_DHH": "bt_zfh2", "ZFH_Reihenhaus": "bt_zfh3", "MFH_3bis6Wohnungen": "bt_mfh3",
        "MFH_7bis12Wohnungen": "bt_mfh7", "MFH_13undmehrWohnungen": "bt_mfh13", "AndererGebaeudetyp": "bt_other"},
    "Zensus2022_Wohnung_Gebaeudetyp_Groesse_1km-Gitter.csv": {
        "Insgesamt_Wohnungen": "dt_tot", "MFH_13undmehrWohnungen": "dt_mfh13",
        "FreiEFH": "dt_efh1", "EFH_DHH": "dt_efh2", "EFH_Reihenhaus": "dt_efh3"},
    "Zensus2022_Baujahr_JZ_1km-Gitter.csv": {
        "Insgesamt_Gebaeude": "by_tot", "Vor1919": "by_1900", "a1919bis1949": "by_1919", "a1950bis1959": "by_1950",
        "a1960bis1969": "by_1960", "a1970bis1979": "by_1970", "a1980bis1989": "by_1980", "a1990bis1999": "by_1990",
        "a2000bis2009": "by_2000", "a2010bis2015": "by_2010", "a2016undspaeter": "by_2016"},
    "Zensus2022_Heizungsart_1km-Gitter.csv": {
        "Insgesamt_Heizungsart": "he_tot", "Fernheizung": "he_district", "Etagenheizung": "he_floor",
        "Blockheizung": "he_block", "Zentralheizung": "he_central", "Einzel_Mehrraumoefen": "he_stove",
        "keine_Heizung": "he_none"},
    "Zensus2022_Energietraeger_1km-Gitter.csv": {
        "Insgesamt_Energietraeger": "en_tot", "Gas": "en_gas", "Heizoel": "en_oil", "Holz_Holzpellets": "en_wood",
        "Biomasse_Biogas": "en_bio", "Solar_Geothermie_Waermepumpen": "en_hp", "Strom": "en_elec",
        "Kohle": "en_coal", "Fernwaerme": "en_district", "kein_Energietraeger": "en_none"},
}
# Mean-value files: (file, column, weight base variable, base name). Gives <name>_s (mean*weight) and <name>_w.
MEAN_FILES = [
    ("Zensus2022_Durchschnittsalter_1km-Gitter.csv", "Durchschnittsalter", "pop", "age"),
    ("Zensus2022_Durchschn_Haushaltsgroesse_1km-Gitter.csv", "DurchschnHHGroesse", "hh", "hhs"),
    ("Zensus2022_Durchschn_Flaeche_je_Wohnung_1km-Gitter.csv", "durchschnFlaechejeWohn", "dw", "fla"),
    ("Zensus2022_Durchschn_Flaeche_je_Bewohner_1km-Gitter.csv", "durchschnFlaechejeBew", "pop", "spp"),
    ("Zensus2022_Leerstandsquote_1km-Gitter.csv", "Leerstandsquote", "dw", "vac"),
    ("Zensus2022_Marktaktive_Leerstandsquote_1km-Gitter.csv", "marktaktive_Leerstandsquote", "dw", "mvac"),
    ("Zensus2022_Eigentuemerquote_1km-Gitter.csv", "Eigentuemerquote", "occ", "own"),
]


def cell_key(x, y):
    """1 km cell key from LAEA centre coordinates (metres)."""
    return (np.floor(np.asarray(x) / 1000).astype(np.int64) * 10000
            + np.floor(np.asarray(y) / 1000).astype(np.int64))


def read_grid(fn, means=()):
    """Read a 1 km grid CSV. Count columns use ',' as thousands separator ("1,004" = 1004);
    mean columns (listed in `means`) use ',' as decimal separator. '–' = zero / set to zero."""
    df = pd.read_csv(os.path.join(KM1, fn), sep=";", dtype=str, low_memory=False)
    xcol = [c for c in df.columns if c.lower().startswith("x_mp")][0]
    ycol = [c for c in df.columns if c.lower().startswith("y_mp")][0]
    df["key"] = cell_key(df[xcol].astype(float), df[ycol].astype(float))
    for c in df.columns:
        if c in (xcol, ycol, "key") or c.upper().startswith("GITTER") or c.lower().startswith("werterl"):
            continue
        v = df[c].str.strip().replace({"–": np.nan, "-": np.nan, "": np.nan})
        if c in means:
            df[c] = pd.to_numeric(v.str.replace(",", ".", regex=False), errors="coerce")
        else:
            df[c] = pd.to_numeric(v.str.replace(",", "", regex=False).str.replace(".", "", regex=False),
                                  errors="coerce")
    return df.set_index("key")


def load_cells():
    frames = {}
    for fn, cols in COUNT_FILES.items():
        df = read_grid(fn)
        frames[fn] = df[list(cols)].rename(columns=cols)
        print("read", fn, len(df), file=sys.stderr)
    base = pd.concat(frames.values(), axis=1).fillna(0.0)
    for k, v in base.sum().items():
        print(f"  sum {k} = {v:,.0f}", file=sys.stderr)
    base["hh"] = base[[f"hh_{i}" for i in range(1, 7)]].sum(axis=1)
    for fn, col, wvar, name in MEAN_FILES:
        m = read_grid(fn, means=(col,))[col]
        base = base.join(m.rename("_m"), how="outer")
        base = base.fillna({c: 0.0 for c in base.columns if c != "_m"})
        if wvar == "occ":
            vac = (base["vac_s"] / base["dw"].where(base["dw"] > 0)).fillna(0)
            w = base["dw"] * (1 - vac / 100)
        else:
            w = base[wvar]
        has = base["_m"].notna()
        base[f"{name}_s"] = np.where(has, base["_m"].fillna(0) * w, 0.0)
        base[f"{name}_w"] = np.where(has, w, 0.0)
        base = base.drop(columns="_m")
        print("mean", fn, file=sys.stderr)
    # rent: mean + its own dwelling count
    r = read_grid("Zensus2022_Durchschn_Nettokaltmiete_Anzahl_der_Wohnungen_1km-Gitter.csv",
                  means=("durchschnMieteQM",))
    r = r[["durchschnMieteQM", "AnzahlWohnungen"]].dropna()
    base = base.join(pd.DataFrame({"rent_s": r.durchschnMieteQM * r.AnzahlWohnungen, "rent_w": r.AnzahlWohnungen}),
                     how="outer").fillna(0.0)
    # Zensus 2011 population (1 km "spitze Werte"; -1 = no data)
    z = pd.read_csv(os.path.join(KM1, "Zensus_spitze_Werte_1km-Gitter.csv"), sep=";")
    z = z[z.Einwohner > 0]
    z11 = pd.Series(z.Einwohner.values.astype(float), index=cell_key(z.x_mp_1km, z.y_mp_1km), name="pop11")
    base = base.join(z11, how="outer").fillna(0.0)
    base = base[(base.drop(columns=[]).abs().sum(axis=1) > 0)]
    return base


# ---------------------------------------------------------------- hex grid (pointy-top, EPSG:3035)
HEX_S = math.sqrt(2 * HEX_AREA_KM2 * 1e6 / (3 * math.sqrt(3)))  # side length in metres
HEX_X0, HEX_Y0 = 4000000.0, 2600000.0


def hex_round(q, r):
    x, z = q, r
    y = -x - z
    rx, ry, rz = np.round(x), np.round(y), np.round(z)
    dx, dy, dz = np.abs(rx - x), np.abs(ry - y), np.abs(rz - z)
    m1 = (dx > dy) & (dx > dz)
    m2 = ~m1 & (dy > dz)
    rx = np.where(m1, -ry - rz, rx)
    ry = np.where(m2, -rx - rz, ry)
    rz = np.where(~m1 & ~m2, -rx - ry, rz)
    return rx.astype(np.int64), rz.astype(np.int64)


def xy_to_hex(x, y):
    px, py = (np.asarray(x) - HEX_X0) / HEX_S, (np.asarray(y) - HEX_Y0) / HEX_S
    q = math.sqrt(3) / 3 * px - 1 / 3 * py
    r = 2 / 3 * py
    return hex_round(q, r)


def hex_polygon(q, r):
    cx = HEX_X0 + HEX_S * math.sqrt(3) * (q + r / 2)
    cy = HEX_Y0 + HEX_S * 1.5 * r
    return Polygon([(cx + HEX_S * math.cos(math.radians(60 * i - 30)),
                     cy + HEX_S * math.sin(math.radians(60 * i - 30))) for i in range(6)])


# ---------------------------------------------------------------- indicators
def S(b, *names):
    return sum(b[n] for n in names)


def ratio(num, den, f=100.0, mind=0.0):
    den = np.asarray(den, dtype=float)
    out = np.where(den > mind, f * np.asarray(num, dtype=float) / np.where(den > 0, den, 1), np.nan)
    return out


def indicators(b, area):
    """b: DataFrame of base sums (one row per unit). area: land area km²."""
    pop = b["pop"]
    a5 = S(b, "a5_u18", "a5_18", "a5_30", "a5_50", "a5_65")
    a10 = S(b, *[f"a10_{i}" for i in range(9)])
    nat = S(b, "nat_de", "nat_for")
    bir = S(b, "bir_de", "bir_for")
    cit = S(b, "cit_one", "cit_dual", "cit_multfor")
    rel = S(b, "rel_cat", "rel_ev", "rel_oth")
    ms = S(b, "ms_single", "ms_married", "ms_widowed", "ms_divorced", "ms_lp", "ms_lpdead", "ms_lpend")
    hh = b["hh"]
    ht = S(b, "ht_single", "ht_couple", "ht_couplekids", "ht_singlepar", "ht_other")
    hs = S(b, "hs_only", "hs_with", "hs_none")
    rm = S(b, *[f"rm_{i}" for i in range(1, 8)])
    fs = S(b, *[c for c in b.columns if c.startswith("fs_")])
    bt = S(b, *[c for c in b.columns if c.startswith("bt_")])
    by = S(b, *[c for c in b.columns if c.startswith("by_") and c != "by_tot"])
    he = S(b, "he_district", "he_floor", "he_block", "he_central", "he_stove", "he_none")
    en = S(b, "en_gas", "en_oil", "en_wood", "en_bio", "en_hp", "en_elec", "en_coal", "en_district", "en_none")
    M = 5  # minimum denominator for shares
    v = {
        "pop": pop.values,
        "density": ratio(pop, area, 1.0, 0.05),
        "chg": ratio(pop - b["pop11"], b["pop11"], 100, 20),
        "age": ratio(b["age_s"], b["age_w"], 1, M),
        "u18": ratio(b["a5_u18"], a5, 100, M),
        "a18_29": ratio(b["a5_18"], a5, 100, M),
        "a65": ratio(b["a5_65"], a5, 100, M),
        "a80": ratio(b["a10_8"], a10, 100, M),
        "oadr": ratio(b["a5_65"], S(b, "a5_18", "a5_30", "a5_50"), 100, M),
        "ageidx": ratio(b["a5_65"], b["a5_u18"], 100, M),
        "foreign": ratio(b["nat_for"], nat, 100, M),
        "foreign_eu": ratio(b["nat_eu"], nat, 100, M),
        "foreign_noneu": ratio(S(b, "nat_eur", "nat_world", "nat_oth"), nat, 100, M),
        "bornabroad": ratio(b["bir_for"], bir, 100, M),
        "dual": ratio(b["cit_dual"], cit, 100, M),
    }
    for c in ["tr", "pl", "ua", "ro", "it", "hr", "gr", "ru", "ba", "kz", "nl", "at"]:
        v["c_" + c] = ratio(b["c_" + c], b["c_tot"], 100, M)
    v.update({
        "cath": ratio(b["rel_cat"], rel, 100, M),
        "prot": ratio(b["rel_ev"], rel, 100, M),
        "relother": ratio(b["rel_oth"], rel, 100, M),
        "married": ratio(S(b, "ms_married", "ms_lp"), ms, 100, M),
        "single": ratio(b["ms_single"], ms, 100, M),
        "divorced": ratio(S(b, "ms_divorced", "ms_lpend"), ms, 100, M),
        "widowed": ratio(S(b, "ms_widowed", "ms_lpdead"), ms, 100, M),
        "hhsize": ratio(b["hhs_s"], b["hhs_w"], 1, M),
        "hh1": ratio(b["hh_1"], hh, 100, M),
        "hh5": ratio(S(b, "hh_5", "hh_6"), hh, 100, M),
        "couplekids": ratio(b["ht_couplekids"], ht, 100, M),
        "singlepar": ratio(b["ht_singlepar"], ht, 100, M),
        "senioronly": ratio(b["hs_only"], hs, 100, M),
        "famkids": ratio(S(b, "fam_k1", "fam_k2", "fam_k3", "fam_k4", "fam_k5"), b["fam_tot"], 100, M),
        "rent": ratio(b["rent_s"], b["rent_w"], 1, M),
        "owner": ratio(b["own_s"], b["own_w"], 1, M),
        "vacancy": ratio(b["vac_s"], b["vac_w"], 1, M),
        "mvacancy": ratio(b["mvac_s"], b["mvac_w"], 1, M),
        "spp": ratio(b["spp_s"], b["spp_w"], 1, M),
        "flatsize": ratio(b["fla_s"], b["fla_w"], 1, M),
        "rooms": ratio(sum(i * b[f"rm_{i}"] for i in range(1, 8)), rm, 1, M),
        "smallflat": ratio(S(b, "fs_unter30", "fs_30bis39"), fs, 100, M),
        "bigflat": ratio(S(b, "fs_120bis129", "fs_130bis139", "fs_140bis149", "fs_150bis159", "fs_160bis169",
                           "fs_170bis179", "fs_180undmehr"), fs, 100, M),
        "dwdensity": ratio(b["dw"], area, 1.0, 0.05),
        "sfh": ratio(S(b, "bt_efh1", "bt_efh2", "bt_efh3"), bt, 100, M),
        "bigblock": ratio(b["dt_mfh13"], b["dt_tot"], 100, M),
        "pre1919": ratio(b["by_1900"], by, 100, M),
        "pre1950": ratio(S(b, "by_1900", "by_1919"), by, 100, M),
        "y1950_79": ratio(S(b, "by_1950", "by_1960", "by_1970"), by, 100, M),
        "post2010": ratio(S(b, "by_2010", "by_2016"), by, 100, M),
        "gas": ratio(b["en_gas"], en, 100, M),
        "oil": ratio(b["en_oil"], en, 100, M),
        "districtheat": ratio(b["en_district"], en, 100, M),
        "heatpump": ratio(b["en_hp"], en, 100, M),
        "wood": ratio(S(b, "en_wood", "en_bio"), en, 100, M),
        "electric": ratio(b["en_elec"], en, 100, M),
        "central": ratio(b["he_central"], he, 100, M),
        "stoves": ratio(b["he_stove"], he, 100, M),
    })
    out = pd.DataFrame(v, index=b.index)
    age = (b[[f"a10_{i}" for i in range(9)]].div(a10.where(a10 > 0), axis=0) * 100)
    return out, age


DECIMALS = {"pop": 0, "density": 0, "dwdensity": 0, "age": 1, "hhsize": 2, "rent": 2, "rooms": 2, "spp": 1,
            "flatsize": 1, "oadr": 1, "ageidx": 0}


def table(units, ind, age, extra=None):
    cols = list(ind.columns)
    rows = []
    for i, uid in enumerate(units.index):
        vals = []
        for c in cols:
            x = ind[c].iat[i]
            if x is None or not np.isfinite(x):
                vals.append(None)
            else:
                d = DECIMALS.get(c, 2 if abs(x) < 10 else 1)
                vals.append(int(round(x)) if d == 0 else round(float(x), d))
        rows.append(vals)
    return cols, rows, [[None if not np.isfinite(a) else round(float(a), 1) for a in r] for r in age.values]


# ---------------------------------------------------------------- geometry helpers
def to_geojson(gdf, idcol, tol_deg_round=4):
    feats = []
    g = gdf.to_crs(4326)
    for uid, geom in zip(g[idcol], g.geometry):
        gj = shapely.geometry.mapping(shapely.set_precision(geom, 10 ** -tol_deg_round))
        feats.append({"type": "Feature", "id": None, "properties": {"id": uid}, "geometry": gj})
    return {"type": "FeatureCollection", "features": feats}


def dump(obj, name):
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print("wrote", path, os.path.getsize(path) // 1024, "KB", file=sys.stderr)


def main():
    os.makedirs(OUT, exist_ok=True)
    base = load_cells()
    base_cols = list(base.columns)
    keys = base.index.values
    cx = (keys // 10000) * 1000 + 500.0
    cy = (keys % 10000) * 1000 + 500.0
    print("cells", len(base), "pop", base["pop"].sum(), file=sys.stderr)

    # --- municipalities
    gem = gpd.read_file(GPKG, layer="vg250_gem")
    gem = gem[gem.GF == 4].copy()
    gem = gem.dissolve(by="AGS", aggfunc="first").reset_index()
    gem["name"] = gem.GEN
    gem3035 = gem.to_crs(3035)
    gem_idx = {a: i for i, a in enumerate(gem3035.AGS)}

    # 100 m population -> municipality
    m = pd.read_csv(os.path.join(RAW, "m100", "Zensus2022_Bevoelkerungszahl_100m-Gitter.csv"), sep=";",
                    usecols=["x_mp_100m", "y_mp_100m", "Einwohner"])
    m = m[m.Einwohner > 0]
    pts = gpd.GeoDataFrame(m, geometry=gpd.points_from_xy(m.x_mp_100m, m.y_mp_100m), crs=3035)
    tree = shapely.STRtree(gem3035.geometry.values)
    pi, gi = tree.query(pts.geometry.values, predicate="within")
    assign = np.full(len(pts), -1, dtype=np.int64)
    assign[pi] = gi
    miss = assign < 0
    if miss.any():
        assign[miss] = tree.nearest(pts.geometry.values[miss])
    m["g"] = assign
    m["key"] = cell_key(m.x_mp_100m, m.y_mp_100m)
    print("100m cells", len(m), "outside polys", int(miss.sum()), file=sys.stderr)

    w = m.groupby(["key", "g"]).Einwohner.sum().reset_index()
    w["frac"] = w.Einwohner / w.groupby("key").Einwohner.transform("sum")
    # cells without 100m population: assign by centre
    key_pos = pd.Series(np.arange(len(keys)), index=keys)
    have = np.isin(keys, w.key.values)
    nk = keys[~have]
    npts = shapely.points(cx[~have], cy[~have])
    a2 = np.full(len(nk), -1, dtype=np.int64)
    p2, g2 = tree.query(npts, predicate="within")
    a2[p2] = g2
    mm = a2 < 0
    a2[mm] = tree.nearest(npts[mm])
    w = pd.concat([w[["key", "g", "frac"]], pd.DataFrame({"key": nk, "g": a2, "frac": 1.0})])
    w = w[w.key.isin(key_pos.index)]
    B = base.values
    rows = key_pos.loc[w.key.values].values
    G = np.zeros((len(gem3035), B.shape[1]))
    np.add.at(G, w.g.values, B[rows] * w.frac.values[:, None])
    gemB = pd.DataFrame(G, columns=base_cols, index=gem3035.AGS.values)
    print("gem pop", gemB["pop"].sum(), file=sys.stderr)

    # --- districts, states
    krs = gpd.read_file(GPKG, layer="vg250_krs")
    krs = krs[krs.GF == 4].dissolve(by="AGS", aggfunc="first").reset_index()
    lan = gpd.read_file(GPKG, layer="vg250_lan")
    lan = lan[lan.GF == 4].dissolve(by="AGS", aggfunc="first").reset_index()
    krsB = gemB.groupby(gemB.index.str[:5]).sum().reindex(krs.AGS).fillna(0)
    lanB = gemB.groupby(gemB.index.str[:2]).sum().reindex(lan.AGS).fillna(0)
    deB = pd.DataFrame([base.sum()], index=["DE"])

    land_all = shapely.union_all(gem3035.geometry.values)

    # --- hexagons: full grid over Germany's bounding box, keep hexes with > 0.5 km² land
    x0, y0, x1, y1 = land_all.bounds
    r0 = int(math.floor((y0 - 2e4 - HEX_Y0) / (1.5 * HEX_S)))
    r1 = int(math.ceil((y1 + 2e4 - HEX_Y0) / (1.5 * HEX_S)))
    qa = int(math.floor((x0 - 2e4 - HEX_X0) / (HEX_S * math.sqrt(3)) - r1 / 2))
    qb = int(math.ceil((x1 + 2e4 - HEX_X0) / (HEX_S * math.sqrt(3)) - r0 / 2))
    cand = [(q, r) for r in range(r0, r1 + 1) for q in range(qa, qb + 1)]
    cpolys = np.array([hex_polygon(q, r) for q, r in cand])
    ci, cg = tree.query(cpolys, predicate="intersects")
    inter_area = shapely.area(shapely.intersection(cpolys[ci], gem3035.geometry.values[cg])) / 1e6
    pairs = pd.DataFrame({"h": ci, "g": cg, "a": inter_area})
    land_by_hex = pairs.groupby("h").a.sum()
    keep_idx = land_by_hex[land_by_hex > 0.5].index.values
    largest = pairs.sort_values("a", ascending=False).drop_duplicates("h").set_index("h").g
    hex_ids = [f"{cand[i][0]}_{cand[i][1]}" for i in keep_idx]
    hex_polys = list(cpolys[keep_idx])
    hex_land = land_by_hex.loc[keep_idx].values
    hq, hr = xy_to_hex(cx, cy)
    cell_hex = [f"{q}_{r}" for q, r in zip(hq, hr)]
    hexB = base.groupby(cell_hex).sum().reindex(hex_ids).fillna(0.0)
    print("hexes", len(hex_ids), "hex pop", hexB["pop"].sum(), file=sys.stderr)
    # hex composition by municipality (100 m population)
    mq, mr = xy_to_hex(m.x_mp_100m.values, m.y_mp_100m.values)
    m["hex"] = [f"{q}_{r}" for q, r in zip(mq, mr)]
    comp = m.groupby(["hex", "g"]).Einwohner.sum().reset_index().sort_values(["hex", "Einwohner"],
                                                                                ascending=[True, False])
    comp_d = {}
    for h, grp in comp.groupby("hex", sort=False):
        tot = grp.Einwohner.sum()
        comp_d[h] = [[gem3035.AGS.iat[g], round(100 * e / tot)] for g, e in zip(grp.g, grp.Einwohner)][:5]
    hex_name_ags = [comp_d[h][0][0] if h in comp_d else gem3035.AGS.iat[largest.loc[i]]
                    for h, i in zip(hex_ids, keep_idx)]

    # --- areas (km²)
    gem_area = gem3035.geometry.area.values / 1e6
    krs_area = krs.to_crs(3035).geometry.area.values / 1e6
    lan_area = lan.to_crs(3035).geometry.area.values / 1e6
    de_area = land_all.area / 1e6

    levels = {}
    for lvl, B_, area in [("hex", hexB, hex_land), ("gem", gemB, gem_area), ("krs", krsB, krs_area),
                          ("lan", lanB, lan_area), ("de", deB, np.array([de_area]))]:
        ind, age = indicators(B_, area)
        cols, rows, ages = table(B_, ind, age)
        levels[lvl] = dict(ids=list(B_.index), cols=cols, rows=rows, age=ages,
                           area=[round(float(a), 1) for a in area])

    names = {
        "gem": [f"{n}" for n in gem3035.GEN],
        "krs": [f"{n}" for n in krs.GEN],
        "lan": [f"{n}" for n in lan.GEN],
    }
    bez = {"gem": list(gem3035.BEZ), "krs": list(krs.BEZ), "lan": list(lan.BEZ)}
    gem_name = dict(zip(gem3035.AGS, gem3035.GEN))
    for lvl in ["gem", "krs", "lan"]:
        levels[lvl]["names"] = names[lvl]
        levels[lvl]["bez"] = bez[lvl]
    levels["hex"]["names"] = [gem_name.get(a, "") if a else "" for a in hex_name_ags]
    levels["hex"]["comp"] = [comp_d.get(h, []) for h in hex_ids]
    levels["de"]["names"] = ["Deutschland"]

    # labels: municipality points (town centres) for places >= 50k people
    pk = gpd.read_file(GPKG, layer="vg250_pk")
    gpop = dict(zip(gemB.index, gemB["pop"]))
    labels = []
    for ags, gen, lon, lat in zip(pk.AGS, pk.GEN, pk.LON_DEZ, pk.LAT_DEZ):
        p = gpop.get(ags, 0)
        if p >= 50000:
            labels.append([gen, round(float(lon), 4), round(float(lat), 4), int(round(p))])
    labels.sort(key=lambda r: -r[3])

    for lvl, d in levels.items():
        if lvl == "de":
            d = dict(d, labels=labels, hexAreaKm2=HEX_AREA_KM2)
        dump(d, f"values-{lvl}.json")

    # --- geometries
    hex_gj = to_geojson(gpd.GeoDataFrame({"id": hex_ids}, geometry=hex_polys, crs=3035), "id", 4)
    dump(hex_gj, "hex.geojson")
    g25832 = gem.to_crs(25832)
    gs = gpd.GeoDataFrame({"id": g25832.AGS.values},
                          geometry=shapely.coverage_simplify(g25832.geometry.values, 250), crs=25832)
    dump(to_geojson(gs, "id", 4), "gem.geojson")
    for name, layer, tol in [("krs", krs, 400), ("lan", lan, 500)]:
        l = layer.to_crs(25832)
        lg = gpd.GeoDataFrame({"id": l.AGS.values}, geometry=shapely.coverage_simplify(l.geometry.values, tol),
                              crs=25832)
        dump(to_geojson(lg, "id", 4), f"{name}.geojson")

if __name__ == "__main__":
    main()
