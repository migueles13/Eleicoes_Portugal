"""
Parser genérico das folhas de resultados da SGMAI (Administração Eleitoral).

Lê data-raw/mai/*.xls(x) e escreve public/data/elections/<id>.json (+ <id>.freg.json)
e public/data/elections.json (índice).

Uso: python -I scripts/parse_mai.py
"""
import json, os, re, sys, unicodedata, warnings, zipfile, io
import pandas as pd

warnings.filterwarnings("ignore")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data-raw", "mai")
OUT = os.path.join(ROOT, "public", "data", "elections")

# ---------------------------------------------------------------------------
# Registo de eleições: (id, tipo, data, ficheiro(s), extra)
# tipos: AR legislativas, PR presidenciais, PE europeias, AL autárquicas,
#        ALRAM regionais Madeira, ALRAA regionais Açores
# ---------------------------------------------------------------------------
# os ficheiros da SGMAI destas eleições dizem "Escrutínio provisório"
PROVISORIO = "Votos do escrutínio provisório: podem diferir ligeiramente dos definitivos."
COMPENSACAO = "O total da região inclui os 5 deputados do círculo regional de compensação."

REG = [
    ("AR-1975", "AR", "1975-04-25", ["AC1975.xls"], {
        "name": "Assembleia Constituinte 1975", "extra_recs": "CNE_1975",
        "note": "O total do país inclui os círculos da Emigração, de Macau e de Moçambique."}),
    ("AR-1976", "AR", "1976-04-25", ["AR1976.xls", "1976_ar_quadro_resultados.zip"], {}),
    ("AR-1979", "AR", "1979-12-02", ["AR1979.xls", "1979_ar_quadro_resultados.zip"], {}),
    ("AR-1980", "AR", "1980-10-05", ["AR1980.xls", "1980_ar_quadro_resultados.zip"], {}),
    ("AR-1983", "AR", "1983-04-25", ["AR1983.xls", "1983_ar_quadro_resultados.zip"], {}),
    ("AR-1985", "AR", "1985-10-06", ["AR1985.xls", "1985_ar_quadro_resultados.zip"], {}),
    ("AR-1987", "AR", "1987-07-19", ["AR1987.xls", "1987_ar_quadro_resultados.zip"], {}),
    ("AR-1991", "AR", "1991-10-06", ["AR1991.xls", "1991_ar_quadro_resultados.zip"], {}),
    ("AR-1995", "AR", "1995-10-01", ["AR1995.xls", "AR1995_VOT_RESID_ESTRANG.xls"], {}),
    ("AR-1999", "AR", "1999-10-10", ["AR1999.xls", "AR1999_VOT_RESID_ESTRANG.xls"], {}),
    ("AR-2002", "AR", "2002-03-17", ["AR2002.xls", "AR2002_VOT_RESID_ESTRANG.xls"], {}),
    ("AR-2005", "AR", "2005-02-20", ["AR2005_Nacional.xls", "AR2005_VOT_RESID_ESTRANG.xls"], {}),
    ("AR-2009", "AR", "2009-09-27", ["AR2009_Globais.xls"], {}),
    ("AR-2011", "AR", "2011-06-05", ["AR_2011_Globais.xls"], {}),
    ("AR-2015", "AR", "2015-10-04", ["AR_2015_Globais.xls"], {"rename": {"PPD/PSD.CDS-PP": "PAF.PPD/PSD.CDS-PP"}}),
    ("AR-2019", "AR", "2019-10-06", ["AR_2019_Globais.xlsx"], {}),
    ("AR-2022", "AR", "2022-01-30", ["AR_2022_Globais_REPEU.xlsx"], {
        "rename": {"PPD/PSD.CDS-PP": "MP.PPD/PSD.CDS-PP"},  # só concorreu na Madeira
        "note": "Inclui a repetição do círculo da Europa (março de 2022)."}),
    ("AR-2024", "AR", "2024-03-10", ["AR_2024_Globais.xlsx"], {}),
    ("AR-2025", "AR", "2025-05-18", ["AR_2025_Globais.xlsx"], {}),

    ("PR-1976", "PR", "1976-06-27", ["PR_1976_.xlsx"], {}),
    ("PR-1980", "PR", "1980-12-07", ["PR_1980.xlsx"], {}),
    ("PR-1986-1", "PR", "1986-01-26", ["PR_1986_1.xlsx"], {"round": 1}),
    ("PR-1986-2", "PR", "1986-02-16", ["PR_1986_2.xlsx"], {"round": 2}),
    ("PR-1991", "PR", "1991-01-13", ["PR_1991.xlsx"], {}),
    ("PR-1996", "PR", "1996-01-14", ["PR_1996.xlsx"], {}),
    ("PR-2001", "PR", "2001-01-14", ["PR_2001.xlsx"], {}),
    ("PR-2006", "PR", "2006-01-22", ["PR_2006.xlsx"], {}),
    ("PR-2011", "PR", "2011-01-23", ["PR_2011_Globais.xls"], {}),
    ("PR-2016", "PR", "2016-01-24", ["PR_2016_Globais.xls"], {}),
    ("PR-2021", "PR", "2021-01-24", ["PR_2021_Globais.xlsx"], {}),
    ("PR-2026-1", "PR", "2026-01-18", ["PR_2026_Globais.xlsx"], {"round": 1}),
    ("PR-2026-2", "PR", "2026-02-08", ["PR_2026_Globais_2ºSufrágio.xlsx"], {"round": 2}),

    ("PE-1987", "PE", "1987-07-19", ["PE87.zip"], {}),
    ("PE-1989", "PE", "1989-06-18", ["PE89.zip"], {}),
    ("PE-1994", "PE", "1994-06-12", ["PE94.zip"], {}),
    ("PE-1999", "PE", "1999-06-13", ["PE99.zip"], {"seats": {"PS": 12, "PPD/PSD": 9, "PCP-PEV": 2, "CDS-PP": 2}}),
    ("PE-2004", "PE", "2004-06-13", ["PE2004_RPais.xls"], {
        # a coligação PSD/CDS chamou-se Força Portugal: sigla própria para não aparecer como "AD"
        "rename": {"PPD/PSD.CDS-PP": "FP.PPD/PSD.CDS-PP"},
        "note": PROVISORIO,
        "seats": {"PS": 12, "FP.PPD/PSD.CDS-PP": 9, "PCP-PEV": 2, "B.E.": 1}}),
    ("PE-2009", "PE", "2009-06-07", ["PE2009_Globais.xls"], {"note": PROVISORIO}),
    ("PE-2014", "PE", "2014-05-25", ["PE2014_Globais.xls"], {"rename": {"PPD/PSD.CDS-PP": "AP.PPD/PSD.CDS-PP"}}),
    ("PE-2019", "PE", "2019-05-26", ["PE2019_Globais.xlsx"], {}),
    ("PE-2024", "PE", "2024-06-09", ["PE2024_Globais.xlsx"], {}),

    # mapas oficiais da CNE (regionais_cne.txt): sem freguesias; nos Açores só por ilha
    ("ALRAA-1976", "ALRAA", "1976-06-27", [], {"regional_cne": True, "note": "Os votos brancos e nulos foram publicados juntos: contam aqui como nulos."}),
    ("ALRAM-1976", "ALRAM", "1976-06-27", [], {"regional_cne": True, "note": "Os votos brancos e nulos foram publicados juntos: contam aqui como nulos."}),
    ("ALRAA-1980", "ALRAA", "1980-10-05", [], {"regional_cne": True}),
    ("ALRAM-1980", "ALRAM", "1980-10-05", [], {"regional_cne": True}),
    ("ALRAA-1984", "ALRAA", "1984-10-14", [], {"regional_cne": True}),
    ("ALRAM-1984", "ALRAM", "1984-10-14", [], {"regional_cne": True}),
    ("ALRAA-1988", "ALRAA", "1988-10-09", [], {"regional_cne": True}),
    ("ALRAM-1988", "ALRAM", "1988-10-09", [], {"regional_cne": True}),
    ("ALRAA-1992", "ALRAA", "1992-10-11", [], {"regional_cne": True}),
    ("ALRAM-1992", "ALRAM", "1992-10-11", [], {"regional_cne": True}),
    ("ALRAA-1996", "ALRAA", "1996-10-13", [], {"regional_cne": True}),
    ("ALRAM-1996", "ALRAM", "1996-10-13", [], {"regional_cne": True}),
    ("ALRAA-2000", "ALRAA", "2000-10-15", [], {"regional_cne": True}),
    ("ALRAM-2000", "ALRAM", "2000-10-15", [], {"regional_cne": True}),
    ("ALRAA-2004", "ALRAA", "2004-10-17", [], {"regional_cne": True}),
    ("ALRAM-2004", "ALRAM", "2004-10-17", [], {"regional_cne": True}),
    ("ALRAA-2008", "ALRAA", "2008-10-19", [], {"regional_cne": True, "note": COMPENSACAO}),
    ("ALRAA-2012", "ALRAA", "2012-10-14", [], {"regional_cne": True, "note": COMPENSACAO}),
    ("ALRAA-2016", "ALRAA", "2016-10-16", [], {"regional_cne": True, "note": COMPENSACAO}),
    ("ALRAA-2020", "ALRAA", "2020-10-25", [], {"regional_cne": True, "note": COMPENSACAO}),

    ("ALRAM-2007", "ALRAM", "2007-05-06", ["RAM2007_ALegRegMadeira2007.xls"], {
        "seats": {"PPD/PSD": 33, "PS": 7, "PCP-PEV": 2, "CDS/PP": 2, "B.E.": 1, "MPT": 1, "PND": 1}}),
    ("ALRAM-2011", "ALRAM", "2011-10-09", ["Resultados__ALRAM2011.xls"], {}),
    ("ALRAM-2015", "ALRAM", "2015-03-29", ["Resultados__ALRAM2015.xls"], {}),
    ("ALRAM-2019", "ALRAM", "2019-09-22", ["Resultados__ALRAM2019.xlsx"], {}),
    ("ALRAM-2023", "ALRAM", "2023-09-24", ["Resultados__ALRAM2023.xlsx"], {
        "rename": {"PPD/PSD.CDS-PP": "SM.PPD/PSD.CDS-PP"}}),
    ("ALRAM-2024", "ALRAM", "2024-05-26", ["Resultados__ALRAM2024.xlsx"], {}),
    ("ALRAM-2025", "ALRAM", "2025-03-23", ["Resultados__ALRAM2025.xlsx"], {}),
    ("ALRAA-2024", "ALRAA", "2024-02-04", ["Resultados_ALRAA2024.xlsx"], {
        "rename": {"PPD/PSD.CDS-PP.PPM": "RA.PPD/PSD.CDS-PP.PPM"},  # nas regionais a coligação não se chamou AD
        "note": COMPENSACAO}),
]
AL_DATES = {1976: "1976-12-12", 1979: "1979-12-16", 1982: "1982-12-12", 1985: "1985-12-15",
            1989: "1989-12-17", 1993: "1993-12-12", 1997: "1997-12-14", 2001: "2001-12-16",
            2005: "2005-10-09", 2009: "2009-10-11", 2013: "2013-09-29", 2017: "2017-10-01",
            2021: "2021-09-26", 2025: "2025-10-12"}
