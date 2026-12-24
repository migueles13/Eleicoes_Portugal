"""Gera public/data/history.json: vencedor por território (nacional, distrito, concelho) em cada eleição,
e public/data/hist_freg/<concelho>.json com o mesmo para cada freguesia (um ficheiro pequeno por concelho,
carregado só quando se escolhe uma freguesia). Os índices das eleições são os de history.json.
Usado no painel 'Evolução' para mostrar a sequência histórica sem carregar todas as eleições."""
import glob, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, "public", "data")


def win(rec, parties):
    if not rec or not rec.get("r"):
        return None
    tot = sum(v for _, v in rec["r"]) or 1
    p, v = rec["r"][0]
    t = round(rec["v"] / rec["i"], 4) if rec.get("v") and rec.get("i") else None
    return [parties[p], round(v / tot, 4), t]


def main():
    idx = json.load(open(os.path.join(D, "elections.json"), encoding="utf-8"))
    out = {"elections": [], "t": {}}
    freg = {}
    for k, e in enumerate(idx):
        el = json.load(open(os.path.join(D, "elections", e["id"] + ".json"), encoding="utf-8"))
        out["elections"].append(e["id"])
        nat = el.get("total") or el.get("nacional")
        cells = {"PT": win(nat, el["parties"])}
        for lvl in ("distrito", "ilha", "concelho"):  # "ilha" só existe nas regionais dos Açores
            for c, r in el.get(lvl, {}).items():
                cells[c] = win(r, el["parties"])
        for c, w in cells.items():
            if w:
                out["t"].setdefault(c, {})[str(k)] = w
        fp = os.path.join(D, "elections", e["id"] + ".freg.json")
        if os.path.exists(fp):
            for c, r in json.load(open(fp, encoding="utf-8")).items():
                w = win(r, el["parties"])
                if w:
                    freg.setdefault(c[:4], {}).setdefault(c, {})[str(k)] = w
    with open(os.path.join(D, "history.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("history.json", len(out["t"]), "territórios")
    hd = os.path.join(D, "hist_freg")
    os.makedirs(hd, exist_ok=True)
    for f in glob.glob(os.path.join(hd, "*.json")):
        os.remove(f)
    for conc, t in freg.items():
        with open(os.path.join(hd, conc + ".json"), "w", encoding="utf-8") as f:
            json.dump({"t": t}, f, ensure_ascii=False, separators=(",", ":"))
    print("hist_freg:", len(freg), "concelhos,", sum(len(t) for t in freg.values()), "freguesias")


if __name__ == "__main__":
    main()
