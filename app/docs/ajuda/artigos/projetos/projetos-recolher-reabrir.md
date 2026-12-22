---
id: projetos-recolher-reabrir
titulo: Recolher para acompanhamento e reabrir
resumo: Recolher para acompanhamento (conclui as tarefas abertas fora da Geral), Reabrir projeto, Devolver ao status anterior e Manter concluídas.
modulo: projetos
ordem: 8
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [recolher, acompanhamento, concluir projeto, entregar projeto, reabrir projeto, devolver ao status anterior, manter concluídas, em obra, projeto entregue]
relacionados: [conceito-ciclo-do-projeto, conceito-geral-e-progresso, projetos-lista, projetos-pagina]
arquivos: [src/components/projects/ProjectDetailsView.tsx, src/services/projectLifecycleService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Quando o projeto é entregue, ele não "termina": vai para **Acompanhamento**, onde ficam a obra, as visitas e os ajustes. **Recolher** é o passo que leva o projeto para lá; **Reabrir** o traz de volta para Em Andamento.

## Recolher para acompanhamento

1. Abra o projeto, aba **Processos**, e clique em **Recolher para acompanhamento**, à direita da barra. Com todas as fases concluídas, uma faixa verde no alto oferece o mesmo botão.
2. A janela **Recolher para acompanhamento?** mostra o que vai acontecer. Se há tarefas abertas nas fases, ela diz quantas e lista os nomes: "Há N tarefas abertas nas etapas. Concluir todas e passar para Acompanhamento?".
3. Clique em **Concluir e recolher** (ou **Recolher**, quando não há pendências).

![A janela Recolher para acompanhamento, com as tarefas que serão concluídas](print:projetos-recolher-reabrir/01-recolher)
*A janela avisa que as etapas ficam recolhidas e que dá para desfazer ao reabrir.*

O que muda:

- o status do projeto passa a **Acompanhamento** (o selo aparece na barra);
- as tarefas abertas fora da Geral são **concluídas**, e o Tramo guarda o status que elas tinham;
- na Lista, as fases ficam recolhidas e só a **Geral** continua aberta e aceitando tarefas novas;
- na lista de projetos, o projeto vai para o grupo **Acompanhamento** (ou ganha o selo no grupo do Template);
- nas listas de tarefas e na carga da equipe, só as tarefas da Geral desse projeto contam.

## Reabrir

1. No projeto em acompanhamento, clique em **Reabrir projeto**.
2. Se o recolhimento concluiu tarefas, a janela pergunta o que fazer com elas:
   - **Devolver ao status anterior**: as tarefas que ninguém mexeu depois voltam ao status que tinham;
   - **Manter concluídas**.
3. O Tramo diz o resultado: "N tarefas voltaram ao status anterior" e, se houver, "M ficaram como estão, porque foram alteradas depois do recolhimento".

![A janela Reabrir projeto, com as opções Devolver ao status anterior e Manter concluídas](print:projetos-recolher-reabrir/02-reabrir)
*Sem tarefas concluídas pelo recolhimento, a janela só confirma: "O projeto volta para Em Andamento e as etapas voltam a aparecer."*

O projeto volta para **Em Andamento** e as fases reaparecem.

> [!ATENCAO]
> Recolher conclui tarefas de verdade: elas somem de Minhas Tarefas e da Central das pessoas. Olhe a lista na janela antes de confirmar; se algo ainda está em andamento, conclua ou mova para a Geral antes.

> [!QUEM-PODE]
> Recolher e reabrir são só da gestão: Sócio Titular, Administrador e Gerente.

## Perguntas comuns

**Recolhi e preciso criar uma tarefa de obra.** Crie na fase **Geral**: é a única aberta no acompanhamento. É para isso que ela existe.

**Reabri com "Devolver ao status anterior" e uma tarefa continuou concluída.** Alguém alterou essa tarefa depois do recolhimento, então o Tramo não mexeu nela. Reabra a tarefa à mão, se for o caso.

**Qual a diferença entre recolher e arquivar?** Recolher é uma etapa do ciclo: o projeto continua vivo, em acompanhamento. Arquivar tira o projeto das listas, para projetos encerrados de vez. Veja [Proposta recusada, arquivar e excluir](/ajuda/projetos-perdida-arquivar-excluir).