for y, d in AL_DATES.items():
    for body in ("CM", "AM", "AF"):
        if y == 2025:
            f = f"resultados_eleicoes_AUT25_{body}.xlsx"
        elif y == 2013:
            f = f"Resultados_eleicoes_{body}_2013.xlsx"
        else:
            f = f"resultados_eleicoes_{body}_{y}.xlsx"
        REG.append((f"AL-{y}-{body}", "AL", d, [f], {"body": body}))

TYPE_NAMES = {"AR": "Legislativas", "PR": "Presidenciais", "PE": "Europeias", "AL": "Autárquicas",
              "ALRAM": "Regionais da Madeira", "ALRAA": "Regionais dos Açores"}
BODY_NAMES = {"CM": "Câmara Municipal", "AM": "Assembleia Municipal", "AF": "Assembleia de Freguesia"}


def norm(s):
    if s is None or (isinstance(s, float) and pd.isna(s)):
        return ""
    s = str(s).strip().lower()
    s = unicodedata.normalize("NFKD", s)
    return "".join(c for c in s if not unicodedata.combining(c))


def num(x):
    if x is None:
        return None
    if isinstance(x, (int, float)):
        return None if pd.isna(x) else x
    s = str(x).strip().replace("\xa0", "").replace(" ", "")
    if s in ("", "-", "nan", "NaN", "None"):
        return None
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return None


