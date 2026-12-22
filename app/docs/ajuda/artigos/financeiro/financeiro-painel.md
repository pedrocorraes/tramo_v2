---
id: financeiro-painel
titulo: O painel do Financeiro
resumo: O Dashboard Financeiro: os cartões do mês pela data do pagamento, o Saldo Atual até hoje, as contas pendentes e a projeção de 30 dias.
modulo: financeiro
ordem: 3
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [dashboard financeiro, painel financeiro, saldo atual, receitas do mês, despesas do mês, a receber, a pagar, contas a pagar, contas a receber, projeção de fluxo de caixa, top despesas, vencidos, aportes e retiradas]
relacionados: [financeiro-comecar, financeiro-a-receber-a-pagar, financeiro-fluxo-de-caixa, financeiro-receitas, financeiro-despesas]
arquivos: [src/pages/financeiro/DashboardFinanceiro.tsx, src/services/financeiroService.ts, src/components/finance/AlertasPendentes.tsx, src/utils/dataDeCaixa.ts]
publico: sim
atualizado_em: 2026-10-31
aula:
---

O **Dashboard Financeiro** é a primeira tela do grupo Financeiro: um retrato do **mês atual** e do caixa. Ele sempre olha o mês do calendário de hoje; o seletor de mês das outras telas não vale aqui.

![O Dashboard Financeiro, com os cartões do mês, as contas pendentes e os gráficos](print:financeiro-painel/01-painel)
*No alto, o mês atual; no meio, as contas vencidas e a vencer; embaixo, os gráficos e as maiores despesas.*

## A regra das datas

O Financeiro inteiro segue uma regra só, e o painel é o melhor lugar para entendê-la:

- **O que já aconteceu** (Receitas e Despesas do Mês, o gráfico, as maiores despesas, o Saldo Atual) conta **só os lançamentos pagos, pela data do pagamento**. Uma despesa de setembro paga em outubro é despesa de outubro.
- **O que vai acontecer** (A Receber e A Pagar do mês, as contas pendentes, a projeção) conta **só os lançamentos pendentes, pelo vencimento**.

Um lançamento antigo, pago sem data de pagamento gravada, entra pelo vencimento.

## Os cartões

- **Receitas do Mês** e **Despesas do Mês**: a soma do que foi recebido e pago **neste mês, pela data do pagamento**. A porcentagem embaixo compara com o mês anterior (**vs mês anterior**). Aportes, retiradas, empréstimos e transferências (categorias do grupo **Fora da DRE**) não entram aqui: aparecem numa linha própria, logo abaixo dos cartões: **Aportes e retiradas do mês: R$ X — fora da DRE; não contam nas Receitas e Despesas do Mês, só no Saldo Atual.**
- **Saldo Atual**: o saldo inicial mais tudo o que foi recebido menos tudo o que foi pago, **da data de início até hoje**. O rodapé diz **Saldo inicial + o que foi pago de dd/mm/aaaa até hoje**. Fica vermelho se negativo. É o mesmo número do **Dinheiro em Caixa Final** do Fluxo de Caixa.
- **A Receber (Este Mês)** e **A Pagar (Este Mês)**: os lançamentos **pendentes** com vencimento no mês atual (inclusive os já vencidos dentro do mês), com **N lançamento(s) pendente(s)**. Os dois cartões só aparecem quando há algum valor.

## Contas a Pagar e Contas a Receber

Logo abaixo, dois blocos listam, por categoria principal, **tudo o que está vencido, de qualquer mês, mais o que vence nos próximos 7 dias**. Cada linha mostra a categoria, quantos lançamentos e o total. Quando não há nada, aparece **Nenhuma conta a pagar pendente** ou **Nenhuma conta a receber pendente**; sem nada dos dois lados, o bloco some.

É aqui que uma parcela atrasada de dois meses atrás aparece. Os cartões **A Receber (Este Mês)** e **A Pagar (Este Mês)** não a contam, porque olham só o mês atual.

## Gráficos e maiores despesas

- **Receitas vs Despesas**: as barras dos últimos 6 meses, só com o que foi pago, pelo mês do pagamento, sem o grupo Fora da DRE.
- **Projeção de Fluxo de Caixa (30 dias)**: parte do Saldo Atual e vai somando e descontando os lançamentos pendentes que vencem de hoje até daqui a 30 dias. A projeção é prudente: **o que já venceu e não foi pago entra hoje** (a linha diz **Hoje inclui o que já venceu e não foi pago: a pagar R$ X.**); **o que já venceu e não foi recebido fica fora** da linha, só no aviso **A receber vencido: R$ X — fora da projeção (não dá para contar com ele).** Embaixo, **Saldo Atual** e **Saldo Mínimo Previsto** (o ponto mais baixo da linha); se o mínimo ficar abaixo de zero, aparece **Saldo negativo previsto**.
- **Top Despesas do Mês**: os 5 maiores lançamentos de despesa pagos no mês atual, pela data do pagamento, com a categoria de cada um. O grupo Fora da DRE não entra.

## O que cada número conta

| Número | Pagos ou pendentes | Que data | Período |
|---|---|---|---|
| Receitas e Despesas do Mês | pagos (sem Fora da DRE) | pagamento | mês atual |
| Aportes e retiradas do mês | pagos (só Fora da DRE) | pagamento | mês atual |
| Saldo Atual | pagos (tudo) | pagamento | da data de início até hoje |
| A Receber / A Pagar (Este Mês) | pendentes | vencimento | mês atual |
| Contas a Pagar / a Receber | pendentes | vencimento | vencidos de qualquer data + 7 dias |
| Projeção (30 dias) | pendentes (a pagar vencido entra hoje; a receber vencido fica fora) | vencimento | de hoje a hoje + 30 |
| Top Despesas do Mês | pagos (sem Fora da DRE) | pagamento | mês atual |

> [!DICA]
> O botão **Configuração Inicial**, no alto, abre a data de início, o saldo inicial e a margem. Veja [Configuração inicial do Financeiro](/ajuda/financeiro-comecar).

> [!ATENCAO]
> Se uma leitura falhar, o painel mostra a faixa **Não foi possível carregar … — tentar de novo** em vez de zeros. Um cartão zerado de verdade é um mês sem movimento, não uma falha.

> [!CELULAR]
> No celular o painel é só consulta: o aviso **No celular o Financeiro é para consulta e para marcar o que foi pago. Para lançar e editar, use o computador.** aparece no alto de todas as telas do Financeiro. Veja [O Financeiro no celular](/ajuda/financeiro-celular).

## Perguntas comuns

**O Saldo Atual não é o saldo do banco.** Ele soma o que está **marcado** como pago e recebido no Tramo, da data de início até hoje, mais o saldo inicial. Parcelas recebidas e não marcadas, ou marcadas com a data errada, fazem a diferença. Confira as caixinhas em Receitas e Despesas.

**Uma parcela vencida no mês passado não aparece em A Receber (Este Mês).** O cartão olha só o mês atual. Ela está em **Contas a Receber**, logo abaixo, na categoria dela.

**Os sócios fizeram uma retirada e as Despesas do Mês não mudaram.** É o esperado: a retirada é do grupo Fora da DRE e aparece na linha **Aportes e retiradas do mês**. O Saldo Atual cai, porque o dinheiro saiu do caixa. Veja [DRE](/ajuda/financeiro-dre).
