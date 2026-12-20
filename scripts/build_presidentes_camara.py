"""Presidentes de câmara eleitos (autárquicas 2017, 2021 e 2025).

O presidente da câmara é o primeiro candidato da lista mais votada. Cruza o
partido vencedor de cada concelho (resultados oficiais, já em public/data) com as
listas de candidatos a presidente da Wikipédia PT:
  "Lista de candidatos a Presidente da Câmara Municipal nas eleições autárquicas
   portuguesas de <ano>" (2017 está dividida em duas páginas).

A coluna "presidente em funções" da lista seguinte serve de confirmação e de
recurso quando o partido não se consegue emparelhar.

Saída: public/data/autarcas/AL-<ano>.json  {código do concelho: [nome, artigo|null, lista]}
2013 vem da coluna "presidente cessante" da lista de 2017 (o primeiro nome = o eleito).
Depois corra scripts/fetch_fotos_autarcas.py para as fotografias.
"""
import json, os, re, sys, unicodedata, urllib.parse, urllib.request

UA = "AtlasEleitoral/0.1 (educational project)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data-raw", "wiki", "al")
OUT = os.path.join(ROOT, "public", "data", "autarcas")
BASE = "Lista de candidatos a Presidente da Câmara Municipal nas eleições autárquicas portuguesas de "
PAGES = {
    2017: [BASE + "2017 - Aveiro a Leiria", BASE + "2017 - Lisboa a Madeira"],
    2021: [BASE + "2021"],
    2025: [BASE + "2025"],
}


ALIAS = {"praia da vitoria": "vila da praia da vitoria"}


def fold(s):
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return ALIAS.get(s, s)


