"""Fotos livres dos presidentes de câmara com artigo na Wikipédia PT.

Lê os artigos ligados em public/data/autarcas/AL-*.json, procura a imagem do artigo
(ou a P18 do Wikidata), aceita só licenças livres da Commons e guarda miniaturas em
public/img/pc/ com os créditos em public/data/autarcas/fotos.json.
"""
import glob, json, os, re, sys, time, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_photos_pr import UA, api, strip_html, key  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_IMG = os.path.join(ROOT, "public", "img", "pc")
OUT_JSON = os.path.join(ROOT, "public", "data", "autarcas", "fotos.json")
# imagens verificadas à mão que não são da pessoa certa ou não servem
EXCLUDE = set()


def resolve(titles):
    """título -> (título final, imagem do artigo, qid), ignorando páginas de desambiguação."""
    res = {}
    for i in range(0, len(titles), 40):
        chunk = titles[i:i + 40]
        d = api({"action": "query", "prop": "pageimages|pageprops", "piprop": "name", "ppprop": "wikibase_item|disambiguation",
                 "redirects": 1, "titles": "|".join(chunk)})
        norm = {n["from"]: n["to"] for n in d["query"].get("normalized", [])}
        redir = {n["from"]: n["to"] for n in d["query"].get("redirects", [])}
        pages = {p["title"]: p for p in d["query"]["pages"]}
        for t in chunk:
            t2 = redir.get(norm.get(t, t), norm.get(t, t))
            p = pages.get(t2) or {}
            pp = p.get("pageprops", {})
            if p.get("missing") or "disambiguation" in pp:
                continue
            res[t] = (t2, p.get("pageimage"), pp.get("wikibase_item"))
        time.sleep(1)
    return res


def imageinfo(files):
    info = {}
    for host in ("commons.wikimedia.org", "pt.wikipedia.org"):
        rest = [f for f in files if f not in info]
        for i in range(0, len(rest), 40):
            d = api({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 160,
                     "titles": "|".join("File:" + f for f in rest[i:i + 40])}, host=host)
            for p in d["query"]["pages"]:
                ii = (p.get("imageinfo") or [None])[0]
                if ii:
                    info[p["title"].split(":", 1)[1].replace(" ", "_")] = ii
            time.sleep(1)
    return info


def free(ii):
    if not ii:
        return None
    md = ii.get("extmetadata", {})
    lic = strip_html(md.get("LicenseShortName", {}).get("value", ""))
    if not lic or md.get("NonFree", {}).get("value") or re.search(r"restrit|fair use|non-free|copyright", lic, re.I):
        return None
    return lic


def main():
    os.makedirs(OUT_IMG, exist_ok=True)
    titles = sorted({v[1] for f in glob.glob(os.path.join(ROOT, "public", "data", "autarcas", "AL-*.json"))
                     for v in json.load(open(f, encoding="utf8"))["pres"].values() if v[1]})
    print(len(titles), "artigos")
    res = resolve(titles)
    img = {t: (r[1] or "").replace(" ", "_") for t, r in res.items()}
    info = imageinfo(sorted({f for f in img.values() if f}))

    # sem imagem livre: P18 do Wikidata
    need = [t for t in res if not free(info.get(img[t]))]
    qids = {t: res[t][2] for t in need if res[t][2]}
    q = list(qids.values())
    for i in range(0, len(q), 40):
        w = api({"action": "wbgetentities", "ids": "|".join(q[i:i + 40]), "props": "claims"}, host="www.wikidata.org")
        for t, x in qids.items():
            cl = (w.get("entities", {}).get(x, {}).get("claims") or {}).get("P18")
            if cl:
                img[t] = cl[0]["mainsnak"]["datavalue"]["value"].replace(" ", "_")
        time.sleep(1)
    info.update(imageinfo(sorted({img[t] for t in need if img.get(t)} - set(info))))

    out = {}
    for t in titles:
        if t not in res or t in EXCLUDE:
            continue
        ii = info.get(img.get(t, ""))
        lic = free(ii)
        if not lic:
            continue
        slug = re.sub(r"[^a-z0-9]+", "-", key(t).lower()).strip("-")
        ext = os.path.splitext(urllib.parse.urlparse(ii["thumburl"]).path)[1].lower() or ".jpg"
        dest = os.path.join(OUT_IMG, slug + ext)
        if not os.path.exists(dest):
            req = urllib.request.Request(ii["thumburl"], headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r, open(dest, "wb") as fh:
                fh.write(r.read())
            time.sleep(1)
        md = ii.get("extmetadata", {})
        out[t] = {"img": f"img/pc/{slug}{ext}", "author": strip_html(md.get("Artist", {}).get("value", ""))[:120],
                  "license": lic, "source": ii.get("descriptionurl", ""),
                  "wiki": "https://pt.wikipedia.org/wiki/" + urllib.parse.quote(res[t][0].replace(" ", "_"))}
    json.dump(out, open(OUT_JSON, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    print(f"{len(out)}/{len(titles)} com foto livre")


if __name__ == "__main__":
    main()
