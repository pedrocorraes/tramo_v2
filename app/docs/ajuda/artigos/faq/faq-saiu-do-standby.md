---
id: faq-saiu-do-standby
titulo: Por que a tarefa saiu do Standby sozinha?
resumo: Agendar a tarefa no Calendário (arrastar da barra "A agendar" ou dar uma data) tira do Standby e a põe em A Fazer; é a regra.
modulo: faq
ordem: 12
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [standby, saiu do standby, tarefa mudou de status, agendar tira do standby, a fazer, calendário]
relacionados: [tarefas-status, calendario-agendar, tarefas-minhas-tarefas]
arquivos: [src/pages/GlobalCalendar.tsx, src/utils/timerStatusRules.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

Porque alguém a agendou. **Standby** é a tarefa parada, sem data; no momento em que ela ganha um agendamento no Calendário (arrastada da barra **A agendar**, com datas de início e fim na janela, ou por **Novo Agendamento**), ela volta para **A Fazer**. É assim de propósito: tarefa agendada é tarefa viva.

Para parar de novo, mude o status para Standby na janela da tarefa; o agendamento é guardado à parte. Veja [Status da tarefa](/ajuda/tarefas-status) e [Agendar](/ajuda/calendario-agendar).
