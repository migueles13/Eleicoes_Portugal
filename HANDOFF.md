# Handoff — estado do Atlas Eleitoral

Atualizado a 21 de dezembro de 2026, em Claude Opus 5.6. As regras de trabalho e a estrutura do código estão em [`CLAUDE.md`](CLAUDE.md).

## Onde está o projeto
- Site publicado e a funcionar: https://migueles13.github.io/Eleicoes_Portugal/
- Ramo `main` limpo e igual ao GitHub. Último commit de código: "Emigração nas Legislativas de 1975 a 1991".
- Cada push para `main` publica sozinho; os últimos deploys nas Actions passaram todos.

## O que já existe
- Legislativas (1975–2025), presidenciais, autárquicas (câmara, assembleia municipal, assembleia de freguesia),
  europeias (1987–2024), eleições antes de 1974 e calendário das próximas eleições.
- Mapa por distrito, concelho, freguesia, NUTS II/III e mundo; modos vencedor, força de um partido e participação.
- Painel com participação, votos, hemiciclo, evolução do vencedor (também por freguesia) e participação ao longo do tempo.
- Deputados eleitos em todas as legislativas e eurodeputados em todas as europeias, com fotografia e filtros.
- Presidente da câmara eleito nas autárquicas 2013–2025.
- Versão para telemóvel (folhas que sobem de baixo).

## Últimas alterações (sessão de 20–21 de dezembro)
- Legislativas de 1975 a 1991 com os círculos do estrangeiro: o país mostra 250/263/250/230 deputados. Fonte: Comissão
  Nacional de Eleições (`data-raw/cne/`, lido por `parse_cne`). 1975 só existe em PDF digitalizado e foi transcrito à mão
  (`CNE_1975`: Emigração, Macau e Moçambique). Todas as linhas somam os votantes (o leitor recusa as que não somem) e os
  mandatos por partido são iguais aos totais da CNE.
  - Gralhas da CNE corrigidas (`CNE_VOTES_FIX`, `CNE_SEATS_FIX`): UDP na Europa em 1979 (1391, não 2391), PRD fora da
    Europa em 1985 (1131, não 1113) e um mandato a mais do PS fora da Europa em 1983.
  - Em 1976 a CNE junta brancos e nulos: os da emigração (1574) contam como nulos.
  - O total do site (SGMAI + emigração da CNE) difere um pouco do total nacional do mapa da CNE, porque os votos do
    território nacional continuam a ser os da SGMAI.
- Nomes da coligação PSD/CDS: "Aliança Portugal" nas Europeias de 2014 (`AP.`) e "Madeira Primeiro" na Madeira nas
  Legislativas de 2022 (`MP.`), confirmados nas páginas de contas do Tribunal Constitucional.
- Legislativas de 2015: a coligação PSD/CDS aparece como "Portugal à Frente" (sigla `PAF.PPD/PSD.CDS-PP`; "PàF" na linha
  do tempo).
- Europeias de 2004 e 2009: o painel avisa que os votos são do escrutínio provisório (`note` no `REG`), como dizem os
  ficheiros da SGMAI.
- Legislativas de 1995 e 1999 com os círculos da Europa e de Fora da Europa: o país mostra 230 deputados e o total com
  estrangeiro. 1995 tem leitor próprio (`parse_estrang_1995`); 1999 usa o `parse_estrang`. Em cada círculo, votos +
  brancos + nulos = votantes.
- Europeias de 2004: a coligação PSD/CDS aparece como "Força Portugal" (sigla `FP.PPD/PSD.CDS-PP`, opção `rename` do `REG`).
  Atenção: a ordem dos partidos no registo desempata freguesias com votos iguais; trocar siglas tem de a manter.
- Europeias de 2004 e 2009 com mandatos (hemiciclo e botão dos eurodeputados no país). Em 2009 estavam no ficheiro,
  mas só com nome num segundo cabeçalho a meio da folha, que o `parse_sheet` agora aproveita. Em 2004 o ficheiro não
  os traz: usa `extra={"seats": ...}`, confirmado pelo método de Hondt e pela lista de eurodeputados.
- Legislativas de 2005: `PH` e `P.H.` unificados em `P.H.` (`SAME_PARTY` no `parse_mai.py`). `npm run data` completo
  corrido depois: nenhuma outra eleição mudou e nenhum voto foi alterado.
- `656571a` Legislativas de 2002 e 2005 com mandatos: o leitor não reconhecia a coluna `mand`. Foram juntados os
  círculos da Europa e de Fora da Europa (`parse_estrang`) e o total de 230 deputados. Hemiciclo e botão dos
  deputados confirmados no browser.
- `e81f717` Erro `translate(NaN,NaN)`: aparecia ao sair da página dos deputados (mapa escondido = tamanho 0×0).
  Corrigido no `MapView`. Ao navegar pelo endereço sem seleção, o zoom anterior também já não fica preso.
- `0f97e3d` `CLAUDE.md` criado.

## Lacunas conhecidas (por ordem de impacto; nenhuma foi pedida ainda: o utilizador decide)
1. **Lista de deputados de 1975 a 1991 incompleta em alguns anos** (dados do Parlamento): 249 em 1975, 261 em 1976, 244 em
   1979, 247 em 1980 e 229 em 1991, em vez de 250/263/250/250/230. Em 1975, a deputada do PS que aparece em
   "Outros círculos" deve ser a de Moçambique. O mapa oficial da CNE (`resultados_ar_<ano>.pdf`) traz a relação dos eleitos.
2. Ideias já faladas mas sem prioridade: resultados em tempo real na noite eleitoral; regionais anteriores a 2007
   (o separador Regionais foi retirado).

## Como verificar rapidamente que nada se estragou
- `npx tsc -p .` e `npm run build` sem erros.
- No browser: `#/AR-2025/distrito`, `#/AR-1975/distrito` (hemiciclo com 250), `#/AR-1995/distrito` e `#/AR-2002/distrito` (230), `#/AL-2025-CM/concelho`,
  `#/PE-2024/distrito`, `#/PE-2009/distrito` (22 eurodeputados), `#/AR-2025/mundo`. Abrir "Ver deputados eleitos" e voltar ao mapa: a consola fica sem erros.
