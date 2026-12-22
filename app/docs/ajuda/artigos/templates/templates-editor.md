---
id: templates-editor
titulo: Criar e editar um Template
resumo: Novo Template, o editor com as etapas e as tarefas (descrição, estimativa e checklist), e o que é gravado na hora ou só ao salvar.
modulo: templates
ordem: 2
papeis: [owner, admin, manager]
plano:
rotas: [/projects/templates/:id]
palavras_chave: [novo template, editor de template, etapas do template, tarefa padrão, checklist padrão, estimativa, salvar template, nova etapa, adicionar tarefa, fase geral]
relacionados: [templates-processo, templates-sistema, conceito-template, conceito-geral-e-progresso]
arquivos: [src/pages/TemplateEditor.tsx, src/components/projects/modals/TemplateModal.tsx, src/components/projects/modals/TemplateTaskModal.tsx, src/utils/generalColumn.ts]
publico: sim
atualizado_em: 2026-10-31
aula:
---

O editor de Template é onde o escritório desenha o processo: as etapas, as tarefas de cada etapa, a estimativa de horas e o checklist que toda tarefa daquele tipo deve cumprir.

## Criar um Template

1. Em **Processos e Templates › Processos Internos**, clique em **Novo Template**.
2. Na janela **Novo Modelo de Processo**, preencha **Nome do Modelo** e, se quiser, a **Descrição**.
3. Clique em **Criar e Editar Fluxo →**. O Template nasce vazio e o editor abre.

## O editor

![O editor de um Template, com as etapas e as tarefas](print:templates-editor/01-editor)
*Cada etapa é uma coluna; as tarefas ficam dentro dela, na ordem em que vão aparecer no projeto.*

- No alto, **Nome do Template** e **Descrição curta**; à direita, **Salvar Template**.
- **Nova Etapa** cria uma coluna (ela nasce com o nome **Nova Etapa**; clique no título para renomear). As setas **Mover para esquerda** e **Mover para direita** mudam a ordem; o ✕ (**Excluir a etapa "nome"**) apaga a etapa.
- **Adicionar Tarefa** abre a janela **Nova Tarefa Padrão**: **Título da Tarefa**, **Descrição do serviço (opcional)**, **Meta/Estimativa** (horas e minutos) e o **Checklist Padrão** (digite cada item em **Adicionar item do checklist...** e clique em **Adicionar**). **Salvar Tarefa** grava.
- Arraste a tarefa pela alça para mudar a ordem, inclusive entre etapas. A lixeira (**Excluir Tarefa**) pergunta **Tem certeza que deseja excluir esta tarefa?**.
- Apagar uma etapa abre a janela vermelha **Excluir etapa**: **Excluir a etapa "nome" deste modelo? As 3 tarefas dela saem junto (só do modelo; os projetos já criados não mudam).** O botão **Excluir** confirma.

![O editor no celular, com uma etapa por vez](print:templates-editor/02-celular)
*No celular, uma etapa por vez: deslize para ver a próxima.*

## O que é gravado quando

- **Na hora**: criar, editar, excluir e arrastar tarefas; apagar uma etapa já salva; a etapa nova, assim que recebe a primeira tarefa.
- **Só com Salvar Template**: o nome, a descrição, as etapas novas sem tarefa, os nomes e a ordem das etapas.
- Ao sair com algo pendente, o Tramo pergunta **Você tem alterações não salvas. Salvar antes de sair?**, com **Continuar editando**, **Sair sem salvar** e **Salvar e sair**. Fechar ou recarregar a aba do navegador mostra o aviso do próprio navegador.

> [!ATENCAO]
> Uma etapa de Template não pode se chamar **Geral**: esse nome é da fase que todo projeto já tem. O editor avisa (**Esse nome é reservado para a fase Geral do projeto**) e o Salvar fica desligado até trocar o nome. Veja [A fase Geral e o progresso do projeto](/ajuda/conceito-geral-e-progresso).

> [!DICA]
> A tarefa de Template não tem responsável nem data: isso se decide em cada projeto, na Central de Tarefas e no Calendário. Ponha no Template só o que é igual em todo projeto.

## Perguntas comuns

**Salvei e não apareceu nenhuma mensagem.** O Salvar Template não mostra confirmação; se não aparecer aviso de erro, foi gravado. Volte à lista para conferir.

**O Tramo não deixa salvar sem etapa.** Um Template precisa de nome e de pelo menos uma etapa: **Preencha o nome e mantenha pelo menos uma coluna.**

**Posso editar um Template do sistema?** Não. **Visualizar** abre o editor só para ver, com o selo **Só leitura** e sem os botões de edição. Duplique-o e edite a cópia. Veja [Templates do sistema](/ajuda/templates-sistema).
