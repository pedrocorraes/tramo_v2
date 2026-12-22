---
id: conceito-template
titulo: "Template: o modelo que vira projeto"
resumo: O Template é copiado para o projeto, sem vínculo depois; os do sistema e os do escritório; roteiro de obra e modelo de briefing são iguais.
modulo: conceitos
ordem: 9
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [template, modelo de processo, processos e templates, template do sistema, template do escritório, duplicar template, roteiro de obra, modelo de briefing, cópia]
relacionados: [templates-processo, templates-sistema, comece-categoria-e-template, projetos-template-depois, projetos-criar]   # sem espaço (5): projetos-quadro-e-lista, templates-editor
arquivos: [src/pages/ProjectTemplates.tsx, src/pages/TemplateEditor.tsx, src/services/projectService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um **Template** é o modelo de processo do escritório: as fases, as tarefas de cada fase, os checklists e as estimativas de horas. Ao criar um projeto com um Template, o Tramo **copia** tudo isso para dentro do projeto. Daí em diante, projeto e Template seguem vidas separadas.

## Cópia, não vínculo

- O projeto recebe uma cópia das fases e tarefas do Template no momento em que é criado (ou quando o Template é aplicado depois, com **Adicionar Template**).
- **Mudar o Template não muda os projetos já criados**, e mudar um projeto não muda o Template. Isso é de propósito: o projeto precisa se adaptar ao cliente sem mexer no padrão do escritório.
- O Template define também a **margem esperada** do projeto, quando a margem é por Template, gravada no projeto na criação.
- Na lista de projetos, o Template vira o **grupo** em que o projeto aparece.

## Do sistema e do escritório

- **Templates do sistema**: os que vêm com o Tramo (Projeto de Arquitetura e Projeto de Interiores). São só leitura: para mudar, **duplique** e edite a cópia. Dá para **ocultar** os que o escritório não usa.
- **Templates do escritório**: os seus. A gestão cria em **Processos e Templates › Novo Template** e edita no editor, fase por fase. Uma fase de Template não pode se chamar "Geral".

## A mesma ideia em outros lugares

- **Roteiros de obra**: o modelo das etapas da obra. Aplicar um roteiro ao projeto copia as etapas para a aba Obra.
- **Modelos de briefing**: o modelo decide quais campos o briefing mostra. O briefing guarda uma **cópia** dessa escolha ao nascer; mudar o modelo depois não muda os briefings já criados.
- **Funil de vendas**: as etapas da negociação das propostas, uma lista do escritório.

> [!DICA]
> Vai repetir um ajuste em todos os projetos novos? Faça no Template. Vai ajustar só um projeto? Faça no projeto. Os dois lugares não se misturam.

> [!QUEM-PODE]
> Os Templates, os roteiros de obra e o funil são configurados pela gestão: Sócio Titular, Administrador e Gerente. Coordenador e Colaborador não acessam Processos e Templates.

## Perguntas comuns

**Ajustei o Template e o projeto continuou igual.** É assim que funciona: o projeto tem uma cópia. Ajuste o projeto pelo Quadro, ou crie um projeto novo com o Template ajustado.

**Posso ter um projeto com dois Templates?** Não. Cada projeto recebe um Template uma vez. Para juntar dois processos, crie um Template novo com as fases dos dois.

**O Template do sistema serve para o meu escritório?** Como ponto de partida. Duplique, renomeie e ajuste as fases e as estimativas ao seu jeito de trabalhar.
