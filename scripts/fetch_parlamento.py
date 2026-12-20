"""Descarrega a "Informação base" de cada legislatura (dados abertos do Parlamento).

Guarda os ficheiros JSON em data-raw/parl/. Retomável: salta os que já existem.
"""
import html, os, re, sys, time, urllib.request

UA = "AtlasEleitoral/0.1 (educational project)"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data-raw", "parl")
BASE = "https://www.parlamento.pt"
INDEX = BASE + "/Cidadania/Paginas/DAInformacaoBase.aspx"


def get(url: str) -> bytes:
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except Exception as e:
            print("  erro", e, file=sys.stderr)
            time.sleep(10 * (attempt + 1))
    raise SystemExit("falhou: " + url)


def main():
    os.makedirs(OUT, exist_ok=True)
    idx = get(INDEX).decode("utf8")
    pages = []
    for href, label in re.findall(r'href="([^"]+DAInformacaoBase\.aspx\?[^"]+)"[^>]*>([^<]+)', idx):
        label = label.strip()
        if "Legislatura" in label or "Constituinte" in label:
            pages.append((label, BASE + html.unescape(href)))
    print(len(pages), "legislaturas")
    for label, url in pages:
        page = get(url).decode("utf8")
        files = re.findall(r'href="(https://app\.parlamento\.pt/webutils/docs/doc\.txt\?[^"]*fich=([^"&]+_json\.txt)[^"]*)"', page)
        for href, name in files:
            dest = os.path.join(OUT, name)
            if os.path.exists(dest):
                continue
            print(label, "->", name)
            with open(dest, "wb") as fh:
                fh.write(get(html.unescape(href)))
            time.sleep(1)
        time.sleep(1)


if __name__ == "__main__":
    main()
