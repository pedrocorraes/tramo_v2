---
id: financeiro-perguntas
titulo: Perguntas sobre o dinheiro
resumo: As dúvidas mais comuns do Financeiro: DRE × caixa, lançamento que não aparece, mês do pagamento, pró-labore e retirada, saldo, exportar.
modulo: financeiro
ordem: 23
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [perguntas financeiro, dúvidas financeiro, lucro diferente do caixa, despesa não aparece na dre, paguei em outro mês, pró-labore, retirada dos sócios, saldo não bate, exportar planilha, receita sem categoria, parcela atrasada]
relacionados: [financeiro-dre, financeiro-fluxo-de-caixa, financeiro-a-receber-a-pagar, financeiro-pago-recebido, financeiro-categorias]
arquivos: [src/components/finance/reports/DRE.tsx, src/services/reportService.ts, src/services/financeiroService.ts, src/utils/paymentDate.ts, src/utils/dataDeCaixa.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Respostas curtas para as perguntas que mais aparecem sobre o Financeiro. Cada uma aponta o artigo completo.

**Por que o lucro da DRE é diferente do dinheiro no caixa?**
A DRE mostra o resultado (receita menos custos e despesas); o Fluxo de Caixa mostra o dinheiro que entrou e saiu. Os dois usam só o que foi pago, no mês do pagamento, mas a DRE deixa de fora o que não é resultado: aportes, empréstimos, retiradas e transferências (grupo **Fora da DRE**). Por isso o lucro líquido de um mês e o caixa do mês podem ser diferentes: a diferença é o que entrou ou saiu fora da DRE. O exemplo com os números de julho está em [DRE](/ajuda/financeiro-dre).

**Lancei uma despesa e ela não aparece na DRE.**
Três causas, nesta ordem: ela está pendente (a DRE só conta o pago); a categoria principal dela é antiga e está sem **Grupo na DRE** (ela aparece na linha **Não classificadas**, com o nome da categoria); ou o grupo é **Fora da DRE**. Veja [Categorias financeiras](/ajuda/financeiro-categorias).

**Paguei em outro mês. Em qual mês aparece?**
Em tudo o que mostra o que já aconteceu — painel, Fluxo de Caixa, DRE, metas e relatórios em Pagos — no mês da **data do pagamento**. Na lista de Receitas e Despesas, no mês do vencimento, com **pago em dd/mm** ao lado. A data do pagamento é a do lançamento quando você marca a caixinha; ajuste pelo lápis se for outra. Veja [Marcar como pago ou recebido](/ajuda/financeiro-pago-recebido).

**Onde entra o meu pró-labore? E a retirada de lucro?**
O pró-labore vai na linha **5a. (−) Remuneração dos sócios** da DRE: lance como despesa em **Equipe › seu nome › Salário**, com a subcategoria da pessoa marcada **Remuneração dos sócios (para quem é sócio)** (o lápis dela em Categorias). A retirada de lucro vai no item **Distribuição de lucros**, embaixo do nome do sócio: ele é Fora da DRE, sai do caixa sem ser despesa.

**O Saldo Atual não é o saldo do banco.**
Ele soma o que está **marcado** como pago e recebido no Tramo, da **Data de Início dos Lançamentos** até hoje, mais o saldo inicial (o dinheiro que havia no banco na data de início). Parcelas recebidas e não marcadas, ou marcadas com data errada, fazem a diferença. É o mesmo número do **Dinheiro em Caixa Final** do Fluxo de Caixa. Veja [O painel do Financeiro](/ajuda/financeiro-painel).

**A parcela está atrasada e o painel não mostra.**
Os cartões **A Receber (Este Mês)** olham só o mês atual. O atraso de meses anteriores está no bloco **Contas a Receber**, logo abaixo, por categoria; e em **Relatórios › A Receber & A Pagar**, no cartão **Vencido**.

**Quero mudar a categoria de um lançamento.**
Depois de salvo, não dá. Exclua e lance de novo; para corrigir só o nome, renomeie em Categorias. Veja [O que dá para mudar num lançamento salvo](/ajuda/financeiro-editar-lancamento).

**A receita não criou a subcategoria do cliente.**
A receita só vai para **Tipo › Cliente › PROJETO** quando o cliente e o projeto foram escolhidos na lista. Receita digitada com nomes fora da lista fica avulsa. Veja [Lançar receitas](/ajuda/financeiro-receitas).

**Tenho programações no mês e o % da Meta diz "Sem meta neste mês".**
O programado não é meta. Defina a meta em **Financeiro › Orçamento** (pode ser igual ao programado). Veja [Orçamento e metas do mês](/ajuda/financeiro-orcamento-metas).

**Como exporto para a planilha?**
Ainda não disponível. O Fluxo de Caixa sai em PDF pelo botão **Exportar PDF**; os outros relatórios, pela impressão do navegador na aba do relatório.

**O cronômetro da equipe entra no Financeiro?**
Não como despesa. As horas viram custo na aba **Horas** do projeto e no desempenho de cada pessoa (horas × valor da hora). O salário é lançado em Despesas, pela categoria **Equipe**. Veja [A aba Horas do projeto](/ajuda/projetos-horas).

**O Gerente pode ver o Financeiro?**
Não. O grupo Financeiro é do Sócio Titular e do Administrador. Veja [Quem vê o Financeiro](/ajuda/financeiro-quem-ve).
