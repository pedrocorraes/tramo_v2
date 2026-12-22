---
id: propostas-rapida
titulo: Proposta Rápida
resumo: O cartão Nova Proposta Rápida, em Clientes: cliente, projeto e categoria (obrigatórios) e o modelo de briefing; Iniciar Proposta cria tudo.
modulo: pipeline
ordem: 2
papeis: [owner, admin, manager]
plano: crm_funnel
rotas: []
palavras_chave: [proposta rápida, nova proposta, iniciar proposta, lead, capturar lead, primeiro contato, momento zero, cliente novo, proposta de projeto]
relacionados: [propostas-pagina, clientes-abas, pipeline-visao, briefings-modelos, conceito-ciclo-do-projeto]
arquivos: [src/pages/Clients.tsx, src/services/proposalService.ts, src/services/projectService.ts, src/components/finance/NovaCategoriaInline.tsx, src/hooks/useCategoriasReceita.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Chegou um cliente novo? A **Proposta Rápida** registra o contato em quatro campos e cria, de uma vez, o cliente, o projeto em fase de proposta e a página da proposta. É por aí que começa o funil de vendas.

## Passo a passo

1. No menu, abra **Clientes e Fornecedores** (no plano Basic, o item se chama **Clientes**). O cartão **Nova Proposta Rápida** fica no alto, nas abas **Ativos** e **Leads**.
2. Preencha **Nome do Cliente** e **Nome do Projeto**.
3. Escolha a **Categoria** (a Categoria de Receita, que é também o tipo do projeto) e o **Modelo de Briefing**. O modelo já vem com o primeiro da lista. Os três primeiros campos são obrigatórios (os rótulos levam um \*): o que faltar aparece numa caixa vermelha, **Por favor, preencha …**, e nada é criado. O Sócio Titular e o Administrador têm, ao lado de **Categoria**, o link **+ Nova categoria**, para criar uma categoria de receita ali mesmo (veja [Criar um projeto](/ajuda/projetos-criar)).
4. Clique em **Iniciar Proposta**.

![O cartão Nova Proposta Rápida, com os quatro campos e o botão Iniciar Proposta](print:propostas-rapida/01-proposta-rapida)
*Cliente, projeto, categoria e modelo de briefing; os obrigatórios levam um asterisco. Iniciar Proposta cria tudo e abre a proposta.*

## O que acontece depois

- O Tramo cria o **cliente** (só com o nome; o resto do cadastro você completa em Clientes), o **projeto** com o status **Proposta**, sem Template, e a **proposta**, já com o modelo de briefing escolhido. A página da proposta abre em seguida. Veja [A página da proposta](/ajuda/propostas-pagina).
- O cliente aparece na aba **Leads** de Clientes enquanto a proposta está aberta. Veja [Ativos, Leads e Antigos](/ajuda/clientes-abas).
- A proposta entra no grupo **Propostas** de Meus Projetos e do Pipeline, na primeira etapa do funil.
- Se já existe um cliente com o mesmo nome, o Tramo pergunta: **Usar o cliente existente** liga a proposta a ele (e o reativa, se estiver arquivado); **Criar novo mesmo assim** cria outro cadastro. Se já existe um projeto com o mesmo nome, ele avisa.

> [!DICA]
> O Template de processo não se escolhe aqui: ele entra no **Fechar Contrato**, quando o projeto vira produção. Até lá a proposta não tem fases nem tarefas. Veja [Fechar Contrato e ativar o projeto](/ajuda/propostas-fechar-contrato).

> [!QUEM-PODE]
> O cartão aparece para a gestão (Sócio Titular, Administrador e Gerente) no plano Premium. Fora do plano, o lugar dele mostra o cadeado **Nova Proposta Rápida · Disponível no plano Premium**.

## Perguntas comuns

**O cliente já está cadastrado. Preciso digitar o nome de novo?** Sim: digite o mesmo nome e, na pergunta, escolha **Usar o cliente existente**.

**Quero uma proposta para um cliente que já tem projeto.** Pode: o cliente fica com o projeto em andamento e a proposta nova, lado a lado.

**Posso criar o projeto direto, sem proposta?** Sim, pelo **Novo Projeto** de Meus Projetos: ele nasce **Em Andamento**, sem passar pelo funil. Veja [Criar um projeto](/ajuda/projetos-criar).

**Não vejo o campo Modelo de Briefing.** Se a lista diz **Nenhum modelo disponível**, o escritório ocultou os modelos do sistema: restaure em **Briefings › Modelos ocultos**.

**A lista de categorias está vazia.** As categorias são as de **Financeiro › Categorias** (num escritório novo elas já nascem com ele). Vazia, a caixa diz quem pode criar: os sócios, pelo **+ Nova categoria** ou em Financeiro › Categorias.
