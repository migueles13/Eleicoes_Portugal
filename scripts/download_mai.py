"""Descarrega as folhas oficiais de resultados da SGMAI listadas em scripts/mai_urls.txt para data-raw/mai/.
Para acrescentar uma eleição nova: junte o URL a mai_urls.txt, registe-a em parse_mai.py (REG) e corra
`npm run data`."""
import os, urllib.request, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(ROOT, "data-raw", "mai"); os.makedirs(out, exist_ok=True)
for u in open(os.path.join(ROOT, "scripts", "mai_urls.txt"), encoding="utf-8").read().split():
    name = urllib.parse.unquote(u.rsplit("/", 1)[-1]).replace(" ", "_")
    dest = os.path.join(out, name)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        continue
    url = u if u.startswith("http") else "https://www.sg.mai.gov.pt" + u
    print("->", name)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    open(dest, "wb").write(urllib.request.urlopen(req, timeout=300).read())
