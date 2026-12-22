---
id: calendario-mover
titulo: "Mover e esticar tarefas: quem pode"
resumo: A gestão move tudo; o Coordenador, as tarefas em que é responsável; o Colaborador, só a avulsa que criou. Itens de checklist não se movem.
modulo: calendario
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [mover tarefa, arrastar no calendário, esticar, redimensionar, mudar a hora, quem pode mover, não consigo arrastar]
relacionados: [tarefas-quem-pode, calendario-agendar, calendario-visoes, tarefas-janela]
arquivos: [src/pages/GlobalCalendar.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Na grade do Calendário, um bloco pode ser **movido** (arrastado para outro dia ou hora) e **esticado** (puxando a borda de baixo, para mudar a duração). Quem pode fazer isso depende do papel e de quem é a tarefa.

## A regra

| Quem | Move e estica |
|---|---|
| Sócio Titular, Administrador e Gerente | qualquer tarefa, de qualquer pessoa |
| Coordenador | as tarefas em que é o **responsável**: de projeto, do escritório ou avulsas |
| Colaborador | só a tarefa **avulsa** que ele mesmo criou para si |

- A tarefa de outra pessoa não se move, mesmo para quem é colaborador dela.
- Um **item de checklist** nunca se move: a data é a da tarefa principal. Ao tentar, o Tramo avisa.
- Os **blocos extras** seguem a mesma regra da tarefa.
- Arrastar para a lista **A Agendar** (desagendar) também segue esta regra.

A mesma lógica vale para mudar as datas na janela da tarefa, com uma diferença: quem está na **equipe do projeto** muda as datas de qualquer tarefa do projeto na janela, mas no Calendário só arrasta as tarefas em que é responsável.

## O que acontece ao mover

- O bloco muda de lugar na hora e o Tramo grava em seguida. Se a gravação não der certo, o bloco volta para onde estava, com o aviso "Não foi possível mover o agendamento".
- O **Tempo Programado** da tarefa é recalculado.
- Numa tarefa que entrou em revisão com o agendamento vencido, o agendamento antigo fica guardado como registro da rodada anterior antes de o novo valer.
- Mover uma repetição de uma série move só aquela repetição.

> [!DICA]
> Prefere precisão? Abra a tarefa e digite as datas e horas nos campos **Início do Trabalho** e **Fim do Trabalho**.

> [!CELULAR]
> No celular nada se arrasta nem se estica. Mude as datas pela janela da tarefa.

## Perguntas comuns

**O bloco não sai do lugar.** Você não pode mover essa tarefa (veja a tabela), ou está no celular. Abra a tarefa: se os campos de data estiverem travados, peça a mudança a alguém da gestão.

**Sou Coordenador e não consigo mover a tarefa em que sou colaborador.** Só o responsável (e a gestão) move. Peça ao responsável, ou peça para ser o responsável.

**Esticar a tarefa mudou o Tempo Programado, mas não a estimativa.** Certo. A estimativa é o número que a gestão digita; o Tempo Programado vem dos agendamentos.
