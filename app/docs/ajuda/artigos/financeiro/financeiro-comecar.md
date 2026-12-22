---
id: financeiro-comecar
titulo: Configuração inicial do Financeiro
resumo: A janela Configuração Inicial: a data de início do controle, o saldo inicial do caixa (o dinheiro no banco nessa data) e a margem.
modulo: financeiro
ordem: 2
papeis: [owner, admin]
plano:
rotas: [/financeiro]
palavras_chave: [configuração inicial, saldo inicial, data de início, data de início dos lançamentos, caixa inicial, começar o financeiro, margem esperada, configurar financeiro, saldo negativo]
relacionados: [financeiro-painel, financeiro-fluxo-de-caixa, financeiro-margem, financeiro-categorias, comece-categoria-e-template]
arquivos: [src/pages/financeiro/DashboardFinanceiro.tsx, src/services/configuracaoService.ts, src/services/financeiroService.ts, src/utils/dataDeCaixa.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Antes do primeiro lançamento, diga ao Tramo de onde o caixa parte. A janela **Configuração Inicial** fica no botão do mesmo nome, no alto do **Dashboard Financeiro**, e guarda três coisas: a data de início, o saldo inicial e a margem de lucro esperada.

## Passo a passo

1. No menu, abra **Financeiro › Dashboard Financeiro**.
2. Clique em **Configuração Inicial**.
3. Em **Data de Início dos Lançamentos**, escolha o dia em que o Tramo passa a controlar o seu caixa.
4. Em **Qual o saldo inicial do seu caixa?**, digite quanto havia no banco nesse dia. Pode ser negativo (por exemplo, -500). Ao entrar no campo (clique ou Tab), o valor fica selecionado e o que você digita o substitui.
5. Se o plano tiver a análise de horas, escolha o **Modo de configuração** da **Margem de Lucro Esperada** e preencha o valor. Veja [Margem de lucro esperada](/ajuda/financeiro-margem).
6. Clique em **Salvar Configuração**. A mensagem **Configurações salvas com sucesso!** confirma.

![A janela Configuração Inicial, com a data, o saldo e a margem](print:financeiro-comecar/01-configuracao-inicial)
*A data e o saldo valem para todos os planos; a margem é do Pro em diante.*

## O que a data de início e o saldo inicial fazem

A ideia é simples: **o saldo inicial é o dinheiro que havia no banco na data de início**. A partir dela, o Tramo soma o que foi pago e recebido; nada pago antes dela entra no caixa, porque já está dentro do saldo inicial.

- **Saldo Atual** do painel = saldo inicial + o que foi pago e recebido da data de início até hoje. O rodapé do cartão diz **Saldo inicial + o que foi pago de dd/mm/aaaa até hoje**. Sem data de início, o cartão diz **Saldo acumulado até hoje (sem data de início)** e soma tudo.
- **Fluxo de Caixa**: os meses inteiros anteriores à data de início aparecem como **antes do início do controle** e ficam fora do caixa acumulado; o **Dinheiro em Caixa Inicial** do ano parte do saldo inicial. O **Dinheiro em Caixa Final** é o mesmo número do Saldo Atual.
- **DRE**: mostra o histórico inteiro, inclusive os meses anteriores à data de início (o lucro não depende do caixa).
- **Margem de Lucro Esperada**: é a meta da aba **Horas** de cada projeto novo.

O campo aceita só um valor em reais. Um texto como "abc" é recusado com **Saldo inicial inválido.** e nada é gravado.

> [!ATENCAO]
> Se a janela abrir com o aviso **Não foi possível carregar a configuração atual — tentar de novo**, o botão de salvar fica desligado até a leitura funcionar. É de propósito: salvar sem ler gravaria valores em branco por cima dos seus.

> [!DICA]
> Começando no meio do ano? Ponha a data de início no primeiro dia do mês em que você passa a lançar tudo no Tramo, e o saldo do extrato naquele dia. O que aconteceu antes fica de fora do caixa, sem precisar cadastrar o passado.

## Perguntas comuns

**Posso mudar a data e o saldo depois?** Sim, na mesma janela. O Saldo Atual e o Fluxo de Caixa recalculam na hora.

**Lancei e paguei coisas com data anterior à data de início. Elas somem?** Não. Elas continuam nas telas Receitas e Despesas e na DRE. Só não entram no caixa (Saldo Atual e Fluxo de Caixa), porque o saldo inicial já as contém.

**Quem configura?** O Sócio Titular e o Administrador.
