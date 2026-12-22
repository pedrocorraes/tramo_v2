---
id: financeiro-dre
titulo: DRE — quanto o escritório lucrou
resumo: A aba DRE, linha por linha: só o que foi pago, no mês do pagamento; a categoria define a linha; margens, "% da receita" e um exemplo.
modulo: financeiro
ordem: 17
papeis: [owner, admin]
plano: finance_dre
rotas: []
palavras_chave: [linha da pessoa, desde quando, histórico da linha, virou sócio, dre, demonstração do resultado, lucro, lucro líquido, resultado do mês, receita bruta, receita líquida, custos diretos, despesas operacionais, remuneração dos sócios, pró-labore, grupo na dre, resultado financeiro, fora da dre, margem bruta, margem líquida, % da receita]
relacionados: [financeiro-categorias, financeiro-fluxo-de-caixa, financeiro-a-receber-a-pagar, financeiro-pago-recebido, financeiro-perguntas]
arquivos: [src/components/finance/reports/DRE.tsx, src/utils/dreGroups.ts, src/services/reportService.ts, src/hooks/useReportData.ts, src/pages/financeiro/Relatorios.tsx, src/utils/dataDeCaixa.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A **DRE** (Demonstração do Resultado) responde a uma pergunta: **quanto o escritório lucrou em cada mês?** Ela parte da receita, desconta os impostos, os custos e as despesas, e chega ao **Lucro líquido do período**. Fica em **Financeiro › Relatórios**, aba **DRE**, com uma coluna por mês do ano escolhido, a coluna **Total** e a coluna **% da receita**.

## O que entra na DRE

A DRE do Tramo é **por caixa**: o próprio topo da aba diz **Por caixa: só lançamentos pagos, no dia, mês e ano do pagamento (sem data de pagamento, o vencimento), inclusive antes da data de início do controle.**

- **Só lançamentos marcados como pagos ou recebidos.** Um lançamento pendente não entra, mesmo vencido.
- **No mês e no ano da data do pagamento.** Uma despesa que venceu em julho e foi paga em agosto entra na coluna de agosto; uma despesa de dezembro de 2026 paga em janeiro de 2027 entra na DRE de 2027. Lançamento antigo sem data de pagamento entra pelo vencimento.
- **Inclusive antes da data de início do controle.** A DRE mostra o histórico inteiro; a data de início só vale para o caixa.
- **Receitas somam, despesas subtraem.** Cada lançamento vai para uma linha conforme o **Grupo na DRE** da categoria dele.

![A aba DRE dos Relatórios, com as linhas e uma coluna por mês](print:financeiro-dre/01-dre)
*A DRE de 2026 do escritório de demonstração. Cada linha soma os lançamentos pagos do mês pelo grupo da categoria.*

## As linhas, na ordem da tela

| Linha | O que soma |
|---|---|
| **1. Receita bruta** | as receitas pagas das categorias com o grupo **Receita bruta** |
| **2. (−) Deduções e impostos sobre a receita** | as despesas pagas do grupo **Deduções e impostos sobre a receita** (DAS, ISS, retenções) |
| **3. = Receita líquida** | linha 1 − linha 2 |
| **4. (−) Custos diretos (dos projetos)** | as despesas pagas do grupo **Custos diretos (dos projetos)** |
| **5. = Lucro bruto** | linha 3 − linha 4 |
| **Margem bruta %** | lucro bruto ÷ receita líquida |
| **5a. (−) Remuneração dos sócios** | as despesas pagas do grupo **Remuneração dos sócios** |
| **6. (−) Despesas operacionais** | as despesas pagas do grupo **Despesas operacionais** |
| **7. = Resultado operacional** | linha 5 − linha 5a − linha 6 |
| **8. (±) Resultado financeiro** | receitas menos despesas do grupo **Resultado financeiro (juros, tarifas, rendimentos)**; pode ser negativo |
| **9. = Lucro líquido do período** | linha 7 + linha 8 |
| **Margem líquida %** | lucro líquido ÷ receita líquida |

As linhas de resultado (3, 5, 7 e 9) ficam destacadas; valores negativos em vermelho; zero aparece como **—**. A coluna **% da receita** é o total da linha dividido pela receita líquida do ano.

**Clique numa linha de entrada ou saída** (1, 2, 4, 5a, 6, 8) e ela abre, com **↳**, as categorias que a compõem, com os valores por mês: a categoria que define o grupo (por exemplo, **Equipe › Ana** na linha 5a; **Equipe** e **Custos de projetos** na linha 4).

Duas linhas podem aparecer embaixo, em amarelo, fora da conta:

- **Fora da DRE (só no caixa)**: o dinheiro que entrou ou saiu mas não é resultado (aporte dos sócios, empréstimo, retirada e distribuição de lucros, transferência). Aparece no Fluxo de Caixa, não no lucro.
- **Não classificadas (fora do resultado acima)**, com os nomes das categorias: lançamentos pagos de categorias antigas sem **Grupo na DRE**. Abaixo da tabela, o aviso diz o total que ficou fora e leva a Categorias.

O **?** ao lado do título abre a explicação de como ler; o botão **Atualizar** relê os lançamentos e as categorias — útil quando a DRE está aberta em outra aba do navegador e uma categoria mudou de grupo.

## Como uma categoria vai parar numa linha

Cada categoria tem o campo **Grupo na DRE**, em **Financeiro › Categorias**. A regra parte do lançamento e sobe:

- vale o grupo da categoria **mais específica** do lançamento (o item, se tiver o seu);
- se ela está em branco (**Herda da categoria principal**), vale o grupo da categoria acima, até a raiz;
- a raiz é sempre classificada (o campo é obrigatório); as raízes antigas sem grupo vão para **Não classificadas** até serem classificadas.

As categorias que o Tramo cria sozinho já nascem classificadas: as de receita como **Receita bruta** (e **Aportes dos sócios** como Fora da DRE); **Equipe** como **Custos diretos (dos projetos)**; **Operacionais e Administrativos**, **Software e Tecnologia** e **Marketing e Comercial** como **Despesas operacionais**; **Impostos e Serviços Fiscais** como **Deduções e impostos sobre a receita**.

**As pessoas da Equipe** seguem o papel: o Sócio Titular e os Sócios em **Remuneração dos sócios**; os outros na linha da Equipe (**Custos diretos**). Vale para tudo o que a pessoa recebe (salário, 13º, férias…), salvo os itens marcados como Fora da DRE. O item **Distribuição de lucros**, que cada sócio ganha embaixo do nome, é Fora da DRE: a retirada sai do caixa sem ser despesa.

**A linha de uma pessoa tem histórico.** Quando alguém vira Sócio, ou deixa de ser, a troca vale **a partir daquele dia**: cada pagamento da pessoa entra na linha que valia **na data em que foi pago**. Os meses anteriores não mudam. Veja [Categorias financeiras](/ajuda/financeiro-categorias#a-linha-da-dre-de-cada-pessoa).

Já mudar o **Grupo na DRE** de uma categoria (que não é de pessoa) recalcula a DRE na hora, inclusive os meses passados.

## DRE, Fluxo de Caixa e A Receber & A Pagar

| | O que mostra | O que conta | Que data usa |
|---|---|---|---|
| **DRE** | quanto o escritório lucrou | só pagos; aportes, retiradas e empréstimos ficam fora; o histórico inteiro | a data do pagamento |
| **Fluxo de Caixa** | quanto dinheiro entrou e saiu de fato, e o caixa acumulado | só pagos, a partir da data de início; aportes e retiradas numa coluna à parte | a data do pagamento |
| **A Receber & A Pagar** | o que ainda falta entrar e sair | só pendentes, vencidos e a vencer | a data de vencimento |

O lucro da DRE e o **Resultado** do Fluxo de Caixa são o mesmo número no mês; o **Caixa no mês** do Fluxo acrescenta o Fora da DRE. Veja [Fluxo de Caixa](/ajuda/financeiro-fluxo-de-caixa) e [A Receber & A Pagar](/ajuda/financeiro-a-receber-a-pagar).

## Exemplo: julho de 2026 do escritório de demonstração

![A DRE de 2026 com a coluna de julho](print:financeiro-dre/02-julho)
*As linhas da DRE mês a mês; a coluna de julho tem os números do exemplo.*

Em julho de 2026, o Traço Vivo tinha 28 lançamentos pagos com data de pagamento em julho. Agrupados pelo **Grupo na DRE** da categoria:

**Receita bruta — R$ 110.250,00**

| Data | Lançamento | Valor |
|---|---|---|
| 01/07 | Parcela 2/4 — Apto Cavalcanti | 6.000,00 |
| 01/07 | Parcela 6/10 — Sede Almeida Incorporadora | 19.500,00 |
| 05/07 | Parcela 2/8 — Residência Lemos | 7.750,00 |
| 10/07 | Parcela 1/5 — Cobertura Menezes | 7.600,00 |
| 10/07 | Parcela 2/8 — Área Comum Jardins do Sul | 11.000,00 |
| 14/07 | Parcela 3/8 — Residência Machado | 8.000,00 |
| 15/07 | Parcela 1/4 — Cobertura Bosque Alto | 9.000,00 |
| 19/07 | Parcela 3/5 — Studio Prado | 6.400,00 |
| 20/07 | Comissão da Marcenaria Horizonte (Cobertura Bosque Alto) | 1.250,00 |
| 20/07 | Parcela 6/8 — Residência Salgado | 7.250,00 |
| 25/07 | Parcela 1/6 — Sala Comercial NovaTech | 7.000,00 |
| 31/07 | Parcela 7/10 — Sede Almeida Incorporadora | 19.500,00 |

**Deduções e impostos — R$ 1.420,00**: DAS do Simples Nacional de julho (20/07).

**Custos diretos (dos projetos) — R$ 19.798,00**: os três salários da equipe (R$ 7.800,00 + R$ 4.200,00 + R$ 6.500,00, categoria **Equipe**), as três plotagens (a do estudo preliminar da Residência Albuquerque, R$ 180,00; a da Residência Lemos, R$ 380,00; a da Residência Machado, R$ 620,00) e a RRT da Cobertura Bosque Alto (R$ 118,00), todas na categoria **Custos de projetos**.

**Remuneração dos sócios — R$ 9.500,00**: a retirada mensal do Sócio Titular (subcategoria dele em **Equipe**).

**Despesas operacionais — R$ 6.539,90**: aluguel de julho (R$ 4.200,00), assinatura do software de projeto (R$ 890,00), internet (R$ 249,90) e os honorários do contador de **junho**, pagos em 03/07 (R$ 1.200,00).

**Resultado financeiro — +R$ 262,55**: rendimento da aplicação (+R$ 312,45) e tarifa de manutenção da conta (−R$ 49,90).

**Fora da DRE — −R$ 15.000,00**: a distribuição de lucros do semestre (categoria **Aportes e retiradas**).

A conta, de cima para baixo:

| Linha | Conta | Resultado |
|---|---|---|
| 1. Receita bruta | | 110.250,00 |
| 2. (−) Deduções e impostos | | 1.420,00 |
| 3. = Receita líquida | 110.250,00 − 1.420,00 | 108.830,00 |
| 4. (−) Custos diretos | | 19.798,00 |
| 5. = Lucro bruto | 108.830,00 − 19.798,00 | 89.032,00 |
| 5a. (−) Remuneração dos sócios | | 9.500,00 |
| 6. (−) Despesas operacionais | | 6.539,90 |
| 7. = Resultado operacional | 89.032,00 − 9.500,00 − 6.539,90 | 72.992,10 |
| 8. (±) Resultado financeiro | 312,45 − 49,90 | 262,55 |
| 9. = Lucro líquido do período | 72.992,10 + 262,55 | **73.254,65** |

É o que a coluna **Jul** da tela mostra. Três lançamentos de julho ficaram **de fora**, de propósito:

- a maquete do Café Vértice (R$ 1.800,00, vencida em 25/07) e duas parcelas de clientes (R$ 6.500,00 e R$ 6.000,00): **pendentes**, não entram até serem marcadas;
- os honorários do contador de **julho** (R$ 1.200,00, vencimento 10/07): pagos em 03/08, entram na coluna **Ago**.

> [!DICA]
> O rodapé de cada linha é a coluna **Total**, que soma os 12 meses. Para comparar com o contador, use o mesmo critério: ele costuma trabalhar por competência (vencimento), e a DRE do Tramo é por caixa.

> [!ATENCAO]
> Uma DRE aberta em outra aba do navegador não muda sozinha quando você troca o grupo de uma categoria. Clique em **Atualizar**.

## Perguntas comuns

**Tornei alguém Sócio e os meses passados não mudaram.** É o esperado: a troca vale a partir do dia em que foi feita. Os pagamentos de antes continuam na linha da Equipe; os de depois entram em Remuneração dos sócios. No lápis da pessoa, em Categorias, o **Histórico** mostra desde quando cada linha vale.

**Lancei uma despesa e ela não aparece na DRE.** Ou ela ainda está pendente (marque como paga), ou a categoria raiz dela é antiga e está sem **Grupo na DRE** (ela aparece na linha **Não classificadas**), ou o grupo é **Fora da DRE**.

**Onde entra o meu pró-labore?** Na linha **5a. (−) Remuneração dos sócios**: a subcategoria da pessoa em **Equipe** precisa estar com essa linha. Clique no lápis dela em Categorias e escolha **Remuneração dos sócios (para quem é sócio)**. A retirada de lucro vai no item **Distribuição de lucros**, que fica fora da DRE.

**A DRE do ano fecha com o Fluxo de Caixa?** O **Resultado** do Fluxo de Caixa é o **Lucro líquido** da DRE; o **Caixa no mês** acrescenta a linha **Fora da DRE**. No exemplo, 73.254,65 − 15.000,00 = 58.254,65, que é o **Caixa no mês** de julho no Fluxo de Caixa.
