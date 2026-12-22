---
id: portal-o-que-o-convidado-ve
titulo: O que o convidado vê
resumo: As abas do portal (Documentos, Obra, Arquivos e o Financeiro), o que o cliente e o construtor fazem em cada uma e o que depende do plano.
modulo: portal
ordem: 4
papeis: [owner, admin, manager, guest]
plano: client_portal
rotas: [/guest/project/:projectId]
palavras_chave: [continuação do briefing, portal, o que o cliente vê, abas do portal, documentos no portal, arquivos no portal, financeiro no portal, parcelas, eletros no portal, briefing no portal, atas no portal]
relacionados: [obra-no-portal, portal-o-que-e, portal-aceitar-convite, projetos-referencias-eletros, briefings-ler-imprimir]
arquivos: [src/pages/GuestProjectView.tsx, src/components/layout/GuestLayout.tsx, src/components/projects/items/ProjectItemsCard.tsx, src/components/briefing/view/BriefingReadModal.tsx, src/components/projects/modals/ProjectFinanceModal.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Ao abrir um projeto no portal, o convidado vê o cabeçalho com o nome do projeto e do cliente e, logo abaixo, as abas. Quais abas, e o que dá para fazer em cada uma, depende do tipo de acesso (cliente ou construtor) e do plano do escritório.

## As abas

![O portal do cliente, com as abas Documentos, Obra e Arquivos e o botão Financeiro](print:portal-o-que-o-convidado-ve/01-abas)
*O cliente vê Documentos, Obra, Arquivos e o botão Financeiro; o construtor, Obra e Arquivos.*

| Aba | Quem vê | O que há | O que o convidado faz |
|---|---|---|---|
| **Documentos** | cliente | a **Ficha Técnica do Cliente**, o **Local da Obra**, os **Briefings**, a lista **Eletros e mobiliário** e as **Atas de Reunião** | lê tudo; cadastra os eletros e mobiliário dele |
| **Obra** | cliente e construtor (Premium) | a **Régua de Marcos** e o **Diário de Obra** | muda o status das etapas e escreve no diário, em nome próprio |
| **Arquivos** | cliente e construtor (Pro) | os arquivos e as pastas do projeto | abre e baixa; não envia nem exclui |
| **Financeiro** (botão) | cliente (Pro) | o Valor Contratado, o Total Recebido, o que falta receber e as parcelas | só lê |

Sem a aba no plano do escritório, ela não aparece para o convidado; sem a aba Obra, o portal abre em Documentos (cliente) ou Arquivos (construtor).

## Documentos, em detalhe

- **Ficha Técnica do Cliente** e **Local da Obra**: os dados do cadastro, só para leitura. Para corrigir, o cliente fala com o escritório.
- **Briefings**: o olho abre a leitura do briefing, setor a setor, só o que o modelo mostra e foi preenchido. O briefing copiado de outro projeto do mesmo cliente mostra, embaixo do nome, **Continuação do briefing de [nome do projeto]**, sem link. Um item do briefing que está na lista de eletros aparece sublinhado: o clique abre a janela do item, com a foto e as medidas.
- **Eletros e mobiliário**: a mesma lista que o escritório vê, agrupada por cômodo, com o filtro **Todos / Eletro / Mobiliário / Louças e metais** e o selo **Já possui**. O cliente clica em **Adicionar Item** para cadastrar o que já tem (nome, dimensões, link, observações e fotos), e edita ou remove só o que ele mesmo cadastrou. Ele não divide itens nem traz de volta os apagados. Veja [Referências e Eletros e mobiliário](/ajuda/projetos-referencias-eletros).
- **Atas de Reunião**: o olho abre a ata inteira, só leitura.

## Obra

O status de cada etapa e as notas do diário, com foto, em nome próprio (**Nome · Cliente** ou **Nome · Construtor**); o convidado não edita nem apaga as próprias notas. Veja [A obra no portal](/ajuda/obra-no-portal).

## Financeiro

A janela mostra o **Valor Contratado**, o **Total Recebido**, **Falta Receber** e a lista das parcelas, com o que já foi recebido. Sem Valor Contratado informado pelo escritório, a janela diz isso. O cliente não marca nada como pago; isso é do escritório.

## O cabeçalho do portal

A logo e o nome do escritório (no Premium, a logo e a cor do escritório; no Pro, a marca do Tramo com o nome), o título **Portal da Obra** e o botão **Sair**. A seta volta para **Seus projetos**.

> [!QUEM-PODE]
> O convidado vê só os projetos em que foi convidado e só o que a tabela acima lista; ele nunca entra no sistema do escritório. O que a equipe escreve ele lê; o que ele escreve é dele.

## Perguntas comuns

**O cliente quer anexar um arquivo.** Pelo portal não dá: a aba Arquivos é só leitura. Peça o arquivo por e-mail e anexe pela página do projeto.

**O cliente cadastrou um eletro errado.** A gestão edita ou remove qualquer item pela aba Documentos do projeto.

**O cliente não vê a aba Obra.** A obra no portal é do plano Premium. No Pro, ele vê Documentos, Arquivos e o Financeiro.
