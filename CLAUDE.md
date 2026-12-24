# Atlas Eleitoral — notas do projeto

App web com os resultados de todas as eleições portuguesas (1975 → hoje) num mapa colorido pelo vencedor.
Repositório público `migueles13/Eleicoes_Portugal`; o push para `main` publica no GitHub Pages
(`.github/workflows/deploy.yml`) em https://migueles13.github.io/Eleicoes_Portugal/.

**Estado atual, trabalho feito e lacunas conhecidas: [`HANDOFF.md`](HANDOFF.md).** Ler no início de cada sessão
nova e atualizar no fim de cada tarefa que mude o estado.

## Forma de trabalhar (pedido do utilizador)
- Responder em português de Portugal, em texto corrido e claro.
- Antes de começar, dizer numa ou duas frases o que vais fazer; dar uma atualização curta a cada parte nova do trabalho.
- Ciclo de cada alteração, já autorizado pelo utilizador e feito até ao fim sem pedir licença a cada passo:
  1. `npx tsc -p .`;
  2. testar no browser (dev server `atlas` em `.claude/launch.json`, porta 5173; se já estiver a correr, o
     `preview_start` reaproveita-o) e confirmar que a consola não tem erros novos;
  3. `npm run build`;
  4. commit em português e `git push` para `main`;
  5. confirmar o deploy em https://github.com/migueles13/Eleicoes_Portugal/actions pelo browser (não há `gh`).
- Pedir confirmação antes de: apagar dados, mudar decisões registadas abaixo, ou alterações grandes de aspeto.
- Trabalho visual (painéis, mapa, cartões): manter o aspeto moderno de "painéis flutuantes" e cuidar do acabamento.
- Comandos lentos (`npm run data` demora minutos, `npm run geo` ainda mais): correr em segundo plano e, para testar
  uma só eleição, usar `python scripts/parse_mai.py AR-2002 AR-2005`.
- Depois de regenerar dados, `git diff --stat` em `public/data/`: só devem mudar as eleições em causa (e
  `history.json`/`hist_freg/` quando os votos mudam).

## Convenções
- Pedidos a sites externos: User-Agent `AtlasEleitoral/0.1 (educational project)`.
- Fotografias: só imagens com licença livre (Wikimedia Commons), verificadas à mão; exceções documentadas
  (fotos oficiais do Parlamento e do Parlamento Europeu).

## Estrutura
- `src/App.tsx` — estado global, separadores (AR, PR, AL, PE, RG, HIST, NEXT), hash `#/<eleição>/<nível>/<nível>:<código>[/deputados]`.
  O hash é lido no `hashchange` (`apply`) e escrito com `history.replaceState`.
  Vista por omissão: AL → concelho; AR/PR/PE → distrito; regionais → ilha (Açores) ou concelho (Madeira) (`defaultLevel`).
  Regionais (`RG`): a região vem do tipo da eleição (`ALRAA`/`ALRAM`, `REGIONS` em `data.ts`); `cut` deixa no mapa só os
  territórios dela e `keepSel`/`hasLevel` limpam seleções e níveis que não existem na eleição. Telemóvel ≤ 1100 px (folhas em baixo);
  o painel do browser costuma ficar abaixo disso, por isso os resultados abrem no botão de baixo.
- `src/components/MapView.tsx` — D3 + SVG; camada `Regions` memorizada (não redesenhar a cada rato/zoom),
  projeção enquadrada pelos distritos (`fitTo`), caminhos em cache por geometria. Com o mapa escondido (página dos
  deputados) mantém o último tamanho válido: com 0×0 o zoom do d3 dava `translate(NaN,NaN)`.
- `src/lib/regionProjection.ts` — mapa isolado de uma região: aproxima as ilhas afastadas (Grupos Ocidental e Oriental,
  Selvagens) à mesma escala, dentro de caixas tracejadas.
