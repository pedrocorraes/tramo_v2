---
id: projetos-template-depois
titulo: Adicionar um Template a um projeto sem Template
resumo: Quando o botão Adicionar Template aparece, a janela Aplicar Template e o que ela copia para o projeto.
modulo: projetos
ordem: 10
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [adicionar template, aplicar template, projeto sem template, fases do template, copiar fases, modelo de processo]
relacionados: [comece-categoria-e-template, conceito-template, projetos-quadro-e-lista, projetos-criar]
arquivos: [src/pages/ProjectDetails.tsx, src/components/projects/ProjectDetailsView.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um projeto criado sem Template nasce só com a fase **Geral**. Dá para montar as fases à mão, no Quadro, ou trazer de uma vez as fases e tarefas de um Template com **Adicionar Template**.

## Passo a passo

1. Abra o projeto. Se ele não tem Template, o botão **Adicionar Template** aparece no cabeçalho, ao lado das abas.
2. Clique nele. A janela **Aplicar Template** abre.
3. Escolha o modelo na lista e clique em **Aplicar Template**.

![A janela Aplicar Template, com a lista de modelos](print:projetos-template-depois/01-adicionar-template)
*A janela avisa: as fases e tarefas são adicionadas; as tarefas que já existem não são apagadas.*

## O que acontece

- As **fases** do Template entram no projeto, com as **tarefas**, os **checklists** e as **estimativas** de cada uma.
- O que já existia no projeto (a Geral e as tarefas criadas à mão) continua como estava.
- O projeto sai do grupo **Sem Template** da lista e vai para o grupo do Template.
- O Template é copiado: mudar o Template depois não muda este projeto. Veja [Template: o modelo que vira projeto](/ajuda/conceito-template).

Depois de aplicado, o botão some: cada projeto recebe um Template uma vez.

> [!DICA]
> Prefira escolher o Template já no **Novo Projeto**: o projeto nasce pronto. Este caminho é para quem criou sem Template e mudou de ideia.

> [!QUEM-PODE]
> Só Sócio Titular, Administrador e Gerente aplicam um Template.

## Perguntas comuns

**O botão Adicionar Template não aparece.** O projeto já tem Template (foi criado com um) ou você não é da gestão.

**Apliquei o Template errado.** Não dá para desfazer pelo botão. Apague as fases que vieram dele (uma fase só se apaga vazia: apague ou mova as tarefas antes) e monte à mão, ou crie o projeto de novo.

**As estimativas das tarefas vieram zeradas.** O Template não tinha estimativas. A gestão pode preencher a **Meta / Estimativa** em cada tarefa, ou ajustar o Template para os próximos projetos.
