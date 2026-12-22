---
id: conceito-ciclo-do-projeto
titulo: O ciclo do projeto
resumo: Proposta, Em Andamento e Acompanhamento são os três status; recusada e arquivado são marcações. Como se passa de um para outro.
modulo: conceitos
ordem: 7
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [ciclo do projeto, status do projeto, proposta, em andamento, acompanhamento, em obra, concluído, recusada, perdida, arquivado, fechar contrato, recolher, reabrir, fase do projeto]
relacionados: [projetos-recolher-reabrir, projetos-perdida-arquivar-excluir, projetos-lista, projetos-criar]   # rodada 5: propostas-fechar-contrato, metricas-como-conta
arquivos: [src/components/projects/ProjectDetailsView.tsx, src/utils/proposalAccess.ts, src/services/projectLifecycleService.ts, src/pages/Projects.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Um projeto no Tramo passa por três status, nesta ordem: **Proposta**, **Em Andamento** e **Acompanhamento**. Não existe "Concluído": o projeto entregue entra em acompanhamento e, quando acaba de vez, é arquivado. Recusada e arquivado não são status: são marcações.

## Os três status

```
Proposta  ──(Fechar Contrato)──▶  Em Andamento  ──(Recolher)──▶  Acompanhamento
                                       ▲                              │
                                       └──────────(Reabrir)───────────┘
```

- **Proposta**: o projeto ainda está sendo negociado. Nasce pela **Proposta Rápida** (plano Premium) e vive no grupo **Propostas** da lista e no funil do Pipeline. Só a gestão vê.
- **Em Andamento**: o trabalho. Nasce pelo **Novo Projeto** ou pelo **Fechar Contrato** de uma proposta. As fases e tarefas rodam, a equipe trabalha, o progresso avança.
- **Acompanhamento**: o projeto entregue, com a obra e os ajustes. Chega aqui pelo **Recolher para acompanhamento**, que conclui as tarefas abertas das fases e deixa só a **Geral** ativa. **Reabrir projeto** devolve para Em Andamento.

Na lista de projetos, o status aparece como grupo (**Propostas**, **Acompanhamento**) ou pelo Template.

## As marcações

- **Recusada** (o antigo "perdida"): uma proposta que não fechou. **Marcar como Recusada** a tira das ativas e grava a data; **Restaurar Proposta** desfaz. A proposta recusada continua existindo.
- **Arquivado**: um projeto encerrado de vez, de qualquer status. Sai das listas e das telas de trabalho; **Desarquivar** devolve. O status fica guardado.

## O que muda em cada passagem

- **Fechar Contrato** (proposta → Em Andamento): grava a data de fechamento, o início do projeto (se vazio), o briefing oficial e o status, e leva o **Valor Total Estimado** da proposta para o **Valor Contratado** do projeto (se ele ainda não tiver um). Se o valor não puder ser gravado, o Tramo avisa na hora, dizendo o valor, e pede para informá-lo em **Financeiro › Editar Orçamento**, na página do projeto. A proposta fechada nunca volta a ser proposta.
- **Recolher** (Em Andamento → Acompanhamento): conclui as tarefas abertas fora da Geral, guardando o status que tinham; as fases ficam recolhidas.
- **Reabrir** (Acompanhamento → Em Andamento): as fases reaparecem; as tarefas concluídas pelo recolhimento podem **voltar ao status anterior** ou **ficar concluídas**.

Nenhum desses passos se faz pelo **Editar** (no cabeçalho do projeto): o status não é um campo que se digita.

> [!DICA]
> As Métricas contam pelo ciclo: projetos iniciados (pela data de início), propostas abertas, recusadas (pela data em que foram marcadas) e convertidas, projetos em andamento e em acompanhamento.

## Perguntas comuns

**Onde está o "Concluído"?** Não existe. Entregou? **Recolher para acompanhamento**. Terminou de vez, inclusive a obra? **Arquivar**.

**O status do projeto aparece como "Em Obra" em algum lugar.** É o nome antigo do Acompanhamento, que ainda pode aparecer em telas antigas; o significado é o mesmo.

**O Coordenador vê as propostas?** Não. Propostas são só da gestão. Para ele, o projeto passa a existir quando vira Em Andamento e ele entra na equipe.