def ival(x):
    v = num(x)
    return int(round(v)) if v is not None else None


def clean_code(raw, tipo=None):
    s = str(raw).strip()
    if s.endswith(".0"):
        s = s[:-2]
    if re.fullmatch(r"\d{4}[A-Z]{2}", s):  # freguesias criadas em 2025 (ex.: 0302FA em Barcelos)
        return s
    if not re.fullmatch(r"\d+", s):
        return None
    t = norm(tipo)
    if t.startswith("territorio"):
        return "500000"
    if t.startswith("distrito") and len(s) <= 2:
        return s.zfill(2) + "0000"
    if t.startswith("concelho") and len(s) <= 4:
        return s.zfill(4) + "00"
    if t.startswith("freguesia"):
        return s.zfill(6)
    if len(s) <= 2:
        return SHORT.get(s, s.zfill(2) + "0000")
    if len(s) <= 4:
        return s.zfill(4) + "00"
    return s.zfill(6) if len(s) <= 6 else None


SHORT = {"81": "500000", "50": "500000", "23": "230000", "99": "990000", "60": "600000", "80": "800000", "90": "900000"}
# códigos antigos das regiões autónomas
OLD_RA = {"190000": "400000", "200000": "400000", "210000": "400000", "220000": "300000"}


# Códigos antigos (até ~1998) dos concelhos das regiões autónomas -> códigos DICOFRE actuais
OLD_RA_CONC = {
    "1901": "4301", "1902": "4501", "1903": "4401", "1904": "4502", "1905": "4302",
    "2001": "4901", "2002": "4701", "2003": "4801", "2004": "4601", "2005": "4602", "2006": "4802", "2007": "4603",
    "2101": "4201", "2102": "4202", "2103": "4203", "2104": "4204", "2105": "4205", "2106": "4206", "2107": "4101",
    "2201": "3101", "2202": "3102", "2203": "3103", "2204": "3104", "2205": "3105", "2206": "3106", "2207": "3201",
    "2208": "3107", "2209": "3108", "2210": "3109", "2211": "3110",
}


def remap(code):
    if len(code) == 6 and code[:4] in OLD_RA_CONC:
        return OLD_RA_CONC[code[:4]] + code[4:]
    return code


def classify(code):
    """devolve (nivel, chave)"""
    code = remap(code)
    if code in ("990000",):
        return ("total", "total")
    if code in ("230000", "500000", "000000"):
        return ("nacional", "nacional")
    if code in ("600000",):
        return ("mundo", "600000")  # Estrangeiro
    if code in ("700000", "710000"):
        return ("mundo", code)      # Macau / Moçambique (só em 1975)
    if code in ("800000", "900000"):
        return ("mundo", code)      # Europa / Fora da Europa
    if code[0] in "89":
        # países (xxYY00) ou consulados/mesas
        if code.endswith("00"):
            return ("pais", code)
        return (None, None)
    if code in OLD_RA:
        return ("distrito", OLD_RA[code])
    if code == "300000" or code == "400000":
        return ("distrito", code)
    if code.endswith("0000"):
        return ("distrito", code)
    if code.endswith("00"):
        return ("concelho", code)
    return ("freguesia", code)


PCT_RE = re.compile(r"^(%|perc|percent)")


def find_header(df):
    for i in range(min(15, len(df))):
        row = [norm(x) for x in df.iloc[i].tolist()]
        if any(c.startswith("codigo") or c == "cod_stape" or c.startswith("codigo stape") for c in row):
            return i
    return None


