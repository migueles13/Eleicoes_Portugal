"""Eurodeputados portugueses eleitos em cada eleição europeia (API de dados abertos do PE).

Escreve public/data/deputados/<PE-AAAA>.json no mesmo formato dos deputados da AR.
"Eleito" = começou o mandato (MEMBER_PARLIAMENT, a representar Portugal) até 75 dias
depois da eleição; corta-se pelo número de lugares de Portugal, pela ordem de entrada.
Cache das respostas em data-raw/ep/ (retomável).
"""
import datetime as dt
import glob, json, os, sys, time, urllib.request

UA = "AtlasEleitoral/0.1 (educational project)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "data-raw", "ep")
ELS = os.path.join(ROOT, "public", "data", "elections")
OUT = os.path.join(ROOT, "public", "data", "deputados")
API = "https://data.europarl.europa.eu/api/v2"

# eleição -> legislatura do PE e lugares de Portugal
TERMS = {"PE-1987": (2, 24), "PE-1989": (3, 24), "PE-1994": (4, 25), "PE-1999": (5, 25), "PE-2004": (6, 24),
         "PE-2009": (7, 22), "PE-2014": (8, 21), "PE-2019": (9, 21), "PE-2024": (10, 21)}
# siglas do PE -> siglas usadas no resto da aplicação
PARTY = {"PPD/PSD": "PSD", "PSD": "PSD", "PS": "PS", "CDS-PP": "CDS-PP", "CDS": "CDS", "PCP": "PCP", "PEV": "PEV",
         "BE": "BE", "B.E.": "BE", "CH": "CH", "Chega": "CH", "IL": "IL", "L": "L", "LIVRE": "L", "PAN": "PAN",
         "MPT": "MPT", "PRD": "PRD", "PSN": "PSN", "CDU": "PCP", "CDU-PCP": "PCP", "Verdes": "PEV", "PP": "CDS-PP",
         "B.E. (Ind.)": "BE", "Ind.": "Independente", "AD": "AD",
         "Coligaçao Força Portugal": "PPD/PSD.CDS-PP", "Coligação Força Portugal": "PPD/PSD.CDS-PP"}


def get(path: str, name: str):
    f = os.path.join(CACHE, name)
    if os.path.exists(f):
        return json.load(open(f, encoding="utf8"))
    url = f"{API}/{path}{'&' if '?' in path else '?'}format=application%2Fld%2Bjson"
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.load(r)
            break
        except Exception as e:
            print("  erro", path, e, file=sys.stderr)
            time.sleep(10 * (attempt + 1))
    else:
        raise SystemExit("falhou " + path)
    json.dump(data, open(f, "w", encoding="utf8"), ensure_ascii=False)
    time.sleep(0.5)
    return data


def d(s):
    return dt.date.fromisoformat(s[:10]) if s else None


WINDOW = 75


def main():
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    bodies = {}

    def body(org: str) -> str:
        oid = org.split("/")[-1]
        if oid not in bodies:
            b = get(f"corporate-bodies/{oid}", f"body_{oid}.json")["data"][0]
            bodies[oid] = b.get("label") or (b.get("altLabel") or {}).get("pt") or ""
        return bodies[oid]

    for path in sorted(glob.glob(os.path.join(ELS, "PE-*.json"))):
        if ".freg." in path:
            continue
        e = json.load(open(path, encoding="utf8"))
        if e["id"] not in TERMS:
            continue
        term, seats = TERMS[e["id"]]
        edate = d(e["date"])
        lst = get(f"meps?parliamentary-term={term}&country-of-representation=PT&offset=0&limit=200", f"term{term}.json")["data"]
        cand = []
        for m in lst:
            pid = m["identifier"]
            det = get(f"meps/{pid}", f"mep_{pid}.json")["data"][0]
            mems = det.get("hasMembership") or []
            # em funções 60 dias depois da eleição, tendo entrado até 75 dias depois dela
            # (em 1987 os eurodeputados nomeados em 1986 e reeleitos têm o mandato a começar antes)
            chk = edate + dt.timedelta(days=60)
            periods = [(d(x["memberDuring"].get("startDate")), d(x["memberDuring"].get("endDate"))) for x in mems
                       if x.get("role") == "def/ep-roles/MEMBER_PARLIAMENT" and x.get("organization") == f"org/ep-{term}"
                       and any(r.endswith("/PRT") for r in x.get("represents") or [])]
            ok = [p0 for p0, p1 in periods if p0 and p0 <= edate + dt.timedelta(days=WINDOW) and (not p1 or p1 >= (chk if WINDOW <= 75 else min(chk, p0 + dt.timedelta(days=30))))]
            if not ok:
                continue
            start = max(min(ok), edate)
            # partido nacional em vigor no início do mandato
            nat = [x for x in mems if x.get("membershipClassification") == "def/ep-entities/NATIONAL_POLITICAL_GROUP"]
            nat.sort(key=lambda x: x["memberDuring"].get("startDate") or "")
            cur = None
            for x in nat:
                s0, s1 = d(x["memberDuring"].get("startDate")), d(x["memberDuring"].get("endDate"))
                if s0 and s0 <= start + dt.timedelta(days=5) and (not s1 or s1 >= start):
                    cur = x
            cur = cur or (nat[0] if nat else None)
            sig = body(cur["organization"]) if cur else ""
            fam = det.get("familyName", "")
            if fam.isupper():  # alguns apelidos vêm em maiúsculas
                fam = " ".join(w.lower() if w.lower() in ("de", "da", "do", "dos", "das", "e") else w.capitalize() for w in fam.split())
            name = f"{det.get('givenName', '')} {fam}".strip() or m["label"]
            cand.append({"id": int(pid), "n": name, "g": PARTY.get(sig, sig), "start": start})
        cand.sort(key=lambda c: (c["start"], c["n"]))
        if len(cand) < seats and WINDOW < 200:
            continue  # tentado de novo com janela maior (ver main)
        eleitos = cand[:seats]
        print(e["id"], f"termo {term}:", len(eleitos), "/", seats, "eleitos", f"({len(cand)} candidatos na janela)")
        out = {
            "election": e["id"], "leg": f"{term}.ª legislatura do Parlamento Europeu", "legAntiga": str(term),
            "inicio": min((c["start"] for c in eleitos), default=edate).isoformat(), "kind": "PE",
            "circulos": {"PT": "Portugal"},
            "deps": [[c["id"], c["n"], "", "PT", c["g"], 0] for c in eleitos],
        }
        with open(os.path.join(OUT, e["id"] + ".json"), "w", encoding="utf8") as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
    # anos com lugares em falta: janela maior (quem tomou posse mais tarde)
    WINDOW = 200
    done = set()
    for f in glob.glob(os.path.join(OUT, "PE-*.json")):
        done.add(os.path.basename(f)[:-5])
    TERMS = {k: v for k, v in TERMS.items() if k not in done}
    main()
