"""Descarrega o wikitext de páginas da Wikipédia (pt/en) para data-raw/wiki/."""
import json, sys, os, urllib.request, urllib.parse
out = sys.argv[1]; lang = sys.argv[2]
import time
for title in sys.argv[3:]:
    time.sleep(4)
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "parse", "page": title, "prop": "wikitext", "format": "json", "formatversion": 2, "redirects": 1})
    req = urllib.request.Request(url, headers={"User-Agent": "AtlasEleitoral/0.1 (educational project)"})
    try:
        d = json.load(urllib.request.urlopen(req, timeout=60))
        w = d["parse"]["wikitext"]
    except Exception as e:
        print("ERR", title, e); time.sleep(20); continue
    fn = os.path.join(out, lang + "_" + title.replace(" ", "_").replace("/", "-") + ".txt")
    open(fn, "w", encoding="utf-8").write(w)
    print(len(w), title)