def parse_sheet(df):
    """Devolve lista de registos {code, name, i, v, b, u, r:{party:votes}, m:{party:seats}, p:{party:presidents}}"""
    h = find_header(df)
    if h is None:
        return []
    hdr = [norm(x) for x in df.iloc[h].tolist()]
    raw_hdr = [("" if pd.isna(x) else str(x).strip()) for x in df.iloc[h].tolist()]
    ncol = len(hdr)
    # cabeçalho repetido a meio da folha (PE2009_Globais): só aí as colunas dos mandatos têm nome
    for i in range(h + 1, len(df)):
        row = [norm(x) for x in df.iloc[i].tolist()]
        if any(c.startswith("codigo") for c in row):
            for j, c in enumerate(row):
                if hdr[j] == "" and c.startswith("mandat"):
                    hdr[j] = c

    def first(pred, start=0, end=None):
        for j in range(start, end if end is not None else ncol):
            if pred(hdr[j]):
                return j
        return None

    c_ins0 = first(lambda c: c.startswith("inscr"))
    code_cols = [j for j in range(c_ins0 if c_ins0 is not None else ncol) if hdr[j].startswith("codigo") or hdr[j] == "cod_stape"]
    c_code = code_cols[-1] if code_cols else None
    c_tipo = first(lambda c: c == "tipo")
    c_name = c_code + 1 if c_code is not None else None
    if c_name is not None and hdr[c_name] in ("div admin",):
        c_name += 1
    c_ins = first(lambda c: c.startswith("inscr"))
    # início da zona de partidos
    label_cols = [j for j in range(ncol) if re.match(r"^(sigla|opcao) ?\d+$", hdr[j])]
    if not label_cols:
        # siglas sem cabeçalho: coluna vazia seguida de "votos" (ex.: folha AR2005 de AR2005_Nacional.xls)
        label_cols = [j for j in range(ncol - 1) if hdr[j] == "" and hdr[j + 1] == "votos"]
    party_start_guess = label_cols[0] if label_cols else ncol
    c_vot = first(lambda c: c.startswith("votantes"), 0, party_start_guess)
    if c_vot is None:
        c_vot = first(lambda c: c == "votos", 0, party_start_guess)
    c_bra = first(lambda c: "branco" in c and not PCT_RE.match(c), 0, party_start_guess)
    c_nul = first(lambda c: c.startswith("nulos") and not PCT_RE.match(c), 0, party_start_guess)
    if c_code is None or c_ins is None:
        return []

    groups = []  # (label_col or None, party_name or None, votes_col, seats_col, pres_col)
    if label_cols:
        for k, lc in enumerate(label_cols):
            end = label_cols[k + 1] if k + 1 < len(label_cols) else ncol
            vc = first(lambda c: c.startswith("votos"), lc + 1, end)
            mc = first(lambda c: c.startswith("mand"), lc + 1, end)
            pc = first(lambda c: c.startswith("presid"), lc + 1, end)
            groups.append((lc, None, vc, mc, pc))
        c_mand_total = first(lambda c: c == "mandatos" or c == "t mand", 0, label_cols[0])
    else:
        # formato largo: partidos como colunas
        base_end = max([x for x in (c_nul, c_bra, c_vot, c_ins) if x is not None])
        j = base_end + 1
        # salta a coluna de percentagem dos nulos e afins
        skip_words = ("votantes", "eleitores", "votos em", "votos antecip", "votos valid", "votos val", "mandatos por", "n partidos", "num_listas", "total de", "ano", "indicador", "msg", "mensagem")
        c_mand_total = None
        last = None
        while j < ncol:
            c = hdr[j]
            if c == "" or PCT_RE.match(c) or c.startswith("unnamed"):
                j += 1; continue
            if any(c.startswith(w) for w in skip_words):
                j += 1; continue
            if c.startswith("mandatos") or c == "mand":
                if last is not None:
                    groups[-1] = groups[-1][:3] + (j,) + groups[-1][4:]
                else:
                    c_mand_total = j
                j += 1; continue
            groups.append((None, raw_hdr[j], j, None, None))
            last = j
            j += 1
        if c_mand_total is None:
            c_mand_total = first(lambda c: c == "mandatos", 0, groups[0][2] if groups else ncol)

    recs = []
    vals = df.values
    # formato com código truncado à direita (ex.: AR2015 concelhos '01010' = 010100)
    raw_codes = [str(vals[i][c_code]).strip() for i in range(h + 1, len(df)) if not pd.isna(vals[i][c_code])]
    raw_codes = [c for c in raw_codes if c.isdigit()]
    rpad = bool(raw_codes) and sum(len(c) == 5 for c in raw_codes) > 0.8 * len(raw_codes) and sum(c.startswith("0") for c in raw_codes) > 0.3 * len(raw_codes)
    for i in range(h + 1, len(df)):
        row = vals[i]
        rc = row[c_code]
        if rpad and isinstance(rc, str) and len(rc.strip()) == 5:
            rc = rc.strip() + "0"
        code = clean_code(rc, row[c_tipo] if c_tipo is not None else None)
        if not code:
            continue
        ins = ival(row[c_ins])
        if ins is None:
            continue
        name = "" if c_name is None or pd.isna(row[c_name]) else str(row[c_name]).strip()
        rec = {"code": code, "n": name, "i": ins,
               "v": ival(row[c_vot]) if c_vot is not None else None,
               "b": ival(row[c_bra]) if c_bra is not None else None,
               "u": ival(row[c_nul]) if c_nul is not None else None,
               "r": {}, "m": {}, "p": {}}
        if c_mand_total is not None:
            mt = ival(row[c_mand_total])
            if mt:
                rec["mt"] = mt
        for lc, pname, vc, mc, pc in groups:
            if lc is not None:
                lab = row[lc]
                if lab is None or (isinstance(lab, float) and pd.isna(lab)) or str(lab).strip() in ("", "nan"):
                    continue
                party = str(lab).strip()
            else:
                party = pname
            if vc is None:
                continue
            v = ival(row[vc])
            if v is None:
                continue
            rec["r"][party] = rec["r"].get(party, 0) + v
            if mc is not None:
                m = ival(row[mc])
                if m:
                    rec["m"][party] = rec["m"].get(party, 0) + m
            if pc is not None:
                p = ival(row[pc])
                if p:
                    rec["p"][party] = rec["p"].get(party, 0) + p
        recs.append(rec)
    return recs


