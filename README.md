# Atlas Eleitoral · Portugal

Aplicação web para explorar os resultados de **todas as eleições portuguesas desde 1975**: legislativas,
presidenciais, autárquicas (câmara, assembleia municipal e assembleia de freguesia) e europeias.
Também tem uma secção com as eleições anteriores a 1974 (Monarquia Constitucional, Primeira República e Estado Novo)
e outra com o calendário das **próximas eleições**.

- Mapa colorido pelo partido vencedor (a intensidade da cor mostra a percentagem do vencedor), por **distrito,
  concelho (por defeito), freguesia, NUTS II, NUTS III** e **mundo** (votos da emigração, por país).
- Modos de mapa: vencedor, força de um partido escolhido e participação.
- Navegador com pesquisa (concelhos, freguesias, países), listas ordenáveis e breadcrumb.
- Painel de resultados: participação, votos, hemiciclo de mandatos e evolução histórica do território.
- Linha do tempo por tipo de eleição (setas ← → do teclado também funcionam).
- O endereço (`#/AR-2025/concelho/concelho:131200`) guarda o estado, para partilhar links.
- Funciona no telemóvel: o mapa ocupa o ecrã e a pesquisa e os resultados abrem em folhas que sobem de baixo.
- Nas presidenciais, cada candidato aparece com fotografia (Wikimedia Commons, com créditos no painel).
- Nas legislativas, o botão **Ver deputados eleitos** abre a lista dos deputados de cada eleição (1975–2025), com
  fotografia, partido e círculo, filtros por partido e círculo e pesquisa por nome. Num distrito, abre já filtrada.
- Nas autárquicas (2013–2025), ao escolher um concelho aparece o **presidente da câmara eleito** (o primeiro da lista
  mais votada), com fotografia quando há uma livre na Wikimedia Commons.
- Nas europeias, **Ver os eurodeputados eleitos** mostra os eurodeputados eleitos por Portugal (1987–2024), com foto.

## Correr localmente

```bash
npm install
npm run dev      # http://localhost:5173
```

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e faça push deste projeto para o ramo `main`.
2. Em **Settings → Pages**, escolha **Source: GitHub Actions**.
3. O workflow `.github/workflows/deploy.yml` compila e publica em `https://<utilizador>.github.io/<repositório>/`.

Os dados já processados estão em `public/data/` e vão no repositório; a pasta `data-raw/` (ficheiros originais,
~300 MB) fica fora do Git.

## Dados

| O quê | Fonte |
|---|---|
| Resultados 1975–2026 (por distrito, concelho, freguesia e país) | [SGMAI — Administração Eleitoral](https://www.sg.mai.gov.pt/pt/AdministracaoEleitoral/Resultadoseleitorais/Pages/default.aspx) |
| Limites administrativos (CAOP 2012, 2024 e 2025) | [DGT — Carta Administrativa Oficial de Portugal](https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop) |
| Eleições anteriores a 1974 | Wikipédia (nível nacional; 1958 também por distrito) |
| Calendário das próximas eleições | [CNE — Calendário](https://www.cne.pt/content/calendario) |
| Mapa-mundo | [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth) |
| Deputados eleitos e respetivas fotografias | [Assembleia da República — dados abertos](https://www.parlamento.pt/Cidadania/Paginas/DAInformacaoBase.aspx) (`scripts/fetch_parlamento.py`, `build_deputados.py`, `fetch_fotos_deputados.py`) |
| Eurodeputados eleitos e fotografias | [Parlamento Europeu — dados abertos](https://data.europarl.europa.eu/) (`scripts/build_eurodeputados.py`); fotos © União Europeia – Fonte: PE |
| Presidentes de câmara (2013–2025) | Listas de candidatos a presidente de câmara da [Wikipédia PT](https://pt.wikipedia.org/), cruzadas com a lista vencedora dos resultados oficiais (`scripts/build_presidentes_camara.py`); fotos livres da Wikimedia Commons (`scripts/fetch_fotos_autarcas.py`) |
| Fotos dos candidatos presidenciais e bandeira | [Wikimedia Commons](https://commons.wikimedia.org/) (licenças livres; `scripts/fetch_photos_pr.py`) |

Notas:
- As freguesias são desenhadas com o mapa da época: CAOP 2012 (antes da reorganização de 2013), CAOP 2024
  (2013 até maio de 2025) e CAOP 2025 (desagregação de 2025). Freguesias criadas ou extintas antes de 2001 podem
  não aparecer no mapa, embora os resultados existam na lista.
- Resultados por país só existem nas folhas oficiais a partir de 2009.
- Faltam as Europeias de 1999 (formato antigo não suportado).
- As regionais (Madeira e Açores) continuam convertidas em `public/data/`, mas não são mostradas na aplicação.

### Atualizar depois de uma eleição

```bash
npm run data:download     # descarrega as folhas listadas em scripts/mai_urls.txt
npm run data              # converte para public/data/ (+ histórico)
npm run geo               # (só se mudar a CAOP) gera os TopoJSON
```

Para uma eleição nova: acrescente o URL da folha da SGMAI a `scripts/mai_urls.txt`, uma linha em `REG` em
`scripts/parse_mai.py` e corra os comandos acima. O parser deteta automaticamente os vários formatos usados pela
SGMAI desde 1975. Resultados em tempo real na noite eleitoral ainda não estão ligados.

Depois de umas legislativas, quando o Parlamento publicar a nova legislatura nos dados abertos:

```bash
python scripts/fetch_parlamento.py        # descarrega a "Informação base" das legislaturas
python scripts/build_deputados.py         # gera public/data/deputados/AR-AAAA.json
python scripts/fetch_fotos_deputados.py   # miniaturas das fotos (retomável)
```

Depois de umas autárquicas: acrescente a página da lista de candidatos a `PAGES` em `scripts/build_presidentes_camara.py`
e corra-o, seguido de `scripts/fetch_fotos_autarcas.py`.

Depois de umas europeias: acrescente a eleição a `TERMS` em `scripts/build_eurodeputados.py` e corra-o.

Requisitos dos scripts: Python 3 com `pandas openpyxl xlrd shapely pyproj pillow` e Node (mapshaper via `npx`).
