---
id: financeiro-a-receber-a-pagar
titulo: A Receber & A Pagar — o que ainda falta
resumo: O relatório A Receber & A Pagar: só os pendentes do ano, pelo vencimento, separados em Vencido e A vencer, com a previsão mês a mês.
modulo: financeiro
ordem: 16
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [a receber, a pagar, pendentes, vencido, a vencer, previsão de recebimentos, previsão de pagamentos, contas a receber, contas a pagar, inadimplência, atrasados]
relacionados: [financeiro-fluxo-de-caixa, financeiro-dre, financeiro-painel, financeiro-pago-recebido, financeiro-relatorios]
arquivos: [src/components/finance/reports/AReceberAPagar.tsx, src/services/reportService.ts, src/hooks/useReportData.ts, src/utils/dataDeCaixa.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

**A Receber & A Pagar** responde: **do que foi lançado no ano, quanto ainda falta entrar e sair?** É a segunda aba de **Financeiro › Relatórios**, em todos os planos, e é o relatório do que **vai acontecer**: só os lançamentos pendentes. O que já foi pago está no Fluxo de Caixa.

## O que entra

- **Só pendentes.** O topo da aba diz: **Só o que ainda não foi pago, pelo vencimento. O que já foi recebido ou pago está no Fluxo de Caixa.**
- **Pela data de vencimento** (a data do lançamento). O ano é o do seletor no alto. Programados dos meses seguintes entram como pendentes.
- **Vencido e a vencer, separados**: o que venceu antes de hoje e o que vence de hoje em diante.

![O relatório A Receber & A Pagar, com a coluna de receitas e a de despesas](print:financeiro-a-receber-a-pagar/01-a-receber-a-pagar)
*À esquerda as receitas, à direita as despesas; cada bloco com o total, o vencido e o a vencer.*

## Os números

**Receitas**
- **A Receber**: a soma das receitas do ano ainda pendentes.
- **Vencido**: as pendentes com vencimento antes de hoje (em vermelho quando há).
- **A vencer**: as pendentes com vencimento de hoje em diante.
- Embaixo, **N lançamentos pendentes em 2026, pelo vencimento.**
- **Previsão de Recebimentos**: um gráfico com o que está a receber em cada mês.

**Despesas**
- **A Pagar**, **Vencido**, **A vencer** e **Previsão de Pagamentos**, com a mesma regra.

## Onde este relatório difere dos outros

| | A Receber & A Pagar | Fluxo de Caixa | DRE |
|---|---|---|---|
| O que conta | só pendentes | só pagos | só pagos |
| Mês | do vencimento | do pagamento | do pagamento |
| Aportes e retiradas | entram | entram, à parte | ficam fora |

Por exemplo: uma parcela de cliente que venceu em julho e não foi marcada como recebida continua no mês de julho, como pendente, até alguém marcá-la; a despesa a pagar de julho, também. O relatório mostra o que está pendente agora, mês a mês, pelo vencimento.

> [!DICA]
> Para ver as contas vencidas de hoje por categoria, o **Dashboard Financeiro** é mais direto: os blocos **Contas a Pagar** e **Contas a Receber** listam tudo o que venceu e o que vence nos próximos 7 dias. Veja [O painel do Financeiro](/ajuda/financeiro-painel).

> [!ATENCAO]
> Para cobrar uma parcela vencida, abra **Financeiro › Receitas** no mês dela e procure a caixinha **Recebido** vazia. Este relatório mostra os totais; a lista mostra quem.

## Perguntas comuns

**Marquei uma parcela como recebida e o A Receber não caiu.** Confira o ano do seletor: a parcela conta no ano e no mês do vencimento dela. E recarregue a aba, se ela estava aberta em outra janela.

**Onde vejo o que já foi recebido no ano?** No **Fluxo de Caixa** (Receita Total) e na DRE. Este relatório só mostra o que falta.