def parse_pe_txt(zpath):
    recs = []
    z = zipfile.ZipFile(zpath)
    for n in z.namelist():
        if not n.lower().endswith(".txt"):
            continue
        for line in z.read(n).decode("latin-1").splitlines():
            if len(line) < 40 or not line[:6].isdigit():
                continue
            code = line[:6]
            name = line[6:36].strip()
            ins, vot, bra, nul = (ival(line[a:a + 7]) for a in (49, 56, 63, 70))
            if ins is None:
                continue
            rec = {"code": code, "n": name, "i": ins, "v": vot, "b": bra, "u": nul, "r": {}, "m": {}, "p": {}}
            k = 77
            while k + 16 <= len(line):
                sig = line[k:k + 9].strip(); v = ival(line[k + 9:k + 16]); m = ival(line[k + 16:k + 19])
                if sig and v is not None:
                    rec["r"][sig] = rec["r"].get(sig, 0) + v
                    if m:
                        rec["m"][sig] = m
                k += 19
            recs.append(rec)
    return recs


def parse_fixed_820(zpath):
    """Europeias 1999: ficheiro de largura fixa (registo de 820) descrito em pe99fich.doc.
    código 6 | ano 2 | indicador (P/R/D/C/F) 1 | tipo 3 | data 6 | actividade 1 | descritivo 40 |
    mensagens 3 | concelhos 3 | freguesias 4 | mandatos 3 | por atribuir 3 | inscritos 7 | votantes 7 | % 5 |
    brancos 7 | % 5 | nulos 7 | % 5 | n.º partidos 2 | 20 × (sigla 15, votos 7, % 5, mandatos 3, % 5)"""
    z = zipfile.ZipFile(zpath)
    name = next(n for n in z.namelist() if n.strip().upper().startswith("EL"))
    recs = []
    for line in z.read(name).decode("latin-1").splitlines():
        if len(line) < 120 or not line[:6].isdigit():
            continue
        code = line[:6]
        rec = {"code": code, "n": line[19:59].strip(), "i": ival(line[75:82]), "v": ival(line[82:89]),
               "b": ival(line[94:101]), "u": ival(line[106:113]), "r": {}, "m": {}, "p": {}}
        n = ival(line[118:120]) or 0
        for j in range(min(n, 20)):
            k = 120 + 35 * j
            sig = line[k:k + 15].strip()
            v = ival(line[k + 15:k + 22])
            m = ival(line[k + 27:k + 30])
            if sig and v is not None:
                rec["r"][sig] = rec["r"].get(sig, 0) + v
                if m:
                    rec["m"][sig] = m
        recs.append(rec)
    return recs


# a mesma sigla escrita de duas formas em folhas diferentes do mesmo ficheiro (AR2005_Nacional.xls)
SAME_PARTY = {"PH": "P.H."}

ESTRANG_PARTY = {"BE": "B.E.", "P.N.R.": "PNR", "PCP - PEV": "PCP-PEV", "PCP/PEV": "PCP-PEV"}


def parse_estrang_1995(path):
    """Residentes no estrangeiro em 1995: folha sem cabeçalho, uma linha por território. Colunas: círculo
    (1 Europa, 2 Fora da Europa), continente, país, consulado, nome, inscritos, votantes, %, brancos, %, nulos, %
    e depois grupos de (sigla, votos, %, mandatos). Só interessam as linhas dos dois círculos."""
    recs = []
    for row in pd.read_excel(path, 0, header=None, dtype=object).values:
        circ, rest = str(row[0]).strip(), [str(x).strip() for x in row[1:4]]
        if circ not in ("1", "2") or rest != ["0", "00", "00"]:
            continue
        rec = {"code": "800000" if circ == "1" else "900000", "n": "Europa" if circ == "1" else "Fora da Europa",
               "i": ival(row[5]), "v": ival(row[6]), "b": ival(row[8]), "u": ival(row[10]), "r": {}, "m": {}, "p": {}}
        for j in range(12, len(row) - 1, 4):
            v = ival(row[j + 1])
            if pd.isna(row[j]) or not str(row[j]).strip() or v is None:
                continue
            party = ESTRANG_PARTY.get(str(row[j]).strip(), str(row[j]).strip())
            rec["r"][party] = v
            m = ival(row[j + 3]) if j + 3 < len(row) else None
            if m:
                rec["m"][party] = m
        recs.append(rec)
    return recs


