---
id: metricas-visao
titulo: Métricas comerciais
resumo: A página Métricas: o período (Este mês, Este ano, Tudo), os seis cartões e os gráficos de projetos iniciados e do portfólio.
modulo: metricas
ordem: 1
papeis: [owner, admin, manager]
plano: metrics
rotas: [/metricas]
palavras_chave: [métricas, métricas comerciais, projetos iniciados, propostas abertas, propostas recusadas, propostas perdidas, convertidas, taxa de conversão, portfólio por categoria, portfólio por template, este mês, este ano, tudo]
relacionados: [metricas-como-conta, conceito-ciclo-do-projeto, projetos-perdida-arquivar-excluir, projetos-criar, conceito-planos]
arquivos: [src/pages/Metricas.tsx, src/utils/proposalAccess.ts, src/services/projectService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

**Métricas** é a página dos números comerciais: quantos projetos começaram, quantas propostas estão abertas, quantas viraram contrato e quantas foram recusadas. Fica no menu, para a gestão, no plano Premium.

## A página

![A página Métricas Comerciais, com o período e os seis cartões](print:metricas-visao/01-metricas)
*No alto, o seletor de período; depois os cartões e, embaixo, os gráficos.*

- **Período**: **Este mês**, **Este ano** (o padrão) ou **Tudo**. Cada cartão diz embaixo a que período se refere ("em outubro de 2026", "em 2026", "desde o início") ou **agora**, quando é uma foto do momento.
- Ao lado do título, **N projetos ativos · de M cadastrados**: os ativos são os em andamento e em acompanhamento (sem propostas abertas ou recusadas e sem arquivados); os cadastrados somam tudo, inclusive propostas, recusadas e arquivados.

## Os cartões

| Cartão | O que conta |
|---|---|
| **Projetos iniciados** | projetos (não propostas) cuja data de início cai no período — **Pela data de início (ou de cadastro, se vazia)** |
| **Propostas Abertas** | propostas sem contrato fechado, **agora** |
| **Propostas Recusadas** | propostas marcadas como recusadas no período |
| **Convertidas** | propostas com contrato fechado no período, e a **taxa de conversão** |
| **Em Andamento** | projetos em andamento, **agora** |
| **Acompanhamento** | projetos em acompanhamento, **agora** |

A conta exata de cada um está em [Como cada número é contado](/ajuda/metricas-como-conta).

## Os gráficos

- **Projetos Iniciados por Dia** (em **Este mês**) ou **por Mês** (em **Este ano** e **Tudo**; em **Tudo**, os últimos 36 meses).
- **Portfólio por Categoria**: quantos projetos ativos em cada tipo (a categoria de receita do projeto), **agora**; a legenda traz todas as categorias, com o número e a porcentagem (as fatias menores que 3% ficam em **Outras**).
- **Portfólio por Template**: quantos projetos ativos em cada Template de processo, **agora**, com **Sem template** para os que não têm.

Os dois portfólios não mudam com o período e contam só os projetos ativos (sem propostas abertas, recusadas e arquivados).

> [!DICA]
> A **Data de início** do projeto é o que faz o cartão **Projetos iniciados** contar certo. Preencha-a no **Novo Projeto**; o **Fechar Contrato** grava a data do fechamento se ela estiver vazia.

> [!QUEM-PODE]
> O Sócio Titular, o Administrador e o Gerente veem as Métricas. No plano sem a função, a gestão vê o cadeado **Métricas · Disponível no plano Premium**.

## Perguntas comuns

**As Métricas mostram valores em reais?** Não. A página conta projetos e propostas; o dinheiro está no Financeiro.

**Mudei para Este mês e os portfólios não mudaram.** É o esperado: os dois gráficos de portfólio são sempre uma foto de agora.
