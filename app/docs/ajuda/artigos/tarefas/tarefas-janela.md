---
id: tarefas-janela
titulo: A janela da tarefa, parte por parte
resumo: Cronômetro, título, prioridade, status, Prazo Final, responsável, colaboradores, agendamento, descrição, as abas e os botões do rodapé.
modulo: tarefas
ordem: 1
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [janela da tarefa, detalhes da tarefa, abrir tarefa, campos da tarefa, prazo final, agendamento, responsável, remover responsável, colaboradores, meta, estimativa, tempo programado, salvar alterações, marcar concluída, excluir tarefa, sem responsável]
relacionados: [tarefas-quem-pode, tarefas-status, tarefas-cronometro, tarefas-checklist-colaboradores, faq-nao-salva-sem-responsavel]
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/components/ui/FloatingLayer.tsx, src/utils/taskSchedule.ts]
publico: sim
atualizado_em: 2026-11-11
aula:
---

Toda tarefa abre na mesma janela, de qualquer tela: Minhas Tarefas, o projeto, o Calendário, a Central de Tarefas, o Dashboard, o sino. Este artigo mostra o que é cada parte. Quem pode mudar o quê está em [Quem pode o quê nas tarefas](/ajuda/tarefas-quem-pode).

## As partes da janela

![A janela da tarefa com as partes numeradas](print:tarefas-janela/01-janela-numerada)
*No alto, o cartão do cronômetro; no meio, os campos. A descrição (11) e as abas (12) ficam mais abaixo, rolando a janela; os botões ficam no rodapé. Os menus de prioridade, status, responsável e colaboradores abrem por cima dos outros campos: para baixo, ou para cima quando estão perto do rodapé.*

1. **Cabeçalho**: o botão **Projeto** (abre a página do projeto), **Marcar Concluída** e o ✕.
2. **Cartão do cronômetro**: o botão de play, **Tempo Decorrido** (o que já foi cronometrado e lançado), **Tempo Programado** (as horas dos agendamentos, calculadas pelo Tramo) e **Meta / Estimativa** (a gestão edita; o Coordenador também, nos projetos em que está na equipe). A barra verde compara o tempo decorrido com a estimativa; fica vermelha ao passar dela.
3. **Projeto e Fase** (ou **Escritório**, com **Setor** e **Coluna**): onde a tarefa vive. Numa tarefa já criada, não se muda.
4. **Título**: o campo grande.
5. **Prioridade**: **Baixa**, **Média**, **Alta** ou **Urgente**.
6. **Status**: veja [Status da tarefa](/ajuda/tarefas-status). Ao lado dele, **Revisão 01**, **02**… quando a tarefa já passou por revisão.
7. **Prazo Final**: a data de entrega. É diferente do agendamento: o prazo é o compromisso; o agendamento, o dia em que o trabalho está marcado. Se o **Fim do Trabalho** passar do Prazo Final, o campo fica vermelho.
8. **Responsável Principal**: quem faz e liga o cronômetro. Sem ninguém, a tarefa de projeto fica em **Standby**. Quem troca: a gestão e, nos projetos em que está na equipe, o Coordenador. Uma tarefa **com data precisa de responsável**: a janela não salva com início e fim e o campo vazio ("Esta tarefa tem data, mas ainda não tem responsável. Escolha o responsável antes de salvar."). **Remover responsável** numa tarefa agendada pergunta **Tirar o responsável?** e, ao confirmar (**Tirar e desagendar**), tira também as datas e os agendamentos.
9. **Colaboradores**: quem ajuda, numa caixa com uma etiqueta por pessoa (foto, nome e o **x** para tirar) e o **+ Adicionar**, que abre a mesma lista do responsável. Veja [Checklist, comentários e colaboradores](/ajuda/tarefas-checklist-colaboradores).
10. **Agendamento**: **Início do Trabalho** e **Fim do Trabalho**, com **Dia Todo**; as setas trocam entre o agendamento principal e os blocos extras ("Agendamento 2 / 3"); **Novo Agendamento** leva ao Calendário para marcar mais um bloco (a tarefa precisa de responsável, e o agendamento novo a tira do Standby).
11. **Descrição**.
12. As abas **Checklist**, **Comentários**, **Tempo** e **Histórico**. A área das abas tem sempre a mesma altura e rola por dentro: trocar de aba ou rolar uma lista longa não mexe no resto da janela.

