"""Extrai resultados de eleições anteriores a 1974 (wikitext da Wikipédia em inglês) para
public/data/historico.json. Usa o modelo {{Election results}} e, quando existe, a tabela
'Results by district'. Dados de nível nacional (e distrital em alguns casos)."""
import json, os, re, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = os.path.join(ROOT, "data-raw", "wiki")

PT = {
    "National Union": "União Nacional", "National Union (Portugal)": "União Nacional",
    "Democratic Party": "Partido Democrático", "Portuguese Republican Party": "Partido Republicano Português",
    "Nationalist Republican Party": "Partido Republicano Nacionalista", "Monarchist Cause": "Causa Monárquica",
    "Democratic Leftwing Republican Party": "Partido Republicano da Esquerda Democrática",
    "Union of Economic Interests": "União dos Interesses Económicos", "Portuguese Catholic Centre": "Centro Católico Português",
    "Portuguese Socialist Party": "Partido Socialista Português", "Other parties and independents": "Outros e independentes",
    "Independents": "Independentes", "Independent": "Independente", "Independent politician": "Independente",
    "Democratic Electoral Commission": "CDE — Comissão Democrática Eleitoral", "CDE": "CDE",
    "United Democratic Electoral Commission": "CEUD — Comissão Eleitoral de Unidade Democrática",
    "Monarchist Electoral Commission": "Comissão Eleitoral Monárquica", "Evolutionist Party": "Partido Evolucionista",
    "Republican Union": "União Republicana", "Republican Liberal Party": "Partido Republicano Liberal",
    "National Republican Party": "Partido Nacional Republicano (sidonista)", "Regenerator Party": "Partido Regenerador",
    "Progressive Party": "Partido Progressista", "Republican Reconstitution Party": "Partido Republicano de Reconstituição Nacional",
    "Catholic Party": "Partido Católico", "Popular Liberal Party": "Partido Liberal Popular",
    "Opposition": "Oposição", "Democratic Opposition": "Oposição Democrática", "Regenerator Liberal Party": "Partido Regenerador-Liberal",
    "Nationalist Party": "Partido Nacionalista", "Dissident Progressive Party": "Partido Progressista Dissidente",
    "Invalid/blank votes": "Brancos/nulos",
    "Reconstitution Party": "Partido Republicano de Reconstituição Nacional",
    "People's National Action": "Acção Nacional Popular",
    "National Popular Action": "Acção Nacional Popular",
}
DISTRICT = {
    "Aveiro": "010000", "Beja": "020000", "Braga": "030000", "Bragança": "040000", "Castelo Branco": "050000",
    "Coimbra": "060000", "Évora": "070000", "Faro": "080000", "Guarda": "090000", "Leiria": "100000",
    "Lisbon": "110000", "Lisboa": "110000", "Portalegre": "120000", "Porto": "130000", "Santarém": "140000",
    "Setúbal": "150000", "Viana do Castelo": "160000", "Vila Real": "170000", "Viseu": "180000",
    "Madeira": "300000", "Funchal": "300000", "Azores": "400000", "Açores": "400000",
    "Angra do Heroísmo": "400000", "Horta": "400000", "Ponta Delgada": "400000",
}


def unlink(s):
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"\{\{efn.*?\}\}", "", s, flags=re.S)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\(\s*[\d.,]*\s*pp\s*\)", "", s)
    return s.replace("'''", "").replace("''", "").strip()


def num(s):
    s = re.sub(r"[^\d]", "", unlink(s or ""))
    return int(s) if s else None


def election_results(text):
    m = re.search(r"\{\{Election results(.*?)\n\}\}", text, flags=re.S)
    if not m:
        return None
    body = m.group(1)
    fields = {}
    for part in re.split(r"\n?\|(?![^\[]*\]\])", body):
        if "=" in part:
            k, v = part.split("=", 1)
            fields[k.strip()] = v.strip()
    rows = []
    for i in range(1, 40):
        name = fields.get(f"cand{i}") or fields.get(f"party{i}")
        if not name:
            continue
        party = unlink(fields.get(f"party{i}", "")) if fields.get(f"cand{i}") else ""
        nm = unlink(name)
        rows.append({"name": PT.get(nm, nm), "party": PT.get(party, party), "votes": num(fields.get(f"votes{i}")), "seats": num(fields.get(f"seats{i}"))})
    return {"rows": rows, "electorate": num(fields.get("electorate")), "invalid": num(fields.get("invalid"))}


def infobox(text):
    g = lambda k: (re.search(rf"^\|\s*{k}\s*=(.*)$", text, flags=re.M) or [None, ""])[1]
    return {"date": unlink(g("election_date")), "turnout": unlink(g("turnout")), "seats": unlink(g("seats_for_election"))}


def districts(text, ncand):
    m = re.search(r"===\s*Results by district\s*===(.*?)\n\|\}", text, flags=re.S)
    if not m:
        return None
    out = {}
    for row in m.group(1).split("|-"):
        mm = re.search(r"\|align=left\|\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", row)
        if not mm:
            continue
        code = DISTRICT.get(mm.group(1).strip())
        if not code:
            continue
        cells = [c for c in row.split("\n") if c.startswith("|") and "align=left" not in c]
        nums = [num(c.split("|")[-1]) for c in cells if "%" not in c.split("|")[-1]]
        nums = [n for n in nums if n is not None][:ncand]
        prev = out.get(code)
        if prev:  # agregar distritos das ilhas
            nums = [a + b for a, b in zip(prev, nums)]
        out[code] = nums
    return out or None


MONTHS = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], 1)}


def iso_date(s):
    m = re.search(r"(\d{1,2}) (\w+) (\d{4})", s)
    if m and m.group(2) in MONTHS:
        return f"{m.group(3)}-{MONTHS[m.group(2)]:02d}-{int(m.group(1)):02d}"
    m = re.search(r"(\d{4})", s)
    return f"{m.group(1)}-01-01" if m else None


def regime(year):
    if year < 1910: return "Monarquia Constitucional"
    if year < 1926: return "Primeira República"
    return "Ditadura Nacional / Estado Novo"


def main():
    out = []
    for f in sorted(glob.glob(os.path.join(W, "en_*.txt"))):
        title = os.path.basename(f)[3:-4].replace("_", " ")
        m = re.match(r"(\d{4}) Portuguese (presidential|legislative|Constituent Assembly)", title)
        if not m:
            continue
        year = int(m.group(1))
        if year >= 1974:
            continue
        text = open(f, encoding="utf-8").read()
        er = election_results(text)
        ib = infobox(text)
        if not er or not er["rows"]:
            print("sem resultados", title); continue
        kind = "PR" if m.group(2) == "presidential" else "AR"
        rows = er["rows"]
        tv = sum(r["votes"] or 0 for r in rows)
        for r in rows:
            r["pct"] = round(r["votes"] / tv, 4) if tv and r["votes"] else None
        d = districts(text, len(rows))
        e = {
            "id": f"H-{kind}-{year}", "type": kind, "year": year, "date": iso_date(ib["date"]) or f"{year}-01-01",
            "name": ("Presidenciais " if kind == "PR" else "Legislativas ") + str(year), "regime": regime(year),
            "rows": rows, "turnout": ib["turnout"] or None, "electorate": er["electorate"],
            "source": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"),
        }
        if d:
            e["districts"] = d
        out.append(e)
        print(title, len(rows), "distritos" if d else "")
    out.sort(key=lambda e: e["date"])
    json.dump(out, open(os.path.join(ROOT, "public", "data", "historico.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
