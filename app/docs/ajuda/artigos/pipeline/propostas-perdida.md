---
id: propostas-perdida
titulo: Proposta recusada
resumo: Marcar como Recusada e Restaurar Proposta, o filtro Recusadas em Meus Projetos e no Pipeline, o que fica guardado e como as Métricas contam.
modulo: pipeline
ordem: 6
papeis: [owner, admin, manager]
plano: crm_funnel
rotas: []
palavras_chave: [proposta recusada, marcar como recusada, proposta perdida, marcar como perdida, restaurar proposta, perdemos o cliente, negociação perdida, filtro recusadas, excluir proposta, conversão]
relacionados: [projetos-perdida-arquivar-excluir, pipeline-visao, metricas-como-conta, propostas-pagina, clientes-abas]
arquivos: [src/pages/Projects.tsx, src/components/projects/ProjectPipeline.tsx, src/services/projectService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Nem toda proposta vira contrato. Quando o cliente desiste, **Marcar como Recusada** tira a proposta do funil sem apagar nada: ela fica guardada, com a data, e pode voltar se o cliente voltar.

## Marcar como recusada

1. Em **Meus Projetos**, no grupo **Propostas**, clique no **⋮** da proposta.
2. Clique em **Marcar como Recusada** e confirme (**Marcar a proposta … como recusada? Ela sairá do funil ativo.**).

![O grupo Propostas com o filtro Recusadas, mostrando uma proposta recusada](print:propostas-perdida/01-perdidas)
*O filtro Ativas / Recusadas fica no alto do grupo; a recusada leva o selo.*

- A proposta sai de **Ativas** e vai para **Recusadas** (o filtro no alto do grupo, com a contagem: **2 propostas recusadas**). O Tramo guarda a **data** em que foi marcada.
- No **Pipeline**, o grupo Propostas tem o mesmo filtro; a recusada aparece com o selo **Recusada** e **← Voltar para Ativas** volta às abertas.
- O cliente, o briefing, o pré-dimensionamento e o orçamento continuam lá. A página da proposta continua abrindo.
- Em **Clientes**, o cliente passa a **Antigo** se não tem outro projeto nem outra proposta aberta.

## Restaurar

Em **Recusadas**, **⋮ › Restaurar Proposta** devolve a proposta às ativas, na etapa do funil em que estava.

## Excluir de vez

Numa proposta recusada, o menu mostra **Excluir Permanentemente**. É da gestão (Sócio Titular, Administrador e Gerente), pela janela vermelha **Excluir proposta**, com a palavra **excluir** digitada; a janela avisa que a proposta sai também do histórico de conversão das Métricas. Uma proposta com horas lançadas não sai (como qualquer projeto). Veja [Proposta recusada, arquivar e excluir](/ajuda/projetos-perdida-arquivar-excluir).

## Nas Métricas

As **Métricas** contam a proposta como recusada (o cartão **Propostas Recusadas**) pela data em que foi marcada, e a taxa de conversão compara as fechadas com as recusadas do período. Restaurar a proposta a tira das recusadas. Veja [Como cada número é contado](/ajuda/metricas-como-conta).

> [!DICA]
> Prefira **Marcar como Recusada** a excluir: o histórico de propostas recusadas é o que mostra onde o escritório perde negócios.

> [!QUEM-PODE]
> Marcar, restaurar e excluir são da gestão: Sócio Titular, Administrador e Gerente.

## Perguntas comuns

**Marquei como recusada e o cliente voltou.** **⋮ › Restaurar Proposta**, no filtro **Recusadas**. Ela volta ao funil no ponto em que estava.

**A proposta recusada continua aparecendo em Clientes.** Sim, na ficha do cliente, com o selo **Proposta recusada**. O cliente muda de aba, não de cadastro.

**Posso marcar como recusado um projeto em andamento?** Não: o menu só oferece **Marcar como Recusada** para propostas. Um projeto encerrado se arquiva.

**Em algum lugar ainda aparece "perdida".** É o nome antigo de "recusada", que pode aparecer em telas antigas; o significado é o mesmo.
