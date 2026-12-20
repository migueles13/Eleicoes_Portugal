# Atlas Eleitoral — notas do projeto

App web com os resultados de todas as eleições portuguesas (1975 → hoje) num mapa colorido pelo vencedor.
Repositório público `migueles13/Eleicoes_Portugal`; o push para `main` publica no GitHub Pages
(`.github/workflows/deploy.yml`) em https://migueles13.github.io/Eleicoes_Portugal/.

## Convenções
- O utilizador escreve em português de Portugal; responder em português.
- Verificação habitual: `npx tsc -p .`, testar no browser (dev server `atlas` em `.claude/launch.json`, porta 5173),
  `npm run build`. A publicação pode ser confirmada em https://github.com/migueles13/Eleicoes_Portugal/actions
  (não há `gh` instalado).
- Pedidos a sites externos: User-Agent `AtlasEleitoral/0.1 (educational project)`.
- Fotografias: só imagens com licença livre (Wikimedia Commons), verificadas à mão; exceções documentadas
  (fotos oficiais do Parlamento e do Parlamento Europeu).

## Estrutura
- `src/App.tsx` — estado global, separadores (AR, PR, AL, PE, HIST, NEXT), hash `#/<eleição>/<nível>/<nível>:<código>[/deputados]`.
  Vista por omissão: AL → concelho; AR/PR/PE → distrito (`defaultLevel`). Telemóvel ≤ 1100 px (folhas em baixo).
- `src/components/MapView.tsx` — D3 + SVG; camada `Regions` memorizada (não redesenhar a cada rato/zoom),
  projeção enquadrada pelos distritos (`fitTo`), caminhos em cache por geometria.
- `src/components/ResultsPanel.tsx` — hemiciclo (`rec.m`), botões de deputados, cartão do presidente da câmara
  (AL 2013+), evolução (`history.json` e `hist_freg/<concelho>.json`).
- `src/components/DeputadosPage.tsx` — lista de deputados (AR) e eurodeputados (PE).
- `src/lib/data.ts` (carregamento e cache), `src/lib/parties.ts` (cores, siglas, coligações).

## Dados (`scripts/` → `public/data/`)
- `data-raw/` não está no git (ficheiros originais grandes), mas existe nesta pasta.
- Resultados oficiais SGMAI: `npm run data:download` (lista em `scripts/mai_urls.txt`) e `npm run data`
  (`parse_mai.py` + `build_history.py`). Cada eleição está em `REG` de `parse_mai.py`;
  `extra={"seats": {...}}` força mandatos nacionais quando o ficheiro não os traz (PE-1999).
  Registo: `{n,i,v,b,u,r:[[partido,votos]],m:[[partido,mandatos]],p}`; freguesias em `<id>.freg.json`.
  Formatos especiais: PE 1987–1994 em `.txt` (`parse_pe_txt`), PE 1999 em largura fixa (`parse_fixed_820`),
  estrangeiro AR 2002/2005 (`parse_estrang`); códigos de freguesia com letras (ex.: `0302FA`) são válidos.
- Geometria: `npm run geo` (CAOP 2012/2024/2025 da DGT; CAOP 2025 do GeoPackage, via `gpkg2geojson.py`).
- Deputados AR: `fetch_parlamento.py`, `build_deputados.py`, `fetch_fotos_deputados.py` → `public/data/deputados/AR-*.json`.
- Eurodeputados: `build_eurodeputados.py`. Presidentes de câmara: `build_presidentes_camara.py` + `fetch_fotos_autarcas.py`.
- Fotos dos candidatos presidenciais: `fetch_photos_pr.py`.

## Decisões e questões em aberto
- Regionais (Açores/Madeira) foram retiradas da interface a pedido do utilizador.
- Presidente da junta de freguesia: decidido não fazer.
- Por investigar: erro ocasional `translate(NaN,NaN)` na consola ao mudar para a vista do mundo.
