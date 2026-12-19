"""Gera public/data/history.json: vencedor por território (nacional, distrito, concelho) em cada eleição.
Usado no painel 'Evolução' para mostrar a sequência histórica sem carregar todas as eleições."""
import json, os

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
    for k, e in enumerate(idx):
        el = json.load(open(os.path.join(D, "elections", e["id"] + ".json"), encoding="utf-8"))
        out["elections"].append(e["id"])
        nat = el.get("total") or el.get("nacional")
        cells = {"PT": win(nat, el["parties"])}
        for lvl in ("distrito", "concelho"):
            for c, r in el[lvl].items():
                cells[c] = win(r, el["parties"])
        for c, w in cells.items():
            if w:
                out["t"].setdefault(c, {})[str(k)] = w
    with open(os.path.join(D, "history.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("history.json", len(out["t"]), "territórios")


if __name__ == "__main__":
    main()
