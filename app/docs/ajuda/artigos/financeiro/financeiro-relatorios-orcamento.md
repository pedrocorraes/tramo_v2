---
id: financeiro-relatorios-orcamento
titulo: Relatórios de orçamento: Orçamento Geral e Orçamento p/ Categoria
resumo: Orçamento Geral (a meta de cada mês contra o pago) e Orçamento p/ Categoria (as metas por categoria contra o pago). Sem meta, sem %.
modulo: financeiro
ordem: 20
papeis: [owner, admin]
plano: finance_reports_advanced
rotas: []
palavras_chave: [orçamento geral, orçamento por categoria, meta atingida, meta de receita, meta de despesas, realizado, % da meta, meses com meta, sem meta]
relacionados: [financeiro-orcamento-metas, financeiro-programados, financeiro-relatorios, financeiro-categorias]
arquivos: [src/components/finance/reports/OrcamentoGeral.tsx, src/components/finance/reports/OrcamentoPorCategoria.tsx, src/services/reportService.ts, src/utils/metaDoMes.ts]
publico: sim
atualizado_em: 2026-11-14
aula:
---

Duas abas de **Financeiro › Relatórios** comparam as metas com o que aconteceu. As duas usam só as **metas definidas** em **Financeiro › Orçamento**: o programado é informação própria e nunca entra como meta. O realizado é sempre o que foi **pago, pela data do pagamento**. As duas são do plano Pro em diante.

## Orçamento Geral

Responde **o escritório bateu a meta de cada mês?** Tem um bloco **Receita** e um bloco **Despesas**, cada um com a rosca, três cartões, o gráfico e a tabela mês a mês.

- **Meta**: a meta do mês (geral ou a soma das metas por categoria). Um mês **sem meta** mostra **Sem meta** na tabela, sem diferença nem porcentagem, e fica fora do total.
- **Realizado**: só os lançamentos **pagos** no mês, pela data do pagamento.
- **Diferença** = realizado − meta; **%** = realizado ÷ meta.
- Os cartões **Meta de Receita (até Outubro)** (ou **Meta de Despesas**), **Realizado** e **Diferença (R$)** somam só os meses já decorridos que têm meta. Embaixo deles: **Sem meta em Jan, Fev… — fora do total e do %** e **Nos meses sem meta: R$ X (fora do %)**. Os meses que ainda vêm ficam numa linha à parte.
- A legenda no alto: **Meta atingida**, **Alerta (90-100%)**, **Abaixo da meta** e **Sem meta — o mês fica fora do %**. Em receita, bater a meta é ficar em 100% ou mais; em despesa, é ficar em 90% ou menos.
- O filtro **Todas as categorias** troca para uma categoria principal: a meta passa a ser a daquela categoria (quando a meta do mês é por categoria; a meta geral, "não dividida por categoria", fica fora) e o realizado, o pago naquela categoria.

![O relatório Orçamento Geral, bloco Receita, com a rosca, os cartões e a tabela](print:financeiro-relatorios-orcamento/01-orcamento-geral)
*Julho tem meta por categoria; outubro tem meta geral; os outros meses aparecem como Sem meta.*

No escritório de demonstração, julho de 2026 tem meta de receitas por categoria (R$ 111.000,00 no total) e realizado de R$ 110.250,00: 99%, faixa **Alerta (90-100%)**.

## Orçamento p/ Categoria

Responde **cada categoria com meta chegou lá?**

- Entram só as categorias que têm **meta por categoria** em algum mês do período (no ano corrente, até o mês atual). A coluna **Meses com meta** diz quais.
- **Meta**: a soma das metas da categoria nesses meses. **Realizado**: o pago na categoria, pela data do pagamento, **nos mesmos meses**.
- Cartões: **Categorias com meta**, **Despesas acima da meta** (as que passaram do limite) e **Receitas abaixo da meta** (as que ainda não chegaram).
- Gráfico **Meta vs Realizado por Categoria** (a meta em cinza; o realizado em verde nas receitas e vermelho nas despesas) e a tabela **Detalhamento** (**Categoria**, **Meses com meta**, **Meta**, **Realizado**, **Diferença**, **%**).

No escritório de demonstração, com as metas de julho, aparecem 6 categorias: Projeto de Arquitetura R$ 70.000,00 × R$ 73.000,00 (104,3%), Projeto de Interiores R$ 40.000,00 × R$ 36.000,00 (90%), Comissões de fornecedores R$ 1.000,00 × R$ 1.250,00 (125%), Equipe R$ 30.000,00 × R$ 28.000,00 (93,3%), Operacionais e Administrativos R$ 5.000,00 × R$ 5.649,90 (113%) e Custos de projetos R$ 2.000,00 × R$ 1.298,00 (64,9%: as três plotagens e a RRT).

![O relatório Orçamento p/ Categoria](print:financeiro-relatorios-orcamento/02-orcamento-por-categoria)
*Cada categoria com meta: a meta, o realizado e o percentual.*

> [!ATENCAO]
> Uma meta **geral** (um valor só para o mês) não se divide por categoria e não entra no **Orçamento p/ Categoria**. Para acompanhar categoria por categoria, defina a meta **Por Categoria**. Veja [Orçamento e metas do mês](/ajuda/financeiro-orcamento-metas).

> [!DICA]
> Os lançamentos programados do mês continuam visíveis em **Financeiro › Orçamento**, no cartão **Programado**, como informação própria. Se quiser que eles valham como meta, defina a meta com esse valor.

## Perguntas comuns

**A rosca passou de 100% e o anel continua cheio.** O anel para em 100%; o número continua subindo.

**Defini a meta de outubro e o Orçamento p/ Categoria não mudou.** Se a meta foi geral, ela não aparece aqui (só no Orçamento Geral). Se foi por categoria, confira se o relatório está no ano certo.