def fetch(title):
    f = os.path.join(RAW, re.sub(r"[^\w]+", "_", fold(title)) + ".txt")
    if not os.path.exists(f):
        q = urllib.parse.urlencode({"action": "parse", "page": title, "prop": "wikitext", "format": "json", "formatversion": 2, "redirects": 1})
        req = urllib.request.Request("https://pt.wikipedia.org/w/api.php?" + q, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as r:
            txt = json.load(r)["parse"]["wikitext"]
        os.makedirs(RAW, exist_ok=True)
        open(f, "w", encoding="utf8").write(txt)
    return expand_bandmun(open(f, encoding="utf8").read())


def clean(s):
    s = re.sub(r"<ref[^>]*/>", "", s)
    s = re.sub(r"<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<ref.*", "", s)  # referência que continua noutra linha
    s = re.sub(r"\{\{[Nn]ota[^{}]*\}\}", "", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"'''?", "", s)
    s = re.sub(r"<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    return s


BANDMUN = {}


def expand_bandmun(text):
    """{{bandMun|ABT}} -> [[Abrantes]] (expande a predefinição na Wikipédia, com cache)."""
    codes = sorted(set(re.findall(r"\{\{[Bb]andMun\|(\w+)\}\}", text)) - set(BANDMUN))
    cache = os.path.join(RAW, "bandmun.json")
    if os.path.exists(cache):
        BANDMUN.update(json.load(open(cache, encoding="utf8")))
        codes = [c for c in codes if c not in BANDMUN]
    for i in range(0, len(codes), 50):
        chunk = codes[i:i + 50]
        src = "\n".join(f"@@{c}@@{{{{bandMun|{c}}}}}" for c in chunk)
        q = urllib.parse.urlencode({"action": "expandtemplates", "text": src, "prop": "wikitext", "format": "json", "formatversion": 2})
        req = urllib.request.Request("https://pt.wikipedia.org/w/api.php", data=q.encode(), headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as r:
            out = json.load(r)["expandtemplates"]["wikitext"]
        for c, body in re.findall(r"@@(\w+)@@(.*)", out):
            links = re.findall(r"\[\[([^\]|]+)(?:\|([^\]]*))?\]\]", body)
            links = [l for l in links if not l[0].lower().startswith(("ficheiro:", "file:", "imagem:"))]
            if links:
                BANDMUN[c] = links[-1][1] or links[-1][0]
        json.dump(BANDMUN, open(cache, "w", encoding="utf8"), ensure_ascii=False)
    return re.sub(r"\{\{[Bb]andMun\|(\w+)\}\}", lambda m: f"[[{BANDMUN.get(m.group(1), m.group(1))}]]", text)


def link_target(s):
    m = re.search(r"\[\[([^\]|]+)", s)
    return m.group(1).strip() if m else None


def unlink(s):
    s = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", s)
    return re.sub(r"\[\[([^\]]*)\]\]", r"\1", s).strip()


def pkey(s):
    """Partido/coligação -> conjunto de siglas comparável com o SGMAI."""
    s = unlink(clean(s)).upper().replace("–", "-").replace("—", "-")
    s = s.replace("B.E.", "BE").replace("R.I.R.", "RIR").replace("U.C.", "UC")
    s = re.sub(r"\s+", "", s)
    s = s.replace("PCP-PEV", "CDU")
    s = re.sub(r"\bCDS(?!-)", "CDS-PP", s)
    return frozenset(x for x in re.split(r"[./+]", s) if x)


def table_rows(text):
    """-> [(secção, [células em bruto])] de todas as tabelas wiki."""
    out, sec, row, intable = [], "", None, False
    for raw in text.split("\n"):
        line = raw.rstrip()
        h = re.match(r"^=+\s*(.*?)\s*=+$", line.strip())
        if h and not intable:
            sec = h.group(1)
            continue
        if line.startswith("{|"):
            intable, row = True, []
            continue
        if not intable:
            continue
        if line.startswith("|}") or line.startswith("|-"):
            if row:
                out.append((sec, row))
            row = [] if line.startswith("|-") else None
            intable = not line.startswith("|}")
            continue
        if line.startswith("!") or line.startswith("|+"):
            row = []
            continue
        if row is None:
            continue
        if line.startswith("|"):
            for c in line[1:].split("||"):
                row.append(c)
        elif row:
            row[-1] += "\n" + line
    return out


def strip_attr(c):
    m = re.match(r'^\s*((?:rowspan|colspan|bgcolor|style|align|class)\s*=(?:\{\{[^{}]*\}\}|[^|\[{])*?)\|(.*)$', c, re.S)
    return (m.group(1), m.group(2)) if m else ("", c)


def parse(text):
    """-> [{sec, mun, inc, cands:[(partido, nome, link)]}]"""
    rows, cur = [], None
    for sec, cs in table_rows(text):
        cs = [strip_attr(c) for c in cs]
        ci = next((i for i, (a, _) in enumerate(cs) if "bgcolor" in a), None)
        if ci is not None and ci >= 1:
            cur = {"sec": sec, "mun": unlink(clean(cs[ci - 1][1])), "inc": None, "cands": []}
            rows.append(cur)
            rest = [c for _, c in cs[ci + 1:]]
            if rest:
                cur["inc"] = clean(rest[0]).strip()
                rest = rest[1:]
        elif cur is not None:
            rest = [c for _, c in cs]
        else:
            continue
        rest = [clean(c).strip() for c in rest]
        rest = [c for c in rest if c]
        if len(rest) == 1:
            # formato 2017: "Nome (PARTIDO)" numa só célula, vários por célula
            for cell in rest:
                for nm, pt in re.findall(r"((?:\[\[[^\]]+\]\]|[^()\n\[\]])+?)\s*\(([^()]+)\)", cell):
                    cur["cands"].append((pkey(pt), unlink(nm).strip(" ,;"), link_target(nm)))
        elif len(rest) >= 2:
            cur["cands"].append((pkey(rest[0]), unlink(rest[1]), link_target(rest[1])))
    return rows


def sec_prefix(sec):
    s = fold(sec)
    if "madeira" in s:
        return "3"
    if "acores" in s:
        return "4"
    return None


def first_inc(s):
    """Primeira pessoa da coluna "presidente em funções" (o eleito no início do mandato)."""
    line = (s or "").strip().split("\n")[0]
    line = re.sub(r"\s*\((?:\d{4}|[^()]*\d{4}[^()]*)\)", "", line)  # (2021–2024)
    m = re.match(r"^(.*?)\s*\(([^()]+)\)\s*$", line)
    name, party = (m.group(1), m.group(2)) if m else (line, None)
    if not party:  # partido noutra linha: "Nome<br />(PS)"
        m2 = re.search(r"\(([^()\d]+)\)\s*$", s or "")
        party = m2.group(1) if m2 else None
    return unlink(name).strip(), link_target(name), party


def same_person(a, b):
    ta, tb = fold(a).split(), fold(b).split()
    return bool(ta and tb) and (ta == tb or (ta[0] == tb[0] and ta[-1] == tb[-1]) or set(ta) <= set(tb) or set(tb) <= set(ta))


WEAK = set()
KNOWN = {"CDC", "PPV", "PPV/CDC", "PNR", "C", "MPH", "PH", "LIVRE", "NOS", "JPP", "PS", "PPD", "PSD", "CDS-PP", "CDU", "BE", "CH", "IL", "PAN", "L", "MPT", "PPM", "A", "RIR", "JPP", "NC",
         "PTP", "ADN", "E", "VP", "PDR", "MAS", "PCTP", "MRPP", "R", "PURP", "PNR", "PEV", "PCP", "MPH", "P.H.", "ND"}


DISTRITOS = {}
# erros conhecidos nas páginas da Wikipédia: (secção, concelho escrito) -> concelho certo
FIX = {("distrito de viana do castelo", "vale de cambra"): "Valença"}
# ligações da Wikipédia para um homónimo (outra pessoa)
BAD_LINK = {"Pedro Machado"}


def load_el(y):
    el = json.load(open(os.path.join(ROOT, "public", "data", "elections", f"AL-{y}-CM.json"), encoding="utf8"))
    by_name = {}
    for code, v in el["concelho"].items():
        by_name.setdefault(fold(v["n"]), []).append(code)
    for code, v in el["distrito"].items():
        if code[:2] not in ("30", "40"):
            DISTRITOS.setdefault(fold(v["n"]), code[:2])
    return el, by_name


def locate(r, by_name):
    n = re.sub(r"\s*\(.*\)$", "", r["mun"])
    if fold(n) not in by_name:
        n = re.sub(r"\s+(dos Açores|da Madeira|do Pico)$", "", n)
    w = n.split()
    if len(w) % 2 == 0 and w[: len(w) // 2] == w[len(w) // 2:]:  # "Praia da Vitória Praia da Vitória"
        n = " ".join(w[: len(w) // 2])
    n = FIX.get((fold(r["sec"]), fold(n)), n)
    codes = by_name.get(fold(n), [])
    dcode = DISTRITOS.get(fold(re.sub(r"^(Distrito d[eo]s?|Região Autónoma d[aeo]s?)\s+", "", r["sec"])))
    if dcode:
        codes = [c for c in codes if c.startswith(dcode)]
    if len(codes) > 1:
        pre = sec_prefix(r["sec"])
        codes = [c for c in codes if (c[0] == pre if pre else c[0] not in "34")]
    return codes[0] if len(codes) == 1 else None


def winner_key(el, code):
    v = el["concelho"][code]
    return el["parties"][v["p"][0][0] if v.get("p") else v["r"][0][0]]


def main():
    os.makedirs(OUT, exist_ok=True)
    parsed = {y: [r for t in ts for r in parse(fetch(t))] for y, ts in PAGES.items()}
    years = sorted(PAGES)
    allyears = [years[0] - 4] + years  # 2013: pela coluna "presidente cessante" de 2017
    res = {}
    for y in years:
        el, by_name = load_el(y)
        out = {}
        for r in parsed[y]:
            code = locate(r, by_name)
            if not code:
                continue
            win = winner_key(el, code)
            wk = pkey(win)
            cands = r["cands"]
            hit = [c for c in cands if c[0] == wk]
            if not hit:  # coligações com siglas em ordem/forma diferente
                best = max(cands, key=lambda c: len(c[0] & wk) / max(1, len(c[0] | wk)), default=None)
                if best and best[0] & wk and len(best[0] & wk) / len(best[0] | wk) >= 0.5:
                    hit = [best]
            weak = False
            if not hit and not (wk & KNOWN):  # grupo de cidadãos com outra sigla
                gce = [c for c in cands if c[0] & {"IND", "GCE", "INDEPENDENTE", "INDEPENDENTES"}] or [c for c in cands if not (c[0] & KNOWN)]
                if len(gce) == 1:
                    hit, weak = gce, True
            if hit:
                out[code] = [hit[0][1], hit[0][2]]
                if weak:
                    WEAK.add((y, code))
        res[y] = out

    # "presidente em funções" na lista seguinte: confirma, completa e dá o ano anterior
    for i, y in enumerate(allyears[:-1]):
        nxt = allyears[i + 1]
        el, by_name = load_el(nxt)
        elp, _ = load_el(y)
        out = res.setdefault(y, {})
        agree = differ = filled = 0
        for r in parsed[nxt]:
            code = locate(r, by_name)
            if not code or not r["inc"] or code not in elp["concelho"]:
                continue
            name, link, party = first_inc(r["inc"])
            if not name:
                continue
            if code in out:
                if same_person(out[code][0], name):
                    agree += 1
                    out[code][1] = out[code][1] or link
                elif (y, code) in WEAK:  # escolha incerta: vale o presidente em funções
                    out[code] = [name, link]
                    filled += 1
                else:
                    differ += 1
                continue
            out[code] = [name, link]
            filled += 1
        print(f"{y}: lista de {nxt} confirma {agree}, difere {differ} (substituições), completa {filled}")

    for y in allyears:
        el, _ = load_el(y)
        out = res[y]
        for c, v in out.items():
            if v[1] in BAD_LINK:
                v[1] = None
            del v[2:]
            v.append(winner_key(el, c))  # [nome, artigo, lista vencedora]
        json.dump({"year": y, "pres": out}, open(os.path.join(OUT, f"AL-{y}.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
        miss = [f"{v['n']} ({winner_key(el, c)})" for c, v in el["concelho"].items() if c not in out]
        print(f"{y}: {len(out)}/{len(el['concelho'])} presidentes; em falta: {miss}")


if __name__ == "__main__":
    main()
