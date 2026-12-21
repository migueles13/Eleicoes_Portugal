# Handoff — estado do Atlas Eleitoral

Atualizado a 21 de dezembro de 2026, no fim da sessão anterior (Claude Opus 5.5). A próxima sessão começa em
Claude Opus 5.6. As regras de trabalho e a estrutura do código estão em [`CLAUDE.md`](CLAUDE.md).

## Onde está o projeto
- Site publicado e a funcionar: https://migueles13.github.io/Eleicoes_Portugal/
- Ramo `main` limpo e igual ao GitHub. Último commit de código: `e81f717` "Corrige translate(NaN,NaN) no zoom do mapa".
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
- `656571a` Legislativas de 2002 e 2005 com mandatos: o leitor não reconhecia a coluna `mand`. Foram juntados os
  círculos da Europa e de Fora da Europa (`parse_estrang`) e o total de 230 deputados. Hemiciclo e botão dos
  deputados confirmados no browser.
- `e81f717` Erro `translate(NaN,NaN)`: aparecia ao sair da página dos deputados (mapa escondido = tamanho 0×0).
  Corrigido no `MapView`. Ao navegar pelo endereço sem seleção, o zoom anterior também já não fica preso.
- `0f97e3d` `CLAUDE.md` criado.

## Lacunas conhecidas (por ordem de impacto; nenhuma foi pedida ainda: o utilizador decide)
1. **Europeias de 2004 e 2009 sem mandatos.** `PE-2004.json` e `PE-2009.json` não têm `m`, por isso não há hemiciclo
   nem botão dos eurodeputados no país. É o mesmo tipo de problema das legislativas de 2002/2005: ver as colunas de
   `PE2004_RPais.xls` e `PE2009_Globais.xls` ou usar `extra={"seats": ...}` com os oficiais
   (2004: PS 12, Força Portugal PSD/CDS 9, CDU 2, BE 1; 2009: PSD 8, PS 7, BE 3, CDU 2, CDS-PP 2).
   Confirmar estes números antes de os usar.
2. **Legislativas de 1975 a 1999 sem os círculos do estrangeiro.** O país mostra 226/246/247/259 deputados em vez
   de 230/250/263. `AR1995_VOT_RESID_ESTRANG.xls` e `AR1999_VOT_RESID_ESTRANG.xls` já estão em `data-raw/mai/`:
   ver se o `parse_estrang` os lê. Para 1975–1991 é preciso encontrar outra fonte.
3. **Legislativas de 2005: o mesmo partido aparece com duas siglas, `P.H.` e `PH`**, vindas de folhas diferentes do
   ficheiro. Uniformizar no `parse_mai.py`.
4. Ideias já faladas mas sem prioridade: resultados em tempo real na noite eleitoral; regionais anteriores a 2007
   (o separador Regionais foi retirado).

## Como verificar rapidamente que nada se estragou
- `npx tsc -p .` e `npm run build` sem erros.
- No browser: `#/AR-2025/distrito`, `#/AR-2002/distrito` (hemiciclo com 230), `#/AL-2025-CM/concelho`,
  `#/PE-2024/distrito`, `#/AR-2025/mundo`. Abrir "Ver deputados eleitos" e voltar ao mapa: a consola fica sem erros.
