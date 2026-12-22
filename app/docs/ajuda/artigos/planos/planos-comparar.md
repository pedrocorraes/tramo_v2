---
id: planos-comparar
titulo: "Os planos: Basic, Pro e Premium"
resumo: A página Planos do Tramo (Conhecer os planos): o que entra em cada plano, os limites de usuários e de convidados, e o plano do escritório.
modulo: planos
ordem: 1
papeis: [owner, admin, manager]
plano:
rotas: [/planos]
palavras_chave: [planos, basic, pro, premium, conhecer os planos, planos do tramo, o que entra no plano, comparar planos, funções por plano, limites do plano]
relacionados: [conceito-planos, planos-cadeado, planos-limites, planos-teste-carencia, config-assinatura]
arquivos: [src/pages/Plans.tsx, src/config/plans.ts]
publico: depois
atualizado_em: 2026-12-13
conferir: [P18]
aula:
---

O Tramo tem três planos: **Basic**, **Pro** e **Premium**. A página **Planos do Tramo** mostra o que entra em cada um e o plano em que o escritório está. Ela não cobra nem troca o plano: isso é feito pela plataforma de assinatura.

## Abrir a página

Clique em **Conhecer os planos**, em qualquer cadeado, ou na aba **Assinatura** de Configurações. No alto, **Seu escritório está no plano …**; o cartão do plano atual leva o selo **Seu plano**. Cada plano inclui tudo o que o anterior tem.

![A página Planos do Tramo, com os três cartões e o selo Seu plano](print:planos-comparar/01-planos)
*O que o escritório já tem aparece com ✓; o que depende de outro plano, com o cadeado.*

## O que entra em cada plano

**Basic** — gestão de projetos, tarefas, equipe e o financeiro do dia a dia:

- captura de horas (cronômetro, ponto, hora manual e jornada);
- cronograma do projeto;
- briefing padrão;
- Financeiro básico (receitas, despesas, fluxo de caixa, a receber e a pagar);
- aba Obra do projeto (etapas, andamento e atas);
- arquivos do projeto.

**Pro** — tudo do Basic, mais:

- análise de horas (desempenho, custo, margem e valor/hora);
- Cronograma Geral;
- modelos de briefing personalizados;
- Orçamento e metas;
- relatórios avançados e DRE;
- portal do cliente, com os arquivos e o Financeiro (recibos) no portal;
- diário de obra e roteiros de obra;
- Escritório (setores);
- fornecedores.

**Premium** — tudo do Pro, mais:

- proposta rápida e funil de vendas;
- pré-dimensionamento;
- Métricas;
- portal do construtor;
- obra compartilhada no portal;
- tema e logo do escritório.

## Limites

| | Basic | Pro | Premium |
|---|---|---|---|
| Usuários (equipe) | 2 | 5 | 10 |
| Clientes no portal, por projeto | 0 | 2 | 2 |
| Construtores no portal, por projeto | 0 | 0 | 1 |
| Projetos e clientes | sem limite | sem limite | sem limite |

Pro e Premium têm pacotes de usuários a mais; o número que vale para o escritório é o da licença e aparece em **Equipe** e na aba **Assinatura**. Veja [Limites de usuários e de convidados](/ajuda/planos-limites).

> [!QUEM-PODE]
> A página é da gestão: Sócio Titular, Administrador e Gerente. Coordenador e Colaborador não veem cadeado nem a página.

> [!DICA]
> O que o plano não inclui continua guardado: ao mudar de plano, o acesso some e o dado fica. Veja [Planos e licença](/ajuda/conceito-planos).

## Perguntas comuns

**Como contrato ou mudo de plano?** Pela plataforma de assinatura do Tramo, com o Sócio Titular. Enquanto ela não está ligada, fale com o suporte. Esta Central não trata de preços.

**O plano mudou e uma tela sumiu.** Ela está com o cadeado. O que estava nela continua guardado e volta com o plano. Veja [O cadeado](/ajuda/planos-cadeado).

**Quantos usuários o escritório ainda pode ter?** Em **Equipe**, o contador **Usuários: N de M**.
