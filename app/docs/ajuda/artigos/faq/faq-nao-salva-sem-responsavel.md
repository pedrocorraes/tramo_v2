---
id: faq-nao-salva-sem-responsavel
titulo: Por que a tarefa não salva com data e sem responsável?
resumo: Uma tarefa agendada precisa de responsável. Escolha a pessoa (ou peça a quem pode) antes da data; tirar o responsável também desagenda.
modulo: faq
ordem: 18
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [sem responsável, não salva, tarefa com data, responsável obrigatório, agendar sem responsável, remover responsável, desagendar, tirar e desagendar, novo agendamento, repetir, duplicar]
relacionados: [tarefas-janela, tarefas-status, tarefas-quem-pode, central-distribuir]
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/utils/taskSchedule.ts, src/pages/TaskCenter.tsx, src/components/projects/ProjectTaskList.tsx]
publico: sim
atualizado_em: 2026-11-11
aula:
---

Porque **tarefa agendada é tarefa de alguém**. Com **Início do Trabalho** e **Fim do Trabalho** preenchidos, a janela da tarefa exige o **Responsável Principal**: ao salvar, aparece "Esta tarefa tem data, mas ainda não tem responsável. Escolha o responsável antes de salvar." Escolha a pessoa e salve; ou salve sem a data, e agende depois de distribuir. Só o **Prazo Final** não conta: ele pode ficar sem responsável.

Quem não escolhe o responsável (o Colaborador, e o Coordenador fora da equipe do projeto) lê o mesmo aviso com quem pode escolher: a gestão e, nos projetos, o Coordenador da equipe do projeto.

A regra vale também nos outros caminhos:

- **Remover responsável** numa tarefa agendada (na janela, na Lista do projeto ou arrastando o cartão de volta ao Backlog da Central de Tarefas) pergunta **Tirar o responsável?** e avisa que a tarefa também será desagendada; **Tirar e desagendar** confirma, e **Cancelar** não muda nada.
- **Novo Agendamento**, **Repetir** e **Duplicar para data específica** pedem o responsável antes (**A tarefa precisa de responsável**).

Veja [A janela da tarefa](/ajuda/tarefas-janela) e [Quem pode o quê nas tarefas](/ajuda/tarefas-quem-pode).
