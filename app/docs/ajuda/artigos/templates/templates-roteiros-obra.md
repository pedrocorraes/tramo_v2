---
id: templates-roteiros-obra
titulo: Roteiros de obra
resumo: O roteiro padrão do escritório, as etapas com o Concluído quando e o Vale para, e criar, duplicar e excluir roteiros de obra.
modulo: templates
ordem: 4
papeis: [owner, admin, manager]
plano: construction_templates
rotas: [/projects/templates?tab=roteiros, /construction-templates/:id]
palavras_chave: [roteiro de obra, roteiros, novo roteiro, etapas da obra, modelo de obra, etapas padrão, roteiro padrão, concluído quando, vale para, duplicar roteiro, salvar alterações, remover etapa]
relacionados: [obra-roteiro, obra-etapas, templates-processo, conceito-template]
arquivos: [src/components/construction-templates/ConstructionTemplatesList.tsx, src/pages/ConstructionTemplateEditor.tsx, src/services/constructionTemplateService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um **roteiro de obra** é a lista de etapas que o escritório costuma seguir numa obra: do início à entrega. Ele fica em **Processos e Templates › Roteiros de Obra** e é aplicado na aba **Obra** de cada projeto. Veja [Aplicar um roteiro de obra](/ajuda/obra-roteiro).

## Antes de começar

- Roteiros de obra são do plano Pro em diante. No Basic, a aba mostra o cadeado **Roteiros de obra · Disponível no plano Pro**.
- Criar, editar, duplicar e excluir roteiros é da gestão: Sócio Titular, Administrador e Gerente.

## O roteiro padrão do escritório

Na primeira vez que a gestão abre a aba **Roteiros de Obra**, o escritório recebe o **Roteiro padrão de obra**: uma cópia do roteiro do Tramo, com 15 etapas, do **Início da obra** à **Vistoria e entrega**, cada uma com o **Concluído quando** e o **Vale para** preenchidos.

- Ele aparece primeiro na lista, com o selo **Padrão**.
- É do escritório: renomeie, mude as etapas, os textos e a ordem à vontade. O roteiro do Tramo, de onde ele veio, não muda.
- **Não se exclui**: o cartão dele não tem a lixeira. Para ter uma versão diferente, use **Duplicar**.
- No plano Basic o escritório não recebe o roteiro padrão; ele chega na primeira vez que a gestão abrir a aba depois de passar ao Pro.

## O editor

![O editor de um roteiro de obra, com as etapas](print:templates-roteiros-obra/01-roteiro)
*As etapas ficam na ordem em que vão entrar na obra; arraste para reordenar.*

- No alto, **Nome do Roteiro** e o botão **Salvar Alterações** (no roteiro padrão, também o selo **Padrão**).
- Em **Etapas do Roteiro**, digite o nome em **Nome da nova etapa...** e clique em **Adicionar**. A etapa entra no fim.
- Cada etapa tem, abaixo do nome, dois campos opcionais:
  - **Concluído quando**: o que precisa estar pronto para a etapa contar como concluída (por exemplo, *Telhado pronto e impermeabilização testada com lâmina d'água*).
  - **Vale para**: em que tipo de obra a etapa entra (por exemplo, *Todas*, *Reforma*, *Obra nova*).
- Arraste pela alça para mudar a ordem. A lixeira (**Remover etapa**) tira a etapa da lista, sem perguntar.
- Clique em **Salvar Alterações**: o Tramo confirma com **Roteiro salvo com sucesso!** e grava só o que mudou. Uma etapa deixada sem nome não é gravada, e a mensagem avisa: **Roteiro salvo. 1 etapa sem nome não foi gravada.**
- Sair da página (ou fechar a aba do navegador) com mudança sem salvar pergunta antes.

> [!ATENCAO]
> O **Concluído quando** e o **Vale para** ficam só no roteiro, como guia de quem planeja a obra. Ao aplicar o roteiro, a aba **Obra** do projeto recebe o nome e a ordem das etapas.

## Criar um roteiro

1. Em **Processos e Templates**, abra a aba **Roteiros de Obra**.
2. Clique em **Novo Roteiro**.
3. Na janela **Novo Roteiro de Obra**, preencha **Nome do Roteiro** e clique em **Criar e Editar →**.

## Duplicar um roteiro

1. No cartão do roteiro (também o padrão), clique em **Duplicar**.
2. A janela **Duplicar roteiro** já vem com **Cópia de …**. Mude o nome se quiser e clique em **Duplicar**.

A cópia entra na lista com as mesmas etapas, o **Concluído quando** e o **Vale para**. É um roteiro comum: pode ser editado e excluído.

## Excluir um roteiro

Na aba, a lixeira do cartão pergunta, numa janela do Tramo, **Excluir o roteiro "nome"? Esta ação não pode ser desfeita.** O botão vermelho **Excluir** confirma. Os projetos que já receberam as etapas desse roteiro não mudam. O roteiro padrão não tem a lixeira.

> [!ATENCAO]
> O roteiro é um modelo: cada projeto recebe uma **cópia** das etapas. Mudar o roteiro depois não muda a obra dos projetos; mude as etapas direto na aba Obra de cada um.

> [!CELULAR]
> No celular vale o aviso dos modelos: para consulta e ajustes simples. A ordem muda segurando a etapa e arrastando.

## Perguntas comuns

**O cartão do roteiro não mostra as etapas.** O cartão diz quantas são (**15 etapas**); abra com **Editar** para ver os nomes.

**Posso ter mais de um roteiro?** Sim, quantos quiser: um para reforma, outro para obra nova. Duplicar o padrão e enxugar a cópia é o jeito mais rápido. Na aba Obra do projeto você escolhe qual aplicar.

**Apaguei etapas do roteiro padrão e quero as originais de volta.** Por enquanto o Tramo não refaz o padrão: acrescente as etapas de novo no editor.

**Quem aplica o roteiro no projeto?** A gestão e quem está na equipe do projeto, na aba Obra. Criar e editar roteiros é só da gestão.
