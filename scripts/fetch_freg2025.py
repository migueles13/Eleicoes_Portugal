"""Descarrega as freguesias CAOP2025 (continente) da API OGC da DGT.
Retomável: guarda cada página em data-raw/geo/freg2025_pages/ e respeita limites (HTTP 429)."""
import json, urllib.request, urllib.error, sys, time, os
out = sys.argv[1]
pdir = os.path.join(os.path.dirname(out), "freg2025_pages"); os.makedirs(pdir, exist_ok=True)
PAGE = 100; offset = 0; total = 3049
while offset < total:
    pf = os.path.join(pdir, f"{offset:05d}.json")
    if not os.path.exists(pf):
        url = f"https://ogcapi.dgterritorio.gov.pt/collections/freguesias/items?f=json&limit={PAGE}&offset={offset}"
        for attempt in range(12):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                d = json.load(urllib.request.urlopen(req, timeout=300)); break
            except urllib.error.HTTPError as e:
                wait = 60 * (attempt + 1) if e.code == 429 else 10
                print("retry", offset, e.code, "espera", wait, flush=True); time.sleep(wait)
            except Exception as e:
                print("retry", offset, e, flush=True); time.sleep(10)
        else:
            sys.exit("falhou em " + str(offset))
        total = d.get("numberMatched", total)
        for f in d["features"]:
            p = f["properties"]
            f["properties"] = {k: p.get(k) for k in ["dtmnfr", "freguesia", "municipio", "designacao_simplificada"]}
        json.dump(d["features"], open(pf, "w", encoding="utf-8"), ensure_ascii=False)
        time.sleep(4)
    offset += PAGE
    print(offset, "/", total, flush=True)
feats = []
for fn in sorted(os.listdir(pdir)):
    feats += json.load(open(os.path.join(pdir, fn), encoding="utf-8"))
json.dump({"type": "FeatureCollection", "features": feats}, open(out, "w", encoding="utf-8"), ensure_ascii=False)
print("done", len(feats))
