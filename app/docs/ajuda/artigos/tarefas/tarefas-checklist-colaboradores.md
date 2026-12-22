---
id: tarefas-checklist-colaboradores
titulo: Checklist, comentários e colaboradores
resumo: Marcar, atribuir, editar e excluir itens do checklist; comentar (todos comentam); a caixa Colaboradores e o que o colaborador pode.
modulo: tarefas
ordem: 7
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [checklist, item de checklist, atribuir item, excluir item, editar item, comentário, comentar, editar comentário, excluir comentário, colaborador da tarefa, adicionar colaborador, mais de uma pessoa na tarefa, subtarefa]
relacionados: [tarefas-janela, tarefas-lancar-horas, tarefas-quem-pode, dia-notificacoes]
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/services/taskChecklistService.ts, src/services/taskCommentService.ts, src/hooks/useProjectAccess.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

Uma tarefa pode ter mais gente e mais detalhe do que o título mostra: os **itens do checklist** dividem o trabalho em passos, os **comentários** guardam a conversa e os **colaboradores** são as outras pessoas que trabalham nela.

## Checklist

![A aba Checklist com itens e a aba Comentários ao lado](print:tarefas-checklist-colaboradores/01-checklist-e-comentarios)
*Cada item tem a caixa de marcar, o texto e, à direita, os botões de atribuir, editar e excluir, sempre à vista. A área das abas rola por dentro.*

- Na aba **Checklist**, digite em **Novo item…** e pressione Enter (ou o +).
- Marque a caixa quando o item estiver feito. **Marcar todos** e **Desmarcar todos** fazem de uma vez.
- O botão à direita de cada item **atribui** o item a uma pessoa. O item atribuído a você ganha o selo **VOCÊ** e aparece como um cartão tracejado em Minhas Tarefas, no Calendário e nas Prioridades.
- Arraste pela alça à esquerda para reordenar; o lápis (**Editar item**) muda o texto; a lixeira (**Excluir item**) pergunta antes (**Excluir este item do checklist?**, com o texto do item) e apaga.
- Quem muda o texto e apaga: a gestão, qualquer item; abaixo da gestão, só os itens que a própria pessoa criou (os que vieram do Template e os antigos, sem autor, ficam com a gestão). Marcar como feito segue a regra de sempre.
- Os itens gravam na hora, sem precisar salvar a tarefa.

Quem tem um item atribuído e não é o responsável pela tarefa marca **só os próprios itens** e lança as próprias horas; o resto da tarefa fica só para leitura.

## Comentários

- Na aba **Comentários**, escreva e clique no botão de enviar (ou Enter; Shift+Enter quebra a linha).
- **Todos os papéis comentam**, em qualquer tarefa que conseguem abrir.
- Só o autor edita e apaga o próprio comentário: o lápis (**Editar comentário**) e a lixeira (**Excluir comentário**) ficam sempre à vista, na linha do nome.
- O responsável e os colaboradores recebem o comentário no **sino**.
- O cartão da tarefa mostra o ícone de balão quando há comentários. Um comentário escrito e não enviado fica guardado no aparelho como rascunho.

## Colaboradores

- O campo **Colaboradores** é uma caixa como a do Responsável: cada pessoa é uma etiqueta com a foto (ou a inicial), o nome e o **x**, que a tira; **Arquivado** aparece na etiqueta de quem saiu do escritório. Clique em **+ Adicionar** (ou na própria caixa) e escolha a pessoa na lista, que tem a busca em cima e não mostra quem já é responsável ou colaborador. Sem ninguém, a caixa diz **Nenhum colaborador…**; sem permissão, ela fica cinza, sem o x.
- O colaborador vê a tarefa em **Minhas Tarefas** e no Calendário, com o ícone de duas pessoas, e recebe os avisos dela.
- Ele **lança as próprias horas à mão** na aba Tempo. O cronômetro continua sendo só do responsável.
- Na tarefa, ele trabalha **como o responsável**: muda o status, marca o checklist, comenta e mexe nos agendamentos (o Coordenador também nas datas e no Prazo Final; o Colaborador, não). Não troca o responsável nem a estimativa. Se ele estiver na **equipe do projeto**, as regras da equipe valem e ele edita a tarefa como qualquer tarefa do projeto.
- Na carga da equipe, o colaborador conta as horas agendadas da tarefa inteiras, como o responsável ("inclui X h como colaborador").

> [!DICA]
> Precisa que alguém faça só um pedaço? Crie um item de checklist e atribua a ela. Precisa de ajuda na tarefa inteira? Inclua a pessoa como colaboradora.

> [!QUEM-PODE]
> Incluir e remover colaboradores, criar e atribuir itens: a gestão, quem está na equipe do projeto e o responsável pela tarefa. Quem é só colaborador cria e marca itens, mas não mexe na lista de colaboradores.

## Perguntas comuns

**O item que marquei voltou a ficar desmarcado.** Outra pessoa desmarcou, ou a gravação foi recusada e a tela voltou ao que estava. Marque de novo; se continuar, recarregue a página.

**Sou colaborador e não consigo mudar o status.** Confira se você está na caixa **Colaboradores** da tarefa (e não só com um item do checklist atribuído): o colaborador da tarefa muda o status como o responsável; quem tem só um item marca o próprio item. Se ainda assim não der, peça ao responsável ou comente na tarefa.

**Apagar um colaborador apaga as horas dele?** Não. Os registros de horas ficam na aba Tempo.
