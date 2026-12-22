---
id: propostas-fechar-contrato
titulo: Fechar Contrato e ativar o projeto
resumo: A janela Fechar Contrato: o Template de processos, o que vai acontecer (status, início, Valor Contratado, briefing) e Ativar Projeto.
modulo: pipeline
ordem: 5
papeis: [owner, admin, manager]
plano: crm_funnel
rotas: []
palavras_chave: [fechar contrato, ativar projeto, contrato fechado, proposta aprovada, converter proposta, virar projeto, template de processos, valor contratado, início do projeto, briefing oficial]
relacionados: [propostas-pagina, conceito-ciclo-do-projeto, projetos-equipe, propostas-pre-dimensionamento, financeiro-valor-contratado]
arquivos: [src/components/projects/ProposalDetailsView.tsx, src/services/proposalService.ts, src/utils/briefingZipper.ts, src/services/projectService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O cliente aprovou? **Fechar Contrato** transforma a proposta em projeto de verdade: o status muda para **Em Andamento**, o projeto ganha a data de início, o Valor Contratado, as fases do Template e o briefing. A janela mostra tudo isso antes de você confirmar.

## Passo a passo

1. Na página da proposta, clique em **Fechar Contrato**, no alto.
2. Em **Template de processos**, escolha o Template que cria as fases e as tarefas do projeto, ou **Sem template** (nenhuma fase nova).
3. Leia a lista **O que vai acontecer**.
4. Clique em **Ativar Projeto**.

![A janela Fechar Contrato, com o Template escolhido e a lista do que vai acontecer](print:propostas-fechar-contrato/01-fechar-contrato)
*A janela diz, linha a linha, o que o Tramo vai gravar. Ativar Projeto confirma.*

## O que vai acontecer

- **Status do projeto**: Em Andamento.
- **Início do projeto**: hoje; se o projeto já tem uma data de início, ela é mantida. É a data que as Métricas usam. Veja [Como cada número é contado](/ajuda/metricas-como-conta).
- **Valor Contratado**: o **Valor Total Estimado** da proposta, que depois se muda em **Financeiro › Editar Orçamento**; se o projeto já tem um Valor Contratado, ele é mantido; sem valor na proposta, fica em branco.
- **Template**: o escolhido, com o número de fases e as tarefas dele; ou **sem template — nenhuma fase nova**. Se o projeto já tem fases além da Geral ou tarefas, o Template **não é aplicado** (a janela avisa; use **Adicionar Template** na tela do projeto, se precisar).
- **Briefing**: com o rascunho do pré-dimensionamento salvo, o briefing é **criado** com o modelo da proposta e os ambientes; se o projeto já tem um briefing, ele é **completado só nos campos vazios**; com dois ou mais, **nenhum é criado nem alterado**; sem rascunho, nenhum briefing é criado. Veja [Pré-dimensionamento](/ajuda/propostas-pre-dimensionamento).

Depois de ativar, a página abre na aba **Processos** do projeto, já com as fases. O cliente passa a **Ativo** em Clientes, e a proposta sai do funil.

## Quando algo não dá certo

- O contrato é o primeiro passo e é gravado de uma vez, com a hora e quem fechou. Se ele falhar, nada muda e a janela mostra **O contrato não foi fechado** com o motivo.
- Se o contrato fechou e algo depois falhou (o Template, o valor, o briefing), o Tramo diz **Contrato fechado, mas …** com o que faltou e onde resolver. O projeto está ativo.
- **Este contrato já foi fechado em …**: alguém fechou antes (em outra aba, por exemplo). **Recarregar** mostra o projeto. Um contrato nunca é fechado duas vezes.
- Cliente arquivado: a janela pede **Reativar e continuar** antes de fechar.

> [!ATENCAO]
> Fechar o contrato não tem volta pela tela: a proposta vira projeto e não volta a ser proposta. Confira o Template e o briefing na lista antes de clicar em **Ativar Projeto**.

> [!QUEM-PODE]
> Sócio Titular, Administrador e Gerente. Para os outros papéis, o botão não aparece.

## Perguntas comuns

**Escolhi o Template errado.** Na tela do projeto, as fases e tarefas se editam como em qualquer projeto. Um Template a mais entra por **Adicionar Template** só quando o projeto está sem Template. Veja [Adicionar um Template a um projeto sem Template](/ajuda/projetos-template-depois).

**O Valor Contratado veio em branco.** A proposta estava sem **Valor Total Estimado**. Informe em **Financeiro › Editar Orçamento**, na janela Financeiro do projeto. Veja [Valor Contratado](/ajuda/financeiro-valor-contratado).

**E a equipe do projeto?** Entra depois, por **+ Equipe**, na tela do projeto. Veja [Equipe do projeto](/ajuda/projetos-equipe).
