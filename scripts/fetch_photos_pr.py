"""Fotos dos candidatos presidenciais (Wikipédia PT / Wikimedia Commons).

Só usa imagens da Commons com licença livre; guarda miniaturas em public/img/pr/
e os créditos (autor, licença, origem) em public/data/photos_pr.json.
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request

UA = "AtlasEleitoral/0.1 (educational project)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_IMG = os.path.join(ROOT, "public", "img", "pr")
OUT_JSON = os.path.join(ROOT, "public", "data", "photos_pr.json")

# chave normalizada do nome no boletim -> artigo da Wikipédia PT
TITLES = {
    "RAMALHO EANES": "António Ramalho Eanes",
    "OTELO SARAIVA DE CARVALHO": "Otelo Saraiva de Carvalho",
    "PINHEIRO DE AZEVEDO": "José Baptista Pinheiro de Azevedo",
    "OCTAVIO PATO": "Octávio Pato",
    "SOARES CARNEIRO": "António Soares Carneiro",
    "GALVAO MELO": "Carlos Galvão de Melo",
    "PIRES VELOSO": "António Pires Veloso",
    "ANTONIO AIRES RODRIGUES": "Aires Rodrigues",
    "FREITAS DO AMARAL": "Diogo Freitas do Amaral",
    "MARIO SOARES": "Mário Soares",
    "SALGADO ZENHA": "Francisco Salgado Zenha",
    "LURDES PINTASILGO": "Maria de Lourdes Pintasilgo",
    "BASILIO HORTA": "Basílio Horta",
    "CARLOS CARVALHAS": "Carlos Carvalhas",
    "CARLOS MARQUES": "Carlos Marques (político)",
    "JORGE SAMPAIO": "Jorge Sampaio",
    "CAVACO SILVA": "Aníbal Cavaco Silva",
    "FERREIRA DO AMARAL": "Joaquim Ferreira do Amaral",
    "ANTONIO ABREU": "António Abreu",
    "FERNANDO ROSAS": "Fernando Rosas",
    "GARCIA PEREIRA": "António Garcia Pereira",
    "MANUEL ALEGRE": "Manuel Alegre",
    "JERONIMO SOUSA": "Jerónimo de Sousa",
    "FRANCISCO LOUCA": "Francisco Louçã",
    "FERNANDO NOBRE": "Fernando Nobre",
    "FRANCISCO LOPES": "Francisco Lopes (político)",
    "JOSE COELHO": "José Manuel Coelho",
    "DEFENSOR MOURA": "Defensor Moura",
    "MARCELO REBELO DE SOUSA": "Marcelo Rebelo de Sousa",
    "SAMPAIO DA NOVOA": "António Sampaio da Nóvoa",
    "MARISA MATIAS": "Marisa Matias",
    "MARIA DE BELEM": "Maria de Belém Roseira",
    "EDGAR SILVA": "Edgar Silva",
    "VITORINO SILVA": "Vitorino Silva",
    "PAULO DE MORAIS": "Paulo de Morais",
    "HENRIQUE NETO": "Henrique Neto",
    "JORGE SEQUEIRA": "Jorge Sequeira",
    "CANDIDO FERREIRA": "Cândido Ferreira",
    "ANA GOMES": "Ana Gomes",
    "ANDRE VENTURA": "André Ventura",
    "JOAO FERREIRA": "João Ferreira (político)",
    "TIAGO MAYAN GONCALVES": "Tiago Mayan Gonçalves",
    "ANTONIO JOSE SEGURO": "António José Seguro",
    "JOAO COTRIM DE FIGUEIREDO": "João Cotrim Figueiredo",
    "HENRIQUE GOUVEIA E MELO": "Henrique Gouveia e Melo",
    "LUIS MARQUES MENDES": "Luís Marques Mendes",
    "CATARINA MARTINS": "Catarina Martins",
    "ANTONIO FILIPE": "António Filipe",
    "MANUEL JOAO VIEIRA": "Manuel João Vieira",
    "JORGE PINTO": "Jorge Pinto (político)",
    "ANDRE PESTANA DA SILVA": "André Pestana",
    "HUMBERTO CORREIA": "Humberto Correia",
}


# imagens verificadas à mão que não servem (boletim, escultura, fotos de grupo)
EXCLUDE = {"VITORINO SILVA", "SALGADO ZENHA", "FERREIRA DO AMARAL", "GALVAO MELO", "DEFENSOR MOURA", "OCTAVIO PATO"}


def key(s: str) -> str:
    s = unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", s.upper()).strip()


def api(params: dict, host="pt.wikipedia.org") -> dict:
    params = {**params, "format": "json", "formatversion": "2"}
    url = f"https://{host}/w/api.php?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:  # 429 / rede
            print("  erro", e, "- a aguardar", file=sys.stderr)
            time.sleep(15 * (attempt + 1))
    raise SystemExit("API indisponível")


def strip_html(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s or "").strip()


def main():
    os.makedirs(OUT_IMG, exist_ok=True)
    titles = list(TITLES.values())
    page_img = {}
    for i in range(0, len(titles), 40):
        d = api({"action": "query", "prop": "pageimages", "piprop": "name", "redirects": 1, "titles": "|".join(titles[i : i + 40])})
        norm = {n["from"]: n["to"] for n in d["query"].get("normalized", [])}
        redir = {n["from"]: n["to"] for n in d["query"].get("redirects", [])}
        by_title = {p["title"]: p.get("pageimage") for p in d["query"]["pages"]}
        for t in titles[i : i + 40]:
            t2 = redir.get(norm.get(t, t), norm.get(t, t))
            page_img[t] = by_title.get(t2)
        time.sleep(1)

    # páginas sem imagem na PT: tentar a Wikipédia em inglês
    missing = [t for t in titles if not page_img.get(t)]
    EN = {"Carlos Marques (político)": "Carlos Marques (politician)", "Francisco Lopes (político)": "Francisco Lopes (politician)",
          "João Ferreira (político)": "João Ferreira (politician)", "Jorge Pinto (político)": "Jorge Pinto (politician)",
          "José Baptista Pinheiro de Azevedo": "José Baptista Pinheiro de Azevedo"}
    for i in range(0, len(missing), 40):
        chunk = missing[i : i + 40]
        en_titles = [EN.get(t, t) for t in chunk]
        d = api({"action": "query", "prop": "pageimages", "piprop": "name", "redirects": 1, "titles": "|".join(en_titles)}, host="en.wikipedia.org")
        norm = {n["from"]: n["to"] for n in d["query"].get("normalized", [])}
        redir = {n["from"]: n["to"] for n in d["query"].get("redirects", [])}
        by_title = {p["title"]: p.get("pageimage") for p in d["query"]["pages"]}
        for t, et in zip(chunk, en_titles):
            t2 = redir.get(norm.get(et, et), norm.get(et, et))
            if by_title.get(t2):
                page_img[t] = by_title[t2]
        time.sleep(1)

    files = sorted({f for f in page_img.values() if f})
    info = {}
    for i in range(0, len(files), 40):
        d = api({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 160,
                 "titles": "|".join("File:" + f for f in files[i : i + 40])}, host="commons.wikimedia.org")
        for p in d["query"]["pages"]:
            ii = (p.get("imageinfo") or [None])[0]
            if ii:
                info[p["title"].split(":", 1)[1].replace(" ", "_")] = ii
        time.sleep(1)

    # ficheiros locais (não estão na Commons): imageinfo na própria Wikipédia
    for host in ("pt.wikipedia.org", "en.wikipedia.org"):
        rest = [f for f in files if f.replace(" ", "_") not in info]
        for i in range(0, len(rest), 40):
            d = api({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 160,
                     "titles": "|".join("File:" + f for f in rest[i : i + 40])}, host=host)
            for p in d["query"]["pages"]:
                ii = (p.get("imageinfo") or [None])[0]
                if ii:
                    info[p["title"].split(":", 1)[1].replace(" ", "_")] = ii
            time.sleep(1)

    # sem imagem livre: usar a imagem (P18) do Wikidata, sempre da Commons
    def usable(f):
        ii = info.get((f or "").replace(" ", "_"))
        if not ii:
            return False
        md = ii.get("extmetadata", {})
        lic = strip_html(md.get("LicenseShortName", {}).get("value", ""))
        return bool(lic) and not md.get("NonFree", {}).get("value") and not re.search(r"restrit|fair use|non-free|copyright", lic, re.I)

    bad = [t for t in titles if not usable(page_img.get(t))]
    for i in range(0, len(bad), 40):
        d = api({"action": "query", "prop": "pageprops", "ppprop": "wikibase_item", "redirects": 1, "titles": "|".join(bad[i : i + 40])})
        norm = {n["from"]: n["to"] for n in d["query"].get("normalized", [])}
        redir = {n["from"]: n["to"] for n in d["query"].get("redirects", [])}
        qid = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in d["query"]["pages"]}
        ids = {t: qid.get(redir.get(norm.get(t, t), norm.get(t, t))) for t in bad[i : i + 40]}
        q = [x for x in ids.values() if x]
        if not q:
            continue
        w = api({"action": "wbgetentities", "ids": "|".join(q), "props": "claims"}, host="www.wikidata.org")
        for t, x in ids.items():
            cl = (w.get("entities", {}).get(x or "", {}).get("claims") or {}).get("P18")
            if cl:
                page_img[t] = cl[0]["mainsnak"]["datavalue"]["value"].replace(" ", "_")
        time.sleep(1)
    new = sorted({page_img[t] for t in bad if page_img.get(t)} - set(info))
    for i in range(0, len(new), 40):
        d = api({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 160,
                 "titles": "|".join("File:" + f for f in new[i : i + 40])}, host="commons.wikimedia.org")
        for p in d["query"]["pages"]:
            ii = (p.get("imageinfo") or [None])[0]
            if ii:
                info[p["title"].split(":", 1)[1].replace(" ", "_")] = ii
        time.sleep(1)

    out = {}
    for k, t in TITLES.items():
        if k in EXCLUDE:
            continue
        f = page_img.get(t)
        ii = info.get((f or "").replace(" ", "_"))
        if not ii:
            print(f"sem foto livre: {k} ({t})")
            continue
        md = ii.get("extmetadata", {})
        lic = strip_html(md.get("LicenseShortName", {}).get("value", ""))
        if md.get("NonFree", {}).get("value") or not lic or re.search(r"restrit|fair use|non-free|copyright", lic, re.I):
            print(f"licença não livre: {k} ({f})")
            continue
        slug = re.sub(r"[^a-z0-9]+", "-", key(k).lower()).strip("-")
        ext = os.path.splitext(urllib.parse.urlparse(ii["thumburl"]).path)[1].lower() or ".jpg"
        dest = os.path.join(OUT_IMG, slug + ext)
        if not os.path.exists(dest):
            req = urllib.request.Request(ii["thumburl"], headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as fh:
                fh.write(r.read())
            time.sleep(1)
        out[k] = {
            "img": f"img/pr/{slug}{ext}",
            "author": strip_html(md.get("Artist", {}).get("value", ""))[:120],
            "license": lic,
            "source": ii.get("descriptionurl", ""),
            "wiki": "https://pt.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_")),
        }
    with open(OUT_JSON, "w", encoding="utf8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print(f"{len(out)}/{len(TITLES)} fotos")


if __name__ == "__main__":
    main()