- `src/components/ResultsPanel.tsx` — hemiciclo e botão dos deputados (ambos dependem de `rec.m`), cartão do
  presidente da câmara (AL 2013+), evolução (`history.json` e `hist_freg/<concelho>.json`).
  No país usa `total` (com estrangeiro) se existir, senão `nacional`.
- `src/components/DeputadosPage.tsx` — lista de deputados (AR) e eurodeputados (PE).
- `src/lib/data.ts` (carregamento e cache), `src/lib/parties.ts` (cores, siglas, coligações).

## Dados (`scripts/` → `public/data/`)
- `data-raw/` não está no git (ficheiros originais grandes), mas existe nesta pasta.
- Resultados oficiais SGMAI: `npm run data:download` (lista em `scripts/mai_urls.txt`) e `npm run data`
  (`parse_mai.py` + `build_history.py`). Cada eleição está em `REG` de `parse_mai.py`;
  `extra={"seats": {...}}` força mandatos nacionais quando o ficheiro não os traz (PE-1999, PE-2004);
  `extra={"rename": {...}}` troca siglas numa eleição (Força Portugal em PE-2004, Portugal à Frente em AR-2015).
  Registo: `{n,i,v,b,u,r:[[partido,votos]],m:[[partido,mandatos]],p}`; freguesias em `<id>.freg.json`.
  Níveis: `total` (com estrangeiro), `nacional`, `mundo` (`600000` estrangeiro, `800000` Europa, `900000` Fora da
  Europa; em 1975 `700000` Macau e `710000` Moçambique), `pais`, `distrito`, `concelho`;
  nas regionais `nacional` é a região e, nos Açores, `ilha` (`410000`–`490000`) são os círculos de ilha.
- Regionais Açores 1976–2020 e Madeira 1976–2004: `scripts/regionais_cne.txt` (transcrição dos mapas da CNE, com as gralhas
  corrigidas no cabeçalho), lido por `regionais_cne()` (opção `regional_cne`), que recusa linhas, colunas ou mandatos que não
  batam. Não têm freguesias e, nos Açores, nem concelhos: a app só mostra os níveis com dados (`regionLevels` em `data.ts`).
- `parse_sheet` lê dois formatos: com colunas `Sigla N`/`Votos N`/`Mand N` (ou siglas sem cabeçalho antes de
  `votos`) e "largo" (um partido por coluna, mandatos em `mandatos…` ou `mand` logo a seguir).
  Formatos especiais: PE 1987–1994 em `.txt` (`parse_pe_txt`), PE 1999 em largura fixa (`parse_fixed_820`),
  estrangeiro AR 1999/2002/2005 (`parse_estrang`, folha TOTAL) e 1995 (`parse_estrang_1995`),
  estrangeiro AR 1975–1991 da CNE (`parse_cne`, `CNE_1975`; ficheiros em `data-raw/cne/`); códigos de freguesia com letras (ex.: `0302FA`) são válidos.
- Geometria: `npm run geo` (CAOP 2012/2024/2025 da DGT; CAOP 2025 do GeoPackage, via `gpkg2geojson.py`).
- Deputados AR: `fetch_parlamento.py`, `build_deputados.py`, `fetch_fotos_deputados.py` → `public/data/deputados/AR-*.json`.
  De 1975 a 1991 os eleitos vêm de `scripts/eleitos_cne.txt` (relação oficial da CNE), não dos dados do Parlamento.
- Eurodeputados: `build_eurodeputados.py`. Presidentes de câmara: `build_presidentes_camara.py` + `fetch_fotos_autarcas.py`.
- Fotos dos candidatos presidenciais: `fetch_photos_pr.py`.

## Decisões do utilizador
- Regionais (Açores/Madeira): separador próprio com escolha da região e mapa isolado (pedido a 24/12/2026; antes tinham sido retiradas).
- Presidente da junta de freguesia: não fazer.
- Resultados em tempo real na noite eleitoral: desejado um dia, mas sem prioridade (próximas eleições ~2028/2029).
