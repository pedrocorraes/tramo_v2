---
id: tarefas-quem-pode
titulo: Quem pode o quê nas tarefas
resumo: Tabela por papel e situação (gestão, equipe do projeto, responsável, colaborador): criar, editar, datas, responsável, estimativa, apagar.
modulo: tarefas
ordem: 9
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [quem pode, permissões das tarefas, permissão, editar tarefa, apagar tarefa, trocar responsável, mudar datas, estimativa, colaborador, equipe do projeto, coordenador, colaborador]
relacionados: [conceito-papeis, conceito-equipe-do-projeto, projetos-equipe, tarefas-janela, calendario-mover]
arquivos: [src/utils/projectAccess.ts, src/hooks/useProjectAccess.ts, src/components/projects/modals/TaskDetailsModal.tsx, src/pages/GlobalCalendar.tsx, src/utils/taskSchedule.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O que você pode fazer numa tarefa depende de duas coisas: o seu **papel** e a sua **relação com a tarefa** (responsável, colaborador, na equipe do projeto). A gestão pode tudo; para os outros, vale a tabela.

## As situações

- **Gestão**: Sócio Titular, Administrador e Gerente. Em qualquer tarefa.
- **Na equipe do projeto**: Coordenador ou Colaborador incluído pelo **Add Equipe** daquele projeto. Em qualquer tarefa do projeto.
- **Responsável**: a pessoa no campo **Responsável Principal**, fora da equipe do projeto.
- **Colaborador da tarefa**: quem está em **Colaboradores** (e não é o responsável), fora da equipe do projeto. Trabalha na tarefa como o responsável do papel dele.
- **Item atribuído**: quem tem só um item de checklist atribuído, sem ser responsável nem colaborador.
- **Avulsa própria**: a tarefa sem projeto que a pessoa criou para si.

## A tabela

| O quê | Gestão | Na equipe do projeto | Responsável ou colaborador da tarefa (Coordenador) | Responsável ou colaborador da tarefa (Colaborador) | Item atribuído |
|---|---|---|---|---|---|
| Ver a tarefa | sim | sim | sim | sim | sim |
| Status, comentários, checklist, play | sim | sim | sim (o play, só o responsável) | sim (o play, só o responsável) | status não; comenta; marca os próprios itens |
| Título, descrição, prioridade, colaboradores | sim | sim | sim | sim | não |
| Datas, Prazo Final, agendamentos, Desagendar | sim | sim | sim | só na avulsa própria | não |
| Mover no Calendário (arrastar e esticar) | sim | só as que é responsável | sim | só a avulsa própria | não |
| Trocar o Responsável Principal | sim | o Coordenador sim; o Colaborador não | não | não | não |
| Meta / Estimativa | sim | o Coordenador sim; o Colaborador não | não | não | não |
| Repetir (tarefa sem projeto) | sim | — | sim | não | não |
| Apagar | sim | a que criou, sem horas lançadas | a avulsa própria | a avulsa própria | não |
| Editar o texto e apagar itens do checklist | qualquer item | os que criou | os que criou | os que criou | não |
| Lançar horas à mão | de qualquer um | as próprias | as próprias | as próprias | as próprias |

Observações:

- **Trocar o responsável** e a **estimativa**: a gestão e, nos projetos em que está na equipe, o **Coordenador**. O Colaborador, nunca.
- **Tarefa com data precisa de responsável**: ninguém salva início e fim com o campo vazio; **Remover responsável** numa tarefa agendada tira também as datas e os agendamentos (o Tramo pergunta antes). Veja [Por que a tarefa não salva com data e sem responsável?](/ajuda/faq-nao-salva-sem-responsavel).
- Os itens do checklist que vieram do Template e os antigos, sem autor, só a gestão edita e apaga.
- O **colaborador da tarefa** que também está na equipe do projeto segue a coluna "Na equipe do projeto".
- **Mover a tarefa entre as fases** (Quadro) e criar fases: a gestão e quem está na equipe do projeto.
- **Tarefa do escritório** (setor): só a gestão cria e, fora o responsável, só ela edita. Ela é a única que se exclui mesmo com horas lançadas (as horas ficam no Escritório).
- **Apagar** uma tarefa com horas lançadas: ninguém, por nenhum caminho. Antes, apagam-se os registros de horas na aba **Tempo** (cada pessoa os seus; a gestão os de qualquer um).

## Quem cria o quê

- **Gestão**: qualquer tipo de tarefa, para qualquer pessoa.
- **Coordenador**: tarefa de projeto na equipe dele e avulsa para si.
- **Colaborador**: tarefa de projeto na equipe dele (pela página do projeto) e avulsa para si.

> [!DICA]
> O jeito mais simples de dar a alguém o direito de mexer nas tarefas de um projeto inteiro é incluí-la na equipe do projeto. Veja [Equipe do projeto](/ajuda/projetos-equipe).

> [!ATENCAO]
> Fora da equipe do projeto, o Coordenador e o Colaborador chegam ao projeto só pelo botão **Projeto** da janela de uma tarefa deles. Lá, nas fases e tarefas, só veem; arquivos, pastas, referências e eletros eles acrescentam e **não apagam** (mudam só o que puseram); o Coordenador também edita as informações do projeto, o briefing e escreve atas. O projeto que a pessoa não pode ler volta ao Dashboard.

## Perguntas comuns

**Sou Colaborador e não consigo mudar a data da minha tarefa.** É a regra: o Colaborador muda as datas só da avulsa que ele mesmo criou. Peça a alguém da gestão ou ao Coordenador do projeto. Se for comum, a gestão pode incluir você na equipe do projeto.

**Sou Coordenador e não consigo trocar o responsável.** Você não está na equipe desse projeto: fora dela, trocar o responsável é da gestão. Você pode incluir a pessoa como colaboradora.

**O botão Excluir tarefa não aparece, ou o Tramo recusa.** Você não pode apagar essa tarefa (é de projeto e você não a criou), ou ela tem horas lançadas: nesse caso ninguém a exclui; a janela oferece **Concluir a tarefa** ou **Ver as horas**.
