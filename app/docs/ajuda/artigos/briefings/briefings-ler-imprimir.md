---
id: briefings-ler-imprimir
titulo: Ler, imprimir e salvar em PDF
resumo: A leitura por setor (só o que o modelo mostra e foi preenchido), o clique que abre o item, o status, Editar e Salvar PDF em folhas A4.
modulo: briefings
ordem: 4
papeis: [owner, admin, manager, team, member, guest]
plano:
rotas: [/briefings/:id]
palavras_chave: [continuação do briefing, continuado em, ler briefing, visualizar briefing, imprimir briefing, salvar pdf, pdf do briefing, impressão, folha a4, capa, logo na impressão, pop-up bloqueado, voltar, já possui, item sublinhado]
relacionados: [briefings-preencher, projetos-eletros-do-briefing, briefings-o-que-e, projetos-documentos, config-logo]
arquivos: [src/pages/BriefingView.tsx, src/pages/BriefingPrintView.tsx, src/components/briefing/view/BriefingSectionContent.tsx, src/components/briefing/view/ViewHelpers.tsx, src/components/projects/items/ProjectItemPreview.tsx, src/utils/projectPhase.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

A leitura do briefing mostra só o que foi marcado e preenchido, setor a setor, sem campos vazios. Dali saem a edição, o documento em PDF e, num clique, a ficha de cada item da lista **Eletros e mobiliário**.

## Ler

1. Abra o briefing: pelo card **Briefings** da aba **Documentos** do projeto, ou pela lista **Briefings Recentes** da página Briefings.
2. No alto, o nome do modelo, o projeto, o cliente, a data de criação, os **integrantes** do projeto e o selo **Rascunho** ou **Finalizado**. Embaixo, as abas dos sete setores; no rodapé, **Anterior** e **Próximo**.

![A leitura de um briefing, no setor Geral](print:briefings-ler-imprimir/01-leitura)
*Os botões Salvar PDF e Editar ficam no alto; os setores, nas abas.*

- A leitura respeita o **modelo**: os cards que o modelo escondeu quando o briefing nasceu, e os campos escondidos pelo "olho" do modelo, não aparecem, mesmo que tenham algum valor. Os títulos dos cards são os mesmos da edição.
- O item que o cliente já possui aparece com **(já possui)**; o lavatório externo, com a resposta por extenso (**cuba no lavatório externo** ou **2 cubas: dentro e no lavatório externo**).
- Um setor sem nada preenchido diz **Nenhum dado disponível para esta seção**.
- **Editar** abre a edição no mesmo setor; ao salvar e fechar, você volta aqui, também no mesmo setor.
- **Voltar** leva de volta a onde você estava: aberto pelo projeto, volta para a aba **Documentos**.

## Continuação de outro briefing

O briefing copiado de outro projeto do mesmo cliente (veja [Criar um briefing](/ajuda/briefings-criar#copiar-de-outro-projeto-deste-cliente)) mostra a ligação logo abaixo do cabeçalho:

- no briefing novo: **Continuação do briefing de [projeto de origem]**;
- no de origem: **Continuado em [projeto novo]** (se ele foi copiado mais de uma vez, os projetos aparecem separados por vírgula).

![A leitura de um briefing copiado, com a linha Continuação do briefing de…](print:briefings-ler-imprimir/04-continuacao)
*O nome do projeto abre a página dele, para quem pode abrir.*

O nome do projeto é um link para quem pode abrir aquele projeto; para os outros, é só o nome. No portal, o cliente vê só **Continuação do briefing de [nome]**, sem link.

## O clique nos itens

![A leitura do setor Serviço, com a janela de um item aberta pelo clique](print:briefings-ler-imprimir/03-item-na-leitura)
*O item sublinhado está na lista do projeto; o clique abre a ficha dele, com a foto e as medidas.*

Na leitura, o item que está na lista **Eletros e mobiliário** do projeto aparece com um **sublinhado pontilhado**: o clique abre a ficha dele (foto, dimensões, observações, link, e cada parte, se o item foi dividido). Um item marcado no briefing e ainda sem linha na lista diz **Ainda não está em Eletros e mobiliário — vai ao sair da edição do briefing**. O que não vai para a lista (alvenaria, instalações) não tem clique. No portal, o cliente tem o mesmo clique. Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).

## Salvar em PDF

1. Clique em **Salvar PDF**. Uma nova aba abre com o documento pronto.
2. A aba monta as folhas A4 e abre a janela de impressão do navegador sozinha. Em **Destino**, escolha **Salvar como PDF**.
3. Se fechar a janela de impressão, o botão **Salvar PDF** da própria aba abre de novo.

![A primeira folha do documento do briefing, com a capa](print:briefings-ler-imprimir/02-impressao)
*A capa traz o projeto, o cliente, o tipo, a fase, os integrantes, o escritório e as datas.*

O documento:

- **Capa**: "Briefing de projeto", o nome do projeto e do modelo; **Cliente**, **Tipo**, **Fase** (**Em Andamento**, **Acompanhamento**, **Proposta**, **Arquivado** ou **Proposta perdida**); **Integrantes** (as pessoas cadastradas em Integrantes na aba Documentos, com relação, ocupação e nascimento); **Escritório**, **Emitido em**, **Última atualização**, **Endereço da obra**, e-mail e telefone; **Pets**.
- **Folhas**: cada uma com a logo e "Briefing — projeto" no cabeçalho e, no rodapé, o escritório, **Página X de Y** e "Gerado com Tramo". O conteúdo é o mesmo da leitura (os mesmos cards e campos, com os mesmos títulos, o "(já possui)" e a resposta do lavatório externo), sem os cliques.
- No plano Premium, a logo e a cor são as do escritório; nos outros planos, a logo e a cor do Tramo.

Se o navegador bloquear a nova aba, o Tramo avisa: **O navegador bloqueou a janela do PDF. Permita janelas (pop-ups) para este site e clique em Salvar PDF de novo.** A leitura continua na tela.

> [!ATENCAO]
> Na janela de impressão, deixe a escala em 100% e, no Safari, desmarque "Imprimir cabeçalhos e rodapés": com escala maior, cada folha vira duas.

> [!QUEM-PODE]
> Qualquer pessoa do escritório lê e salva o PDF. **Editar** aparece para a gestão e para o Coordenador nos projetos em que está na equipe. No portal, o cliente abre a leitura do briefing pelo olho da lista (sem Editar e sem PDF), com o clique nos itens.

## Perguntas comuns

**Um card preenchido não aparece na leitura.** O modelo do briefing o escondeu (ou escondeu o campo com o "olho") antes de o briefing nascer. A leitura e o PDF seguem o modelo; a edição continua mostrando o que o modelo mostra.

**O PDF saiu com a logo do Tramo, não a do escritório.** A marca do escritório na impressão é do plano Premium.

**A capa mostra a fase "Acompanhamento".** É a fase atual do projeto, como na tela do projeto; um projeto arquivado mostra **Arquivado**, e uma proposta perdida, **Proposta perdida**.
