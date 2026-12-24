"""Descarrega as folhas oficiais de resultados da SGMAI listadas em scripts/mai_urls.txt para data-raw/mai/
(e os quadros da CNE, usados na emigração de 1975 a 1991, para data-raw/cne/).
Para acrescentar uma eleição nova: junte o URL a mai_urls.txt, registe-a em parse_mai.py (REG) e corra
`npm run data`."""
import os, urllib.request, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(ROOT, "data-raw", "mai"); os.makedirs(out, exist_ok=True)
for u in open(os.path.join(ROOT, "scripts", "mai_urls.txt"), encoding="utf-8").read().split():
    name = urllib.parse.unquote(u.rsplit("/", 1)[-1]).replace(" ", "_")
    cne = "cne.pt" in u
    folder = os.path.join(ROOT, "data-raw", "cne") if cne else out
    if cne and "alra" in name:  # mapas das regionais (já transcritos em regionais_cne.txt)
        folder = os.path.join(folder, "regionais")
    os.makedirs(folder, exist_ok=True)
    dest = os.path.join(folder, name)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        continue
    url = u if u.startswith("http") else "https://www.sg.mai.gov.pt" + u
    print("->", name)
    req = urllib.request.Request(url, headers={"User-Agent": "AtlasEleitoral/0.1 (educational project)" if cne else "Mozilla/5.0"})
    open(dest, "wb").write(urllib.request.urlopen(req, timeout=300).read())
