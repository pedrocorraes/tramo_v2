---
id: financeiro-relatorios
titulo: Relatórios financeiros
resumo: A página Relatórios Financeiros: as 13 abas, o ano, o seletor Pagos/Pendentes/Todos, o que cada relatório conta, o plano e a exportação.
modulo: financeiro
ordem: 14
papeis: [owner, admin]
plano:
rotas: [/financeiro/relatorios]
palavras_chave: [exportar pdf, imprimir relatório, relatórios, relatórios financeiros, fluxo de caixa, a receber, dre, orçamento geral, receita por categoria, receita por cliente, receita por projeto, receita por fornecedor, despesas por categoria, despesas por item, despesas por projeto, despesa por fornecedor, pagos pendentes todos, exportar, planilha, excel]
relacionados: [financeiro-fluxo-de-caixa, financeiro-a-receber-a-pagar, financeiro-dre, financeiro-relatorios-receitas, financeiro-relatorios-despesas]
arquivos: [src/pages/financeiro/Relatorios.tsx, src/hooks/useReportData.ts, src/services/reportService.ts, src/components/ui/PieWithLegend.tsx, src/utils/financeChartColors.ts, src/pages/financeiro/FluxoDeCaixaPrint.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

**Financeiro › Relatórios** reúne 13 relatórios em abas. Dois deles existem em todos os planos; os outros são do Pro em diante.

## A página

![A página Relatórios Financeiros, com as abas e o seletor de ano](print:financeiro-relatorios/01-relatorios)
*As abas correm de lado; a aba aberta fica sublinhada. À direita, o ano e, nos relatórios que o têm, o seletor Pagos / Pendentes / Todos.*

- **Ano**: a lista começa no ano em que o Financeiro começou (o da **data de início** da configuração inicial, ou o do primeiro lançamento, se houver algum antes) e vai até o ano que vem, ou até o ano do último lançamento previsto (a última parcela de um parcelado), se for mais longe: nenhum lançamento fica fora. Abre no ano atual. Para "o que já aconteceu" o ano é o da data do pagamento; para "o que vai acontecer", o do vencimento.
- **Pagos / Pendentes / Todos**: aparece nos oito relatórios por categoria, cliente, projeto, item e fornecedor. Começa em **Pagos**. Embaixo das abas, uma linha explica a escolha: **Mostrando: só os pagos, pela data do pagamento**, **só os pendentes, pelo vencimento** ou **pagos (pela data do pagamento) e pendentes (pelo vencimento)**. Os outros relatórios decidem sozinhos o que somam.
- Uma aba fora do plano aparece com um cadeado; aberta, mostra **Disponível no plano Pro** e o botão **Conhecer os planos**.

## As abas

| Aba | Responde | Conta | Plano |
|---|---|---|---|
| **Fluxo de Caixa** | quanto dinheiro entrou e saiu | só pagos, pela data do pagamento, a partir da data de início | todos |
| **A Receber & A Pagar** | o que ainda falta entrar e sair | só pendentes, pelo vencimento (vencido e a vencer) | todos |
| **Orçamento Geral** | o escritório bateu a meta de cada mês? | metas × pagos pela data do pagamento | Pro |
| **Orçamento p/ Categoria** | as metas por categoria contra o realizado | metas por categoria × pagos nos meses com meta | Pro |
| **Receita por Categoria** | de onde vem a receita | pelo seletor; por categoria principal, aberta por Cliente › Projeto | Pro |
| **Despesa por Categoria** | para onde vai a despesa | pelo seletor; por categoria principal | Pro |
| **Receita por Cliente** | quanto cada cliente rendeu | pelo seletor; mês a mês, com a comissão numa sub-linha | Pro |
| **Receita por Projeto** | quanto cada projeto rendeu | pelo seletor; receita e comissão separadas | Pro |
| **Receita por Fornecedor** | quanto cada fornecedor rendeu em comissões | pelo seletor; só receitas com fornecedor | Pro |
| **Despesa por Item** | quanto cada despesa e item custou | pelo seletor; mês a mês | Pro |
| **Despesa por Projeto** | quanto cada projeto custou | pelo seletor; só com projeto | Pro |
| **Despesa por Fornecedor** | quanto foi pago a cada fornecedor | pelo seletor; só despesas pagas a um fornecedor do cadastro | Pro |
| **DRE** | quanto o escritório lucrou | só pagos, pela data do pagamento, por grupo da categoria | Pro (função própria) |

Cada um tem o seu artigo: [Fluxo de Caixa](/ajuda/financeiro-fluxo-de-caixa), [A Receber & A Pagar](/ajuda/financeiro-a-receber-a-pagar), [DRE](/ajuda/financeiro-dre), [os relatórios de receita](/ajuda/financeiro-relatorios-receitas), [os de despesa](/ajuda/financeiro-relatorios-despesas) e [os de orçamento](/ajuda/financeiro-relatorios-orcamento).

## O que vale para todos

- **Fora da DRE à parte.** Aportes, retiradas, empréstimos e transferências não entram nas pizzas, nos rankings nem nos totais dos relatórios de receita e despesa: cada um mostra o valor numa linha própria, como **Fora da DRE (aportes e retiradas): R$ 15.000,00 — não entra na pizza nem no total.**
- **As pizzas** mostram o rótulo só nas fatias de 3% ou mais; as menores vão para **Outras**, e a legenda traz o valor e a porcentagem de cada fatia.
- **As cores**: receita sempre em verde, despesa sempre em vermelho (nas pizzas, tons da mesma cor); o que não é receita nem despesa (Meta, caixa, a linha do zero) em cinza ou na tinta do texto.
- **As linhas das tabelas** têm um fundo por nível (cliente, projeto, despesa, item), e a linha aberta ou sob o mouse fica um tom mais forte. No modo escuro, os mesmos tons ficam escuros, com o texto claro e legível; a primeira coluna acompanha a cor da linha.

![O relatório Despesa por Projeto no modo escuro, com um cliente aberto](print:financeiro-relatorios/02-escuro)
*No modo escuro: a linha do cliente aberta, os projetos e as despesas embaixo, cada nível num tom.*
- **Leitura completa.** Os relatórios leem todos os lançamentos do período, em páginas. Se uma leitura falhar, aparece a faixa **Não foi possível carregar … — tentar de novo**, nunca um relatório vazio por engano.

## Exportar PDF e imprimir

No **Fluxo de Caixa**, o botão **Exportar PDF** abre numa aba nova a folha A4 pronta, com o nome do escritório, o ano, o período, os cartões, o gráfico e a tabela, e chama a impressão do navegador: escolha **Salvar como PDF** para ter o arquivo. Veja [Fluxo de Caixa](/ajuda/financeiro-fluxo-de-caixa).

Para os outros relatórios, use a impressão do navegador (Ctrl+P ou Cmd+P) com a aba aberta: a folha sai com o nome do relatório e o ano, sem o menu e sem os filtros.

> [!CELULAR]
> No celular os relatórios abrem, com as abas correndo de lado e os cartões um embaixo do outro. As tabelas largas rolam de lado.

## Perguntas comuns

**Os totais de dois relatórios não batem.** Quase sempre é o seletor ou o grupo Fora da DRE: confira se os dois estão em **Pagos**, e lembre que a DRE deixa os aportes e retiradas fora do lucro. A tabela acima diz o que cada um conta.

**Não vejo a aba DRE.** A DRE é uma função própria do plano (Pro em diante). Sem ela, a aba aparece com o cadeado.