def parse_estrang(path):
    """Votos dos residentes no estrangeiro (AR 1999/2002/2005): folha TOTAL com um bloco por círculo
    ("Círculo da Europa" / "Círculo de Fora da Europa"): cabeçalho, linha "Total" e linha "Mandatos"."""
    df = pd.read_excel(path, "TOTAL", header=None, dtype=object)
    vals = df.values
    recs, code, hdr, rec = [], None, None, None
    for row in vals:
        cells = [norm(x) for x in row]
        lab = next((c for c in cells if c), "")
        if lab.startswith("circulo"):
            code = "900000" if "fora" in lab else "800000"
            hdr = rec = None
        elif "inscritos" in cells and code:
            hdr = [("" if pd.isna(x) else str(x).strip()) for x in row]
        elif lab == "total" and hdr and rec is None:
            col = {norm(h): j for j, h in enumerate(hdr) if h}
            rec = {"code": code, "n": "Europa" if code == "800000" else "Fora da Europa",
                   "i": ival(row[col["inscritos"]]), "v": ival(row[col["votantes"]]),
                   "b": ival(row[col["em branco"]]), "u": ival(row[col["nulos"]]), "r": {}, "m": {}, "p": {}}
            start = col["nulos"] + 1
            for j in range(start, len(hdr)):
                if hdr[j] and ival(row[j]) is not None:
                    party = ESTRANG_PARTY.get(hdr[j], hdr[j])
                    rec["r"][party] = rec["r"].get(party, 0) + ival(row[j])
            recs.append(rec)
        elif lab == "mandatos" and rec is not None:
            for j in range(col["nulos"] + 1, len(hdr)):
                m = ival(row[j]) if hdr[j] else None
                if m:
                    party = ESTRANG_PARTY.get(hdr[j], hdr[j])
                    rec["m"][party] = rec["m"].get(party, 0) + m
    return recs


# ---------------------------------------------------------------------------
# Emigração 1975-1991: a SGMAI não a publica; vem da Comissão Nacional de Eleições (data-raw/cne/)
# ---------------------------------------------------------------------------
CNE_PARTY = {"PSD": "PPD/PSD", "PCP/PEV": "PCP-PEV", "PC(R)": "PCR", "PCP (M-L)": "PCPML", "UDP/PSR": "UDPSR",
             "POUS/PST": "POUS", "UDA/PDA": "PDA", "PDC-MIRN/PDP-FN": "PDC"}
# Gralhas dos quadros da CNE, corrigidas porque só assim a linha soma os votantes, a coluna soma o total nacional
# e a percentagem impressa bate certo: (ano, círculo, partido) -> votos
CNE_VOTES_FIX = {("1979", "800000", "UDP"): (2391, 1391), ("1985", "900000", "PRD"): (1113, 1131)}
# 1983, Fora da Europa: o quadro dá também 1 mandato ao PS; a relação de eleitos do Diário da República não
CNE_SEATS_FIX = {("1983", "900000", "PS")}

# 1975 só existe em PDF digitalizado (resultados_ac_1975.pdf); transcrito à mão, cada linha soma os votantes
CNE_1975 = [
    {"code": "600000", "n": "Emigração", "i": 21910, "v": 18385, "b": 273, "u": 0, "p": {}, "m": {"PPD": 1},
     "r": {"PS": 6327, "PPD": 8385, "CDS": 846, "MDP": 2025, "FEC": 485, "PPM": 44}},
    {"code": "700000", "n": "Macau", "i": 3437, "v": 2876, "b": 224, "u": 0, "p": {}, "m": {"ADIM": 1},
     "r": {"ADIM": 1622, "CDM": 1030}},
    {"code": "710000", "n": "Moçambique", "i": 17739, "v": 6080, "b": 3584, "u": 0, "p": {}, "m": {"PS": 1},
     "r": {"PS": 2496}},
]


def parse_cne(fname):
    """Quadro de resultados da CNE (AR 1976-1991): linha 3 com os partidos, linha 4 com Número/Percentagem/Md,
    e uma linha por círculo. Só interessam a Europa e Fora da Europa."""
    year = fname[:4]
    z = zipfile.ZipFile(os.path.join(RAW, "..", "cne", fname))
    name = next(n for n in z.namelist() if n.lower().endswith(".xlsx"))
    vals = pd.read_excel(io.BytesIO(z.read(name)), header=None, dtype=object).values
    heads = [(j, str(x).strip()) for j, x in enumerate(vals[3]) if not pd.isna(x)]
    recs = []
    for row in vals[5:]:
        circ = norm(row[2])
        if circ not in ("europa", "fora da europa"):
            continue
        code = "800000" if circ == "europa" else "900000"
        rec = {"code": code, "n": "Europa" if circ == "europa" else "Fora da Europa",
               "i": None, "v": None, "b": None, "u": None, "r": {}, "m": {}, "p": {}}
        for k, (j, h) in enumerate(heads):
            nh, v = norm(h), ival(row[j])
            if nh.startswith("circulos") or nh.startswith("numero total"):
                continue
            field = {"inscritos": "i", "votantes": "v", "votos brancos": "b", "votos nulos": "u", "brancos e nulos": "u"}.get(nh)
            if field:
                rec[field] = v
                continue
            if v is None:
                continue
            party = CNE_PARTY.get(h, h)
            wrong, right = CNE_VOTES_FIX.get((year, code, party), (None, None))
            rec["r"][party] = right if v == wrong else v
            end = heads[k + 1][0] if k + 1 < len(heads) else len(row)
            md = next((c for c in range(j + 1, end) if norm(vals[4][c]) == "md"), None)
            m = ival(row[md]) if md is not None else None
            if m and (year, code, party) not in CNE_SEATS_FIX:
                rec["m"][party] = m
        soma = sum(rec["r"].values()) + (rec["b"] or 0) + (rec["u"] or 0)
        if soma != rec["v"] or sum(rec["m"].values()) != 2:
            raise ValueError(f"{fname} {code}: soma {soma} != votantes {rec['v']} ou mandatos {rec['m']}")
        recs.append(rec)
    return recs


