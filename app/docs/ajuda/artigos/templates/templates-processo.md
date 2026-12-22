---
id: templates-processo
titulo: Templates de processo
resumo: A página Processos e Templates: os Templates do sistema e os do escritório, o que um Template tem e o que acontece com o projeto que usa um.
modulo: templates
ordem: 1
papeis: [owner, admin, manager]
plano:
rotas: [/projects/templates]
palavras_chave: [template, templates, processos e templates, processos internos, modelo de processo, fases, etapas, configurações de templates, novo template, excluir template]
relacionados: [conceito-template, templates-editor, templates-sistema, comece-categoria-e-template, projetos-template-depois]
arquivos: [src/pages/ProjectTemplates.tsx, src/components/construction-templates/TaskTemplatesList.tsx, src/services/projectTemplateService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Um **Template** é o modelo de processo do escritório: as etapas e as tarefas que todo projeto daquele tipo tem. A página **Processos e Templates** guarda os Templates, os roteiros de obra e o funil de vendas. Este artigo é sobre a aba dos Templates; o porquê está em [Template: o modelo que vira projeto](/ajuda/conceito-template).

## A página

1. No menu, abra **Projetos › Processos e Templates**. No celular, **Mais › Processos e Templates**.
2. A página se chama **Processos e Templates**, como o menu, e tem três abas: **Processos Internos**, **Roteiros de Obra** e **Funil de Vendas (CRM)**. No celular, **Processos**, **Roteiros** e **Funil**.

![A aba Processos Internos, com os Templates do sistema e os do escritório](print:templates-processo/01-processos-internos)
*Cada cartão mostra o nome, a descrição e as etapas do Template.*

Na aba **Processos Internos**, cada Template é um cartão com o nome, a descrição (ou **Sem descrição.**) e as etiquetas das etapas (ou **Sem etapas**). Os do sistema vêm primeiro, com o cadeado **Template Padrão**; depois os do escritório, em ordem alfabética.

## O que um Template tem

- **Etapas**, na ordem do processo (no projeto, viram as fases do Quadro e da Lista).
- Em cada etapa, as **tarefas**, com a descrição do serviço, a **Meta/Estimativa** de horas e o **Checklist Padrão**.
- A margem esperada por Template fica no Financeiro, não aqui (só os Templates do escritório recebem margem). Veja [Margem de lucro esperada](/ajuda/financeiro-margem).

## Os do sistema e os do escritório

- **Do sistema**: **Projeto de Arquitetura** e **Projeto de Interiores**, iguais para todos os escritórios. Não se editam nem se excluem; o botão deles é **Visualizar**, que abre só para ver. Para ajustar, use **Duplicar** (a cópia traz descrições, estimativas e checklists) e mude a cópia, ou esconda os que não usa. Veja [Templates do sistema](/ajuda/templates-sistema).
- **Do escritório**: os seus. **Novo Template** cria um; **Editar** abre o editor. Veja [Criar e editar um Template](/ajuda/templates-editor).

## Excluir um Template do escritório

A lixeira (**Excluir**) pergunta, numa janela do Tramo, **Excluir este modelo? As etapas e tarefas dele também serão apagadas.** O botão vermelho **Excluir** confirma. Um Template que já foi usado em algum projeto não se exclui: o Tramo avisa **Este modelo está em uso por projetos e não pode ser excluído.**

## O que acontece com o projeto

O projeto recebe uma **cópia** das etapas e tarefas no momento em que é criado (ou quando o Template é aplicado depois). Mudar o Template não muda os projetos já criados; mudar um projeto não muda o Template. Na lista de projetos, o Template é o grupo em que o projeto aparece.

> [!QUEM-PODE]
> Só a gestão abre Processos e Templates: Sócio Titular, Administrador e Gerente. O Coordenador e o Colaborador recebem os Templates prontos, dentro dos projetos.

> [!CELULAR]
> No celular, a página mostra o aviso **No celular os modelos são para consulta e ajustes simples. Para montar e reorganizar, o ideal é usar o computador.** O ✕ esconde o aviso até você fechar a aba.

## Perguntas comuns

**Ajustei o Template e o projeto não mudou.** É assim que funciona: o projeto tem uma cópia. Ajuste o projeto no Quadro, ou crie um projeto novo com o Template ajustado.

**Quero excluir um Template, mas o Tramo não deixa.** Ele já foi usado em projetos. Deixe-o na lista ou renomeie-o com um aviso no nome (por exemplo, "antigo — não usar").

**Onde defino a margem do Template?** Em **Financeiro › Configuração Inicial**, no modo de margem **Por Template** (só para os Templates do escritório; duplique o do sistema para dar margem à cópia).
