---
id: propostas-pagina
titulo: A página da proposta
resumo: A proposta aberta: Etapa da Negociação (o funil), Ficha do Cliente, Pré-dimensionamento, Estruturação do Orçamento e Fechar Contrato.
modulo: pipeline
ordem: 3
papeis: [owner, admin, manager]
plano: crm_funnel
rotas: []
palavras_chave: [proposta, página da proposta, etapa da negociação, funil, ficha do cliente, estruturação do orçamento, valor total estimado, prazo estimado, condições de pagamento, escopo dos serviços, negociação]
relacionados: [propostas-fechar-contrato, propostas-pre-dimensionamento, pipeline-visao, templates-funil, projetos-atas]
arquivos: [src/components/projects/ProposalDetailsView.tsx, src/components/projects/proposal/ProposalStepper.tsx, src/components/projects/proposal/ProposalBudgetCard.tsx, src/pages/ProjectDetails.tsx, src/utils/proposalAccess.ts, src/components/finance/ValorInput.tsx, src/hooks/useBackNavigation.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Enquanto o contrato não é fechado, abrir o projeto mostra a **página da proposta**: a etapa da negociação, os dados do cliente, o pré-dimensionamento, o orçamento e as atas das reuniões. É nela que a negociação é acompanhada até o **Fechar Contrato**.

## O que há na página

![A página de uma proposta aberta, com a etapa da negociação e os cartões](print:propostas-pagina/01-proposta)
*No alto, o nome, o cliente e o botão Fechar Contrato; abaixo, a Etapa da Negociação e os cartões.*

- **Cabeçalho**: o nome do projeto, **Cliente: …** (o nome abre a ficha do cliente) e o botão **Fechar Contrato**. A seta de voltar leva à tela de onde você abriu a proposta (o Pipeline, a ficha do cliente, o Dashboard…); aberta pelo menu, pelo endereço ou depois de atualizar a página, volta para Meus Projetos. Veja [Fechar Contrato e ativar o projeto](/ajuda/propostas-fechar-contrato).
- **Etapa da Negociação**: as etapas do funil do escritório, numa linha. A atual fica em destaque; as anteriores, marcadas. Clique numa etapa para mover a proposta; a mudança aparece no Pipeline e nas Métricas. Se o banco recusar, o Tramo avisa e a etapa fica onde estava.
- **Quadro Geral**, logo abaixo da Etapa da Negociação: as tarefas da proposta, em lista (a visita técnica, o estudo preliminar, a reunião de apresentação). **+ Nova tarefa** cria uma tarefa na fase Geral da proposta; clique numa tarefa para abrir a janela de sempre. Pode atribuir a quem for, também ao Coordenador e ao Colaborador: a pessoa vê a tarefa em Minhas Tarefas e no Calendário, com o nome do projeto, mas sem o botão **Projeto** — a proposta continua só da gestão. As horas dessas tarefas contam como horas do projeto; **Standby** é permitido. Ao marcar a proposta como **Recusada**, as tarefas abertas do Quadro Geral são arquivadas, e **Restaurar Proposta** as devolve.
- **Ficha do Cliente**: nome, ocupação, e-mail, telefone e endereço do cadastro. Sem contato cadastrado, a ficha diz **Dados de contato não preenchidos** e o link **Abrir a ficha do cliente** leva ao cadastro (**Editar Dados**); a seta de lá volta para a proposta.
- **Pré-dimensionamento**: os ambientes e as áreas estimadas, com o rascunho do briefing. Veja [Pré-dimensionamento](/ajuda/propostas-pre-dimensionamento).
- **Estruturação do Orçamento**: **Escopo dos Serviços**, **Valor Total Estimado** (o campo de valor do Financeiro: "42000" é R$ 42.000,00 e "1,5" é R$ 1,50; ao entrar no campo o valor fica selecionado, e o que você digita o substitui), **Prazo Estimado** e **Condições de Pagamento**; **Salvar Orçamento** grava e confirma com **Salvo!**. O valor vira o **Valor Contratado** do projeto no Fechar Contrato.
- **Atas de Reunião**: as mesmas atas do projeto. Veja [Atas de reunião](/ajuda/projetos-atas).

## Onde a proposta aparece

- Em **Meus Projetos**, no grupo **Propostas** (filtro **Ativas / Recusadas**), com o menu ⋮ (**Marcar como Recusada**). Veja [Proposta recusada](/ajuda/propostas-perdida).
- No **Pipeline**, no grupo **Propostas**, na coluna da etapa atual. Veja [Pipeline](/ajuda/pipeline-visao).
- Em **Clientes**, o cliente fica na aba **Leads** enquanto não tem projeto em produção.
- Nas **Métricas**, como proposta aberta, até ser fechada ou perdida.

Uma proposta não tem fases, tarefas, cronograma nem Obra: isso vem com o Fechar Contrato. O endereço é o mesmo do projeto (**/projects/…**); por isso **Ajuda sobre esta tela** abre o artigo da página do projeto.

> [!QUEM-PODE]
> A página da proposta é da gestão: Sócio Titular, Administrador e Gerente. Coordenador e Colaborador não entram em propostas: o endereço os leva ao Dashboard.

> [!ATENCAO]
> A classificação do cliente (Ativo, Lead, Antigo) e as Métricas usam a etapa e a data em que a proposta foi marcada como recusada. Mantenha a etapa em dia.

## Perguntas comuns

**Cliquei numa etapa e nada mudou.** A etapa atual não se clica de novo; escolha outra. Se apareceu um aviso, a troca não foi gravada: tente de novo.

**Quero anexar a proposta em PDF.** Use a aba Arquivos do projeto depois do contrato, ou uma ata com o resumo. A proposta não tem anexos próprios.

**A proposta sumiu da lista.** Ou o contrato foi fechado (o projeto está no grupo do Template) ou ela foi marcada como recusada (filtro **Recusadas**).