def load_file(fname):
    if fname.endswith("_ar_quadro_resultados.zip"):
        return parse_cne(fname)
    path = os.path.join(RAW, fname)
    if "_VOT_RESID_ESTRANG" in fname:
        return parse_estrang_1995(path) if "1995" in fname else parse_estrang(path)
    if fname.endswith(".zip"):
        names = zipfile.ZipFile(path).namelist()
        if not any(n.lower().endswith(".txt") for n in names):
            return parse_fixed_820(path)
        return parse_pe_txt(path)
    xl = pd.ExcelFile(path)
    recs = []
    for s in xl.sheet_names:
        ns = norm(s)
        if "consul" in ns or "mesas" in ns or "cadernos" in ns or "candidatos" in ns or ns in ("obs.",):
            continue
        df = pd.read_excel(xl, s, header=None, dtype=object)
        recs += parse_sheet(df)
    return recs


def titlecase(s):
    if not s:
        return s
    if s.upper() != s:
        return s
    small = {"de", "da", "do", "das", "dos", "e", "a", "o"}
    out = []
    for k, w in enumerate(s.lower().split(" ")):
        out.append(w if (k > 0 and w in small) else w[:1].upper() + w[1:])
    return " ".join(out)


REGIONAIS = {}
CIRCULOS = {
    "ALRAA": dict(zip(["Santa Maria", "São Miguel", "Terceira", "Graciosa", "São Jorge", "Pico", "Faial", "Flores", "Corvo"],
                      [f"4{k}0000" for k in range(1, 10)])),
    "ALRAM": {"Calheta": "310100", "Câmara de Lobos": "310200", "Funchal": "310300", "Machico": "310400",
              "Ponta do Sol": "310500", "Porto Moniz": "310600", "Ribeira Brava": "310700", "Santa Cruz": "310800",
              "Santana": "310900", "São Vicente": "311000", "Porto Santo": "320100"},
}


def regionais_cne(eid):
    """Regionais transcritas dos mapas da CNE (formato no próprio ficheiro). Confere linhas, colunas e mandatos."""
    if not REGIONAIS:
        for l in open(os.path.join(ROOT, "scripts", "regionais_cne.txt"), encoding="utf-8"):
            l = l.split("#")[0].strip()
            if l.startswith("@"):
                h, p = l[1:].split("|")
                parties, recs = p.split(), []
                REGIONAIS[h.split()[0]] = recs
            elif l:
                f = l.split()
                assert len(f) == 5 + len(parties), l
                i, v, b, u = map(int, f[1:5])
                r = {"code": "", "n": f[0].replace("_", " "), "i": i, "v": v, "b": b, "u": u, "r": {}, "m": {}, "p": {}}
                for p, c in zip(parties, f[5:]):
                    if c != "-":
                        n, _, m = c.partition("/")
                        r["r"][p] = int(n)
                        if m:
                            r["m"][p] = int(m)
                recs.append(r)
    *circ, total = REGIONAIS[eid]
    soma = sum_recs(circ, "Total")
    for k in ("i", "v", "b", "u", "m"):
        assert soma[k] == total[k], (eid, k, soma[k], total[k])
    assert all(soma["r"].get(p, 0) == n for p, n in total["r"].items()), (eid, soma["r"], total["r"])
    for r in circ:
        dif = r["v"] - r["b"] - r["u"] - sum(r["r"].values())
        assert dif == 0 or (eid, r["n"], dif) == ("ALRAA-2008", "São Miguel", -1), (eid, r["n"], dif)
    tipo = eid[:5]
    out = [{**total, "code": "300000" if tipo == "ALRAM" else "400000", "n": TYPE_NAMES[tipo]}]
    return out + [{**r, "code": CIRCULOS[tipo][r["n"]]} for r in circ if r["n"] != "Compensação"]


def pack(rec, pidx):
    o = {"n": titlecase(rec["n"]), "i": rec["i"]}
    for k in ("v", "b", "u", "mt"):
        if rec.get(k) is not None:
            o[k] = rec[k]
    r = sorted(((pidx[p], v) for p, v in rec["r"].items() if v), key=lambda x: -x[1])
    o["r"] = [list(x) for x in r]
    if rec["m"]:
        o["m"] = [[pidx[p], v] for p, v in rec["m"].items()]
    if rec["p"]:
        o["p"] = [[pidx[p], v] for p, v in rec["p"].items()]
    return o


def score(rec):
    return (len(rec["m"]) > 0) * 2 + (rec.get("v") is not None) + len(rec["r"]) / 1000


def sum_recs(recs, name):
    out = {"code": None, "n": name, "i": 0, "v": 0, "b": 0, "u": 0, "r": {}, "m": {}, "p": {}}
    for r in recs:
        for k in ("i", "v", "b", "u"):
            out[k] += r.get(k) or 0
        for d in ("r", "m", "p"):
            for p, v in r[d].items():
                out[d][p] = out[d].get(p, 0) + v
    return out


