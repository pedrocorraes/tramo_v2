---
id: dia-notificacoes
titulo: Notificações (o sino)
resumo: Abrir o sino, ler, marcar como lidas e limpar as notificações, e o que acontece ao clicar numa delas.
modulo: dia
ordem: 9
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [notificações, sino, avisos, alertas, marcar como lidas, limpar lidas, não lidas, me avisaram]
relacionados: [dia-dashboard, comece-dia-a-dia, tarefas-checklist-colaboradores]   # rodada 4/5: faq-o-que-notifica
arquivos: [src/components/layout/NotificationBell.tsx, src/services/notificationService.ts, src/services/taskActivityService.ts]
publico: sim
atualizado_em: 2026-10-28
conferir: [P12]   # P12: lista dos eventos do sino, decidida pelo banco (docs/ajuda/PENDENCIAS.md)
aula:
---

O **sino**, no canto direito do cabeçalho, avisa quando alguém mexe numa tarefa que é sua. O número vermelho é a quantidade de notificações que você ainda não leu.

## Abrir e ler

1. Clique no sino. A lista abre com as 20 notificações mais recentes.
2. Cada linha diz **quem** fez **o quê** ("Lívia Montenegro comentou: …"), em qual projeto e em qual tarefa, e há quanto tempo.
3. As não lidas têm um ponto na cor do escritório e o fundo levemente colorido.
4. Clique numa notificação: ela é marcada como lida e a **janela da tarefa** abre. Se a tarefa foi excluída, o Tramo abre o projeto dela.

![O sino aberto, com a lista de notificações](print:dia-notificacoes/01-sino-aberto)
*No alto da lista, **Marcar todas como lidas** e **Limpar lidas**.*

- **Marcar todas como lidas** zera o número do sino.
- **Limpar lidas** tira da lista as que você já leu. As não lidas continuam.
- O número do sino se atualiza sozinho a cada 30 segundos.

## O que gera uma notificação

O Tramo avisa quando **outra pessoa** faz algo numa tarefa em que você é responsável ou colaborador. Entre os avisos que aparecem no sino estão: um comentário novo, a troca do responsável, a mudança de status (com o motivo, quando a tarefa foi travada), a mudança da prioridade, itens de checklist criados, marcados ou removidos, e o reagendamento das suas tarefas, que chega num resumo ("reagendou 3 tarefas suas"). O que você mesmo faz não gera aviso para você.

As notificações ficam disponíveis por **30 dias**; depois o Tramo as apaga sozinho.

> [!DICA]
> Precisa do histórico completo de uma tarefa, e não só dos avisos? Abra a tarefa: a aba de atividade mostra tudo o que aconteceu nela, inclusive o que você mesmo fez.

> [!CELULAR]
> No celular, o sino fica no mesmo lugar do cabeçalho e a lista abre por cima da tela.

## Perguntas comuns

**Recebo as notificações por e-mail ou no celular?** Por enquanto, não. As notificações aparecem só no sino, dentro do Tramo.

**Cliquei numa notificação e a tarefa não abriu.** A tarefa foi excluída, ou está num projeto a que você não tem acesso. No primeiro caso, o Tramo abre o projeto; no segundo, nada acontece.

**Limpei as lidas sem querer. Perdi alguma coisa?** Não. O que aconteceu na tarefa continua no histórico dela; só o aviso saiu da lista.
