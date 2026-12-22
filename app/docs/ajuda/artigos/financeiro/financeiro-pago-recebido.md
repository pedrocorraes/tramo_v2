---
id: financeiro-pago-recebido
titulo: Marcar como pago ou recebido
resumo: A caixinha Pago/Recebido, a data que fica gravada (a do lançamento, nunca depois de hoje), "hoje ou na data prevista" e onde ela manda.
modulo: financeiro
ordem: 6
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [marcar como pago, marcar como recebido, data do pagamento, data do recebimento, baixa, dar baixa, desmarcar, hoje ou na data prevista, recebido em, pago em, data de caixa]
relacionados: [financeiro-receitas, financeiro-despesas, financeiro-editar-lancamento, financeiro-dre, financeiro-fluxo-de-caixa]
arquivos: [src/pages/financeiro/Receitas.tsx, src/pages/financeiro/Despesas.tsx, src/utils/paymentDate.ts, src/hooks/usePaymentDateChoice.tsx, src/components/finance/PaymentDateChoiceModal.tsx, src/utils/dataDeCaixa.ts]
publico: sim
atualizado_em: 2026-10-31
aula:
---

Todo lançamento nasce com uma data de vencimento e, quando o dinheiro entra ou sai de verdade, ganha uma **data do pagamento** (ou do recebimento). É essa segunda data que decide em que mês o lançamento conta como "já aconteceu": no painel, no Fluxo de Caixa, na DRE, nas metas e nos relatórios. Marcar é um clique na caixinha; a data o Tramo decide por uma regra simples.

## Passo a passo

1. Abra **Financeiro › Receitas** ou **Despesas** e o mês do lançamento.
2. Na linha dele, marque a caixinha da coluna **Recebido** (ou **Pago**). A caixinha fica cinza um instante enquanto grava.
3. Passe o mouse sobre a caixinha marcada: a dica diz **Recebido em dd/mm/aaaa** ou **Pago em dd/mm/aaaa**. Se o pagamento foi em outro mês, a lista mostra **recebido em dd/mm** (ou **pago em dd/mm**) ao lado.

Para desfazer, desmarque a caixinha: o lançamento volta a pendente e a data do pagamento é apagada.

## Que data fica gravada

| Lançamento | Data do pagamento |
|---|---|
| Comum (lançado na linha ou pelo lápis) | a **data do lançamento**; se ela for no futuro, vale **hoje** |
| Programado com a data prevista hoje ou no futuro | **hoje**, sem perguntar |
| Programado com a data prevista já passada | o Tramo **pergunta** |

A pergunta é uma janela do Tramo: **Pago hoje (29/10) ou na data prevista (10/10)?** (em receita, **Recebido hoje … ou na data prevista …?**), com os botões **Na data prevista (10/10)** e **Pago hoje (29/10)**. Fechar a janela deixa a caixinha desmarcada.

![A pergunta "Pago hoje ou na data prevista" ao marcar um lançamento programado vencido](print:financeiro-pago-recebido/01-hoje-ou-na-data-prevista)
*A pergunta só aparece em lançamentos programados cuja data prevista já passou.*

Se a data certa é outra, abra o lançamento pelo lápis **Editar** e mude o campo **Data do recebimento** (ou **Data do pagamento**), que aparece quando a caixinha está marcada. O campo não aceita data depois de hoje. Veja [O que dá para mudar num lançamento salvo](/ajuda/financeiro-editar-lancamento).

## Onde a data do pagamento manda

A data do pagamento é a **data de caixa**. Tudo o que mostra "o que já aconteceu" usa o dia, o mês e o ano dela:

- o **Dashboard Financeiro** (Receitas e Despesas do Mês, o gráfico, as maiores despesas, o Saldo Atual);
- os cartões **Receitas Recebidas** e **Despesas Pagas** das telas Receitas e Despesas;
- o **Fluxo de Caixa** e a **DRE**: uma parcela vencida em agosto e recebida em 2 de setembro conta em setembro; uma despesa de dezembro paga em janeiro conta no ano seguinte;
- o **Realizado** das metas e do Orçamento Geral; os relatórios por categoria, cliente, projeto, item e fornecedor, quando o seletor está em **Pagos**.

O que mostra "o que vai acontecer" (A Receber & A Pagar, os cartões A Receber e A Pagar, as contas pendentes, a projeção) olha só os **pendentes**, pelo vencimento. A lista de Receitas e Despesas é o extrato do mês pelo vencimento.

No botão **Financeiro** do projeto, os botões **Receber** e **Desmarcar** gravam o mesmo que a caixinha de Receitas; a data do recebimento fica **hoje**.

> [!DICA]
> Marque o recebimento no dia em que ele acontece, e a data fica certa sozinha. Marcando dias depois, corrija a data pelo lápis: é ela que decide o mês de tudo o que já aconteceu.

> [!ATENCAO]
> Lançamentos pagos antes de o Tramo ter a data do pagamento (lançamentos antigos) contam pelo vencimento. Ao abrir um deles pelo lápis, o campo vem preenchido com a data do lançamento; salve para gravar.

## Perguntas comuns

**Marquei como pago por engano.** Desmarque a caixinha. A data do pagamento é apagada e o lançamento volta a pendente.

**Recebi uma parcela atrasada hoje e quero que conste a data real.** Marque a caixinha (a data gravada é a do lançamento) e depois, no lápis, ajuste **Data do recebimento** para hoje. A parcela passa a contar no mês de hoje no painel, no Fluxo de Caixa e na DRE; na lista, continua no mês do vencimento, com **recebido em dd/mm**.

**Marquei um lançamento programado e a pergunta não apareceu.** A data prevista dele é hoje ou está no futuro: a data gravada é hoje, sem perguntar.