def build(eid, tipo, date, files, extra):
    recs = []
    for f in files:
        folder = os.path.join(RAW, "..", "cne") if f.endswith("_ar_quadro_resultados.zip") else RAW
        if not os.path.exists(os.path.join(folder, f)):
            print("  FALTA", f); return None
        recs += load_file(f)
    if extra.get("regional_cne"):
        recs = regionais_cne(eid)
    if extra.get("extra_recs"):
        recs += [dict(r) for r in globals()[extra["extra_recs"]]]
    # troca de siglas mantendo a ordem das colunas: é ela que desempata partidos com os mesmos votos
    rename = {**SAME_PARTY, **extra.get("rename", {})}
    for r in recs:
        for d in ("r", "m", "p"):
            if any(p in rename for p in r[d]):
                out = {}
                for p, v in r[d].items():
                    p = rename.get(p, p)
                    out[p] = out.get(p, 0) + v
                r[d] = out
    levels = {"total": {}, "nacional": {}, "mundo": {}, "pais": {}, "distrito": {}, "concelho": {}, "freguesia": {}}
    for r in recs:
        lvl, key = classify(r["code"])
        if not lvl:
            continue
        cur = levels[lvl].get(key)
        if cur is None or score(r) > score(cur):
            levels[lvl][key] = r
    # Nacional em falta -> somar distritos
    if not levels["nacional"] and levels["distrito"]:
        levels["nacional"]["nacional"] = sum_recs(levels["distrito"].values(), "Território Nacional")
    # sem linha de total global mas com o estrangeiro à parte (AR 1975 a 2005): somar território nacional + estrangeiro
    if tipo == "AR" and not levels["total"] and levels["nacional"] and levels["mundo"]:
        levels["total"]["total"] = sum_recs(list(levels["nacional"].values()) + list(levels["mundo"].values()), "Resultados Globais")
    # ficheiros sem mandatos (Europeias 1999 e 2004): mandatos oficiais nacionais
    if extra.get("seats"):
        tgt = levels["nacional"].get("nacional") or levels["total"].get("total")
        if tgt:
            tgt["m"] = dict(extra["seats"])
    if not levels["distrito"] and levels["concelho"]:
        groups = {}
        for c, r in levels["concelho"].items():
            d = c[:2] + "0000"
            if c[0] == "3": d = "300000"
            if c[0] == "4": d = "400000"
            groups.setdefault(d, []).append(r)
        for d, rs in groups.items():
            levels["distrito"][d] = sum_recs(rs, d)
    # regionais: a região é o "nacional"; nos Açores cada ilha é um círculo, com nível próprio
    levels["ilha"] = {}
    if tipo in ("ALRAM", "ALRAA"):
        reg = "300000" if tipo == "ALRAM" else "400000"
        levels["ilha"] = {c: r for c, r in levels["distrito"].items() if c != reg}
        r = levels["total"].get("total") or levels["distrito"][reg]
        if extra.get("seats"):
            r["m"] = dict(extra["seats"])
        levels["total"] = {}
        levels["nacional"] = {"nacional": r}
        levels["distrito"] = {reg: r}
    parties = {}
    for lvl in levels.values():
        for r in lvl.values():
            for p, v in r["r"].items():
                parties[p] = parties.get(p, 0) + v
    nat = levels["nacional"].get("nacional") or levels["total"].get("total")
    if nat:
        order = sorted(parties, key=lambda p: -(nat["r"].get(p, 0) * 1e6 + parties[p] / 1e6))
    else:
        order = sorted(parties, key=lambda p: -parties[p])
    pidx = {p: k for k, p in enumerate(order)}
    year = int(date[:4])
    name = extra.get("name") or f"{TYPE_NAMES[tipo]} {year}"
    if extra.get("round"):
        name += f" · {extra['round']}.ª volta"
    out = {"id": eid, "type": tipo, "date": date, "year": year, "name": name,
           "parties": order}
    for k in ("round", "body", "note"):
        if k in extra:
            out[k] = extra[k]
    if "body" in extra:
        out["bodyName"] = BODY_NAMES[extra["body"]]
    for k in ("total", "nacional"):
        v = levels[k].get(k)
        if v:
            out[k] = pack(v, pidx)
    for lvl in ("mundo", "pais", "distrito", "concelho"):
        out[lvl] = {c: pack(r, pidx) for c, r in sorted(levels[lvl].items())}
    if levels["ilha"]:
        out["ilha"] = {c: pack(r, pidx) for c, r in sorted(levels["ilha"].items())}
    freg = {c: pack(r, pidx) for c, r in sorted(levels["freguesia"].items())}
    out["hasFreg"] = len(freg) > 0
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, eid + ".json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    if freg:
        with open(os.path.join(OUT, eid + ".freg.json"), "w", encoding="utf-8") as f:
            json.dump(freg, f, ensure_ascii=False, separators=(",", ":"))
    meta = {k: out[k] for k in ("id", "type", "date", "year", "name") }
    for k in ("round", "body", "bodyName", "note"):
        if k in out:
            meta[k] = out[k]
    meta["hasFreg"] = out["hasFreg"]
    meta["counts"] = {lvl: len(out[lvl]) for lvl in ("distrito", "concelho", "pais")}
    meta["counts"]["freguesia"] = len(freg)
    if nat:
        top = sorted(nat["r"].items(), key=lambda x: -x[1])[:3]
        meta["top"] = [[p, v] for p, v in top]
        meta["votantes"] = nat.get("v"); meta["inscritos"] = nat.get("i")
    return meta


def main():
    only = sys.argv[1:]
    index = []
    idx_path = os.path.join(ROOT, "public", "data", "elections.json")
    if only and os.path.exists(idx_path):
        index = [e for e in json.load(open(idx_path, encoding="utf-8")) if e["id"] not in only]
    for eid, tipo, date, files, extra in REG:
        if only and eid not in only:
            continue
        print(eid, files)
        try:
            m = build(eid, tipo, date, files, extra)
        except Exception as e:
            import traceback; traceback.print_exc()
            m = None
        if m:
            index.append(m)
            print("   ", m["counts"], m.get("top"))
    index.sort(key=lambda e: (e["date"], e["id"]))
    with open(idx_path, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
