"""Miniaturas das fotos dos deputados (Parlamento), para não carregar originais de ~500 KB.

Lê os ids de public/data/deputados/*.json, descarrega a foto de cada deputado do site do
Parlamento e guarda uma miniatura WebP em public/img/dep/<id>.webp. Retomável.
Imagens muito pequenas (marcador "sem foto") são ignoradas. No fim escreve
public/data/deputados/fotos.json com a lista de ids que têm miniatura.
"""
import glob, io, json, os, sys, time, urllib.request

from PIL import Image

UA = "AtlasEleitoral/0.1 (educational project)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEPS = os.path.join(ROOT, "public", "data", "deputados")
OUT = os.path.join(ROOT, "public", "img", "dep")
MISS = os.path.join(ROOT, "data-raw", "parl", "sem_foto.txt")
URL = "https://app.parlamento.pt/webutils/getimage.aspx?id={}&type=deputado"
W, H = 120, 150


def main():
    os.makedirs(OUT, exist_ok=True)
    ids = set()
    for f in glob.glob(os.path.join(DEPS, "AR-*.json")):
        ids |= {d[0] for d in json.load(open(f, encoding="utf8"))["deps"] if d[0] > 0}
    missing = set(open(MISS).read().split()) if os.path.exists(MISS) else set()
    todo = sorted(i for i in ids if not os.path.exists(os.path.join(OUT, f"{i}.webp")) and str(i) not in missing)
    print(len(ids), "deputados;", len(todo), "por descarregar", flush=True)
    for n, i in enumerate(todo):
        for attempt in range(4):
            try:
                req = urllib.request.Request(URL.format(i), headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=60) as r:
                    b = r.read()
                break
            except Exception as e:
                print("  erro", i, e, file=sys.stderr, flush=True)
                time.sleep(10 * (attempt + 1))
        else:
            continue
        if len(b) < 4000:
            with open(MISS, "a") as fh:
                fh.write(f"{i}\n")
        else:
            try:
                im = Image.open(io.BytesIO(b)).convert("RGB")
                # recorte 4:5 centrado em cima (rosto) e redução
                w, h = im.size
                tw, th = (w, int(w * 5 / 4)) if h >= w * 5 / 4 else (int(h * 4 / 5), h)
                x0 = (w - tw) // 2
                im = im.crop((x0, 0, x0 + tw, th)).resize((W, H), Image.LANCZOS)
                im.save(os.path.join(OUT, f"{i}.webp"), "WEBP", quality=72)
            except Exception as e:
                print("  imagem inválida", i, e, file=sys.stderr, flush=True)
        if n % 100 == 0:
            print(n, "/", len(todo), flush=True)
        time.sleep(0.4)
    have = sorted(int(f[:-5]) for f in os.listdir(OUT) if f.endswith(".webp"))
    with open(os.path.join(DEPS, "fotos.json"), "w") as fh:
        json.dump(have, fh, separators=(",", ":"))
    print("miniaturas:", len(have))


if __name__ == "__main__":
    main()
