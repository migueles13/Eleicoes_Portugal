"""Deputados eleitos em cada eleição legislativa (dados abertos do Parlamento).

Lê data-raw/parl/InformacaoBase*_json.txt (scripts/fetch_parlamento.py) e escreve
public/data/deputados/<AR-AAAA>.json.

"Eleito" = deputado com uma situação de efetivo (ou suspenso/impedido/renúncia, que
pressupõem eleição) a começar nos dias à volta do início da legislatura. Os suplentes
e substitutos temporários ficam de fora. Em cada círculo corta-se pelo número oficial
de mandatos dos resultados da SGMAI (nas legislaturas antigas o Parlamento regista
como "Efetivo" também quem entrou logo a seguir).
"""
import datetime as dt
import glob, json, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data-raw", "parl")
ELS = os.path.join(ROOT, "public", "data", "elections")
OUT = os.path.join(ROOT, "public", "data", "deputados")

# situação -> estado mostrado (0 em funções, 1 suspenso p.ex. no Governo, 2 não chegou a exercer / saiu)
ELECTED = {"Efetivo": 0, "Suspenso(Eleito)": 1, "Renunciou": 2, "Desistência": 2}  # "Impedido" seguido de "Suplente" não é eleito

CIRC = {
    "AVEIRO": "010000", "BEJA": "020000", "BRAGA": "030000", "BRAGANCA": "040000", "CASTELO BRANCO": "050000",
    "COIMBRA": "060000", "EVORA": "070000", "FARO": "080000", "GUARDA": "090000", "LEIRIA": "100000",
    "LISBOA": "110000", "PORTALEGRE": "120000", "PORTO": "130000", "SANTAREM": "140000", "SETUBAL": "150000",
    "VIANA DO CASTELO": "160000", "VILA REAL": "170000", "VISEU": "180000",
    "MADEIRA": "300000", "FUNCHAL": "300000",
    "ACORES": "400000", "ANGRA DO HEROISMO": "400000", "HORTA": "400000", "PONTA DELGADA": "400000",
    "EMIGRACAO": "600000", "EUROPA": "800000", "FORA DA EUROPA": "900000",
}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", s.upper()).strip()


def d(s):
    return dt.date.fromisoformat(s[:10]) if s else None


def seats_by_circle(e: dict) -> dict:
    out = {}
    for src in ("distrito", "mundo"):
        for code, r in (e.get(src) or {}).items():
            n = sum(x[1] for x in r.get("m") or [])
            if n:
                out[code] = n
    # "Estrangeiro" (600000) é a soma de Europa + Fora da Europa
    if "800000" in out or "900000" in out:
        out.pop("600000", None)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    legs = []
    for f in glob.glob(os.path.join(RAW, "InformacaoBase*_json.txt")):
        j = json.load(open(f, encoding="utf-8-sig"))
        det = j["DetalheLegislatura"]
        legs.append({"ini": d(det["dtini"]), "fim": d(det.get("dtfim")), "sigla": det["sigla"], "antiga": det.get("siglaAntiga") or det["sigla"], "j": j})
    legs.sort(key=lambda x: x["ini"])

    report = []
    for path in sorted(glob.glob(os.path.join(ELS, "AR-*.json"))):
        if ".freg." in path:
            continue
        e = json.load(open(path, encoding="utf8"))
        edate = d(e["date"])
        leg = next((l for l in legs if l["ini"] > edate), None)
        if not leg or (leg["ini"] - edate).days > 150:
            report.append(f"{e['id']}: sem legislatura")
            continue
        ini = leg["ini"]
        cand = {}
        for dep in leg["j"]["Deputados"]:
            best = None
            for s in dep.get("DepSituacao") or []:
                st = ELECTED.get(s.get("sioDes"))
                start = d(s.get("sioDtInicio"))
                # janela larga (até 30 dias depois); o corte por mandatos fica com os primeiros
                if st is None or not start or not (-15 <= (start - ini).days <= 30):
                    continue
                if best is None or (start, st) < best:
                    best = (start, st)
            if not best:
                continue
            gps = sorted(dep.get("DepGP") or [], key=lambda g: g.get("gpDtInicio") or "")
            gp = next((g for g in gps if d(g.get("gpDtInicio")) and d(g["gpDtInicio"]) <= ini + dt.timedelta(days=3) and (not g.get("gpDtFim") or d(g["gpDtFim"]) >= ini)), gps[0] if gps else None)
            circ_name = dep.get("DepCPDes") or ""
            code = CIRC.get(norm(circ_name), "700000")
            cid = int(dep["DepCadId"])
            prev = cand.get(cid)
            if prev and prev["k"] <= best:
                continue
            cand[cid] = {"k": best, "id": cid, "n": dep.get("DepNomeParlamentar") or dep.get("DepNomeCompleto"),
                         "f": dep.get("DepNomeCompleto") or "", "c": code, "cn": circ_name, "g": (gp or {}).get("gpSigla") or "", "s": best[1]}

        cap = seats_by_circle(e)
        # círculos da emigração: 2 + 2 desde 1976 (quando a fonte não traz mandatos)
        if cap and e["date"] >= "1976":
            cap.setdefault("800000", 2)
            cap.setdefault("900000", 2)
        if not cap:
            # sem mandatos na fonte: só a janela estrita, e sem quem não chegou a exercer
            cand = {k: c for k, c in cand.items() if (c["k"][0] - ini).days <= 3 and c["s"] != 2}
        by_c = {}
        for c in cand.values():
            by_c.setdefault(c["c"], []).append(c)
        deps, notes = [], []
        for code, lst in sorted(by_c.items()):
            lst.sort(key=lambda c: (c["k"][0], c["k"][1], c["n"]))
            n = cap.get(code)
            if n and len(lst) > n:
                lst = lst[:n]
            if n and len(lst) != n:
                notes.append(f"{code} {len(lst)}/{n}")
            deps += lst
        total = sum(cap.values()) if cap else None
        report.append(f"{e['id']} -> {leg['antiga']}: {len(deps)} deputados (oficial {total}) {' '.join(notes)}")
        circs = {}
        for c in deps:
            circs.setdefault(c["c"], c["cn"])
        out = {
            "election": e["id"], "leg": leg["sigla"], "legAntiga": leg["antiga"], "inicio": ini.isoformat(),
            "circulos": circs,
            "deps": [[c["id"], c["n"], c["f"], c["c"], c["g"], c["s"]] for c in sorted(deps, key=lambda c: (c["c"], c["g"], c["n"]))],
        }
        with open(os.path.join(OUT, e["id"] + ".json"), "w", encoding="utf8") as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print("\n".join(report))


if __name__ == "__main__":
    main()