## Os botões do rodapé

- **Desagendar**: tira a tarefa do calendário e a mantém no projeto. Numa página de bloco extra, vira **Remover Bloco**.
- **Excluir tarefa**: apaga a tarefa de vez. Aparece só para quem pode apagar; a confirmação diz o nome da tarefa e o que sai junto ("O checklist, os comentários e os agendamentos dela saem junto. Não dá para desfazer."). Uma tarefa **com horas lançadas** não sai por nenhum caminho: a janela **Esta tarefa não pode ser excluída** diz quanto e de quem ("Ela tem 15 min lançadas (15 min de Fulano). As horas lançadas nunca são apagadas junto com a tarefa.") e oferece **Concluir a tarefa** e **Ver as horas** (abre a aba Tempo, onde cada registro pode ser apagado à mão). A exceção é a **tarefa de setor** (do Escritório): ela sai mesmo com horas, e as horas ficam no Escritório, com o setor e o nome da tarefa.
- **Repetir**: só em tarefa sem projeto, e só com responsável. Veja [Tarefas que se repetem](/ajuda/tarefas-repetir).
- **Cancelar** e **Salvar Alterações** (ou **Criar Tarefa**, numa tarefa nova).

O que grava na hora, sem precisar salvar: o **Status** (aparece "Salvo" ao lado), o play do cronômetro, os itens do checklist, os comentários e os lançamentos de horas. O resto (título, prioridade, datas, responsável, descrição, estimativa) grava no **Salvar Alterações**.

![A janela da tarefa no celular](print:tarefas-janela/02-celular)
*No celular a janela ocupa a tela; o cabeçalho e o rodapé ficam fixos e o meio rola. As etiquetas dos colaboradores quebram linha.*

> [!DICA]
> Clique em **Projeto**, no cabeçalho, para ir à página do projeto sem procurá-lo na lista. Com texto não salvo, o Tramo pergunta antes.

> [!ATENCAO]
> **Marcar Concluída** grava na hora e para o cronômetro, se estiver ligado. Para reabrir, troque o **Status**.

## Perguntas comuns

**Quero excluir a tarefa e o Tramo não deixa.** Ela tem horas lançadas. Conclua-a, ou abra a aba **Tempo** e apague os registros um a um (cada um com a janela vermelha); sem horas, o **Excluir tarefa** passa a funcionar. Veja [Lançar e corrigir horas à mão](/ajuda/tarefas-lancar-horas).

**Dei uma data à tarefa e o Salvar Alterações não grava.** Ela está sem responsável. Escolha o **Responsável Principal** (ou peça a quem pode escolher) e salve; ou salve sem a data. Veja [Por que a tarefa não salva com data e sem responsável?](/ajuda/faq-nao-salva-sem-responsavel).

**Mudei o status e fechei sem salvar. Perdi a mudança?** Não. O status grava na hora. O que precisa de **Salvar Alterações** é o resto dos campos.

**O campo Projeto está travado.** Numa tarefa já criada, o projeto e a fase não mudam pela janela. Para mover entre fases, use o **Quadro** do projeto.

**Qual a diferença entre Tempo Programado e Meta / Estimativa?** O **Tempo Programado** é calculado pelo Tramo a partir dos agendamentos e da jornada do responsável; é ele que entra na carga da equipe. A **Meta / Estimativa** é o número que a gestão (ou o Coordenador da equipe do projeto) digita, vindo do Template, e serve ao custo e à aba Horas do projeto.
