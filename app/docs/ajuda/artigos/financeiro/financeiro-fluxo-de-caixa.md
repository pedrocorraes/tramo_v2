---
id: financeiro-fluxo-de-caixa
titulo: Fluxo de Caixa — quanto dinheiro entrou e saiu
resumo: O Fluxo de Caixa: só o que foi pago, no mês do pagamento, a partir da data de início; o Fora da DRE à parte; o caixa = Saldo Atual.
modulo: financeiro
ordem: 15
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [exportar pdf, pdf do fluxo de caixa, salvar em pdf, fluxo de caixa, caixa, dinheiro em caixa, saldo acumulado, caixa inicial, caixa final, receita total, total despesas, resultado, caixa no mês, saldo inicial, antes do início do controle]
relacionados: [financeiro-dre, financeiro-a-receber-a-pagar, financeiro-comecar, financeiro-painel, financeiro-relatorios]
arquivos: [src/components/finance/reports/FluxoDeCaixa.tsx, src/services/reportService.ts, src/services/lancamentoService.ts, src/services/configuracaoService.ts, src/utils/dataDeCaixa.ts, src/hooks/useFluxoDeCaixa.ts, src/pages/financeiro/FluxoDeCaixaPrint.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

O **Fluxo de Caixa** responde: **quanto dinheiro entrou e saiu de fato, mês a mês, e quanto ficou no caixa?** Ele é a primeira aba de **Financeiro › Relatórios** e existe em todos os planos.

## O que entra

- **Só lançamentos pagos ou recebidos.** Pendentes e programados não aparecem, nem como previsão: para isso existe o [A Receber & A Pagar](/ajuda/financeiro-a-receber-a-pagar).
- **No mês e no ano da data do pagamento.** Uma parcela que venceu em agosto e foi recebida em setembro entra em setembro; uma despesa de dezembro paga em janeiro entra no ano seguinte. Lançamento antigo sem data de pagamento entra no mês do vencimento.
- **A partir da data de início do controle.** Nada pago antes dela entra: esse dinheiro já está no saldo inicial. Os meses inteiros anteriores aparecem na tabela como **antes do início do controle**, fora do acumulado. O topo da aba diz **Por caixa: só o que foi pago, no mês do pagamento, a partir de dd/mm/aaaa (data de início do controle)**.
- **Aportes, retiradas, empréstimos e transferências** (o grupo **Fora da DRE**) ficam à parte: não entram em Receita nem em Despesas, mas entram no caixa, numa coluna própria.

![O relatório Fluxo de Caixa, com os cartões, o gráfico e a tabela mês a mês](print:financeiro-fluxo-de-caixa/01-fluxo-de-caixa)
*Os cartões resumem o ano; a linha escura do gráfico e a coluna Caixa mostram o dinheiro acumulado.*

## Os números

- **Dinheiro em Caixa Inicial**: o caixa com que o ano começou. É o **saldo inicial** da Configuração Inicial mais tudo o que foi pago e recebido da data de início até 31 de dezembro do ano anterior.
- **Receita Total** e **Total Despesas**: a soma dos 12 meses, sem o grupo Fora da DRE.
- **Resultado**: Receita Total − Total Despesas. Verde se positivo, vermelho se negativo.
- **Fora da DRE** (só quando há): o total do grupo no ano, com sinal.
- **Dinheiro em Caixa Final**: o caixa inicial mais tudo o que passou pelo caixa, inclusive o Fora da DRE; é o último valor da coluna **Caixa** e o mesmo número do **Saldo Atual** do painel.
- **Gráfico Receitas & Despesas**: barras de **Receita** (verde) e **Despesas** (vermelho) por mês, e a linha **Dinheiro em Caixa**, que é o acumulado.
- **Tabela**: para cada mês, **Receita**, **Despesas**, **Resultado** (receita − despesas), **Fora da DRE**, **Caixa no mês** (resultado + fora da DRE) e **Caixa** (o acumulado até aquele mês). Sem lançamentos Fora da DRE, as duas colunas do meio não aparecem.

## O saldo inicial entra?

Sim, e é ele que dá sentido à data de início: o saldo inicial é o dinheiro no banco naquele dia. Com saldo inicial zero e data de início no primeiro lançamento, a coluna **Caixa** começa do zero. Veja [Configuração inicial do Financeiro](/ajuda/financeiro-comecar).

## Exemplo: julho de 2026 no escritório de demonstração

![A tabela do Fluxo de Caixa de 2026, com a linha de julho](print:financeiro-fluxo-de-caixa/02-julho)
*A linha de julho: a receita, as despesas, o resultado, o Fora da DRE, o caixa do mês e o caixa acumulado.*

A data de início do controle é 1º de abril de 2026. Em julho entraram R$ 110.562,45 (as 12 receitas de projetos e comissões pagas, R$ 110.250,00, mais o rendimento da aplicação, R$ 312,45) e saíram R$ 37.307,80 (salários, DAS, aluguel, software, internet, plotagens, RRT, os honorários do contador pagos em 03/07 e a tarifa bancária). **Resultado**: R$ 73.254,65, o mesmo lucro líquido da [DRE](/ajuda/financeiro-dre). A distribuição de lucros de R$ 15.000,00 aparece na coluna **Fora da DRE** (−R$ 15.000,00), e o **Caixa no mês** fecha em R$ 58.254,65. Com o caixa de junho em R$ 81.810,00, a coluna **Caixa** de julho mostra R$ 140.064,65. Esses são os números da linha **Julho** da tabela.

Fevereiro e março, com lançamentos pagos antes da data de início (R$ 73.500,00), aparecem como **antes do início do controle**.

> [!ATENCAO]
> O **Dinheiro em Caixa Final** é o **Saldo Atual** do painel: os dois seguem a mesma regra (saldo inicial + o que foi pago da data de início até hoje). Se os dois não baterem, confira o ano escolhido: o painel vai até hoje; o Fluxo de Caixa mostra o ano do seletor.

> [!DICA]
> Um mês com **Caixa no mês** negativo não é sempre um problema: pode ser o mês em que os sócios retiraram o lucro. A coluna **Fora da DRE** mostra isso separado do resultado.

## Perguntas comuns

**Recebi uma parcela com atraso. Em qual mês ela aparece?** No mês em que você marcou como recebida, com a data do recebimento que ficou gravada. Veja [Marcar como pago ou recebido](/ajuda/financeiro-pago-recebido).

**Os meses futuros estão zerados.** É o esperado: o Fluxo de Caixa só mostra o que já foi pago. As parcelas a vencer estão em A Receber & A Pagar.

**Como guardo o Fluxo de Caixa do ano?** Pelo botão **Exportar PDF**, no alto da aba: abre numa aba nova a folha A4 do ano escolhido — com o nome do escritório (e a logo, no plano Premium; nos outros, a marca do Tramo), o período, os cartões, o gráfico e a tabela dos 12 meses — e a janela de impressão do navegador já aparece. Escolha **Salvar como PDF** para ter o arquivo, ou a impressora. A impressão do navegador (Ctrl+P ou Cmd+P), com a aba aberta, também funciona.
