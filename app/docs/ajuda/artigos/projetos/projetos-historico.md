---
id: projetos-historico
titulo: Aba Histórico
resumo: O registro do que mudou nas tarefas do projeto, por dia, com Principais e Tudo, e quem vê.
modulo: projetos
ordem: 11
papeis: [owner, admin, manager]
plano:
rotas: [/projects/:id?view=history]
palavras_chave: [histórico, atividade, quem fez, registro de mudanças, log, principais, tudo, auditoria]
relacionados: [projetos-horas, dia-notificacoes, projetos-pagina, tarefas-janela]
arquivos: [src/components/projects/ProjectActivityFeed.tsx, src/services/taskActivityService.ts]
publico: sim
atualizado_em: 2026-10-28
aula:
---

A aba **Histórico** mostra, dia a dia, o que aconteceu nas tarefas do projeto: quem comentou, quem mudou o status, quem reagendou. É a memória do projeto, para a gestão.

## Como ler

![A aba Histórico de um projeto](print:projetos-historico/01-historico)
*Cada dia é um bloco; cada linha diz quem fez o quê, em qual tarefa e a que horas.*

1. Abra o projeto, aba **Processos**, e clique em **Histórico** na barra.
2. Os eventos vêm agrupados por dia, do mais recente para o mais antigo. Cada linha tem **quem** fez, **o quê** e **a tarefa**; os comentários aparecem citados.
3. No alto, escolha o que ver:
   - **Principais**: comentários, mudanças de título e descrição, troca de responsável, tarefas criadas e excluídas, status para Concluída, Revisão ou Travada, e a mudança do Prazo final;
   - **Tudo**: tudo isso mais os reagendamentos, os blocos de agendamento, as horas lançadas, a prioridade, os itens do checklist, os outros status e as correções de revisão.

O mesmo registro aparece na aba **Histórico** da janela de cada tarefa, só com os eventos dela, e é a base dos avisos do sino.

> [!DICA]
> Quer saber quando uma tarefa foi reagendada e por quem? Mude para **Tudo** e procure o dia.

> [!QUEM-PODE]
> A aba Histórico do projeto é só da gestão. Cada pessoa vê o histórico das próprias tarefas na janela da tarefa.

## Perguntas comuns

**O histórico está vazio.** Nenhuma tarefa do projeto mudou ainda, ou as mudanças são de "Tudo" (reagendamentos, horas). Troque para **Tudo**.

**Dá para apagar um evento?** Não. O histórico é gravado pelo sistema a cada mudança e não se edita.

**O histórico mostra uma mudança que ninguém da equipe fez.** Recolher e reabrir o projeto concluem e devolvem tarefas de uma vez; esses eventos aparecem em nome de quem recolheu ou reabriu.
