# Handoff — estado do Atlas Eleitoral

Atualizado a 21 de dezembro de 2026, em Claude Opus 5.6. As regras de trabalho e a estrutura do código estão em [`CLAUDE.md`](CLAUDE.md).

## Onde está o projeto
- Site publicado e a funcionar: https://migueles13.github.io/Eleicoes_Portugal/
- Ramo `main` limpo e igual ao GitHub. Último commit de código: "Aliança Portugal em 2014 e Madeira Primeiro em 2022".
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
1. **Legislativas de 1975 a 1991 sem os círculos do estrangeiro.** O país mostra 226/246/247/259 deputados em vez
   de 230/250/263. Não há ficheiro em `data-raw/mai/`, mas a
   CNE tem fonte oficial (ainda por descarregar e analisar), nas páginas `www.cne.pt/content/eleicoes-para-assembleia-da-republica-<ano>`:
   folhas de cálculo em `/sites/default/files/dl/eleicoes/<ano>_ar/docs_geral/<ano>_ar_quadro_resultados.zip` (1976–1991) e
   mapas oficiais do Diário da República em `/sites/default/files/dl/resultados_ar_<ano>.pdf` (1975: `resultados_ac_1975.pdf`).
2. Ideias já faladas mas sem prioridade: resultados em tempo real na noite eleitoral; regionais anteriores a 2007
   (o separador Regionais foi retirado).

## Como verificar rapidamente que nada se estragou
- `npx tsc -p .` e `npm run build` sem erros.
- No browser: `#/AR-2025/distrito`, `#/AR-1995/distrito` e `#/AR-2002/distrito` (hemiciclo com 230), `#/AL-2025-CM/concelho`,
  `#/PE-2024/distrito`, `#/PE-2009/distrito` (22 eurodeputados), `#/AR-2025/mundo`. Abrir "Ver deputados eleitos" e voltar ao mapa: a consola fica sem erros.
