---
id: projetos-eletros-do-briefing
titulo: Os eletros e o mobiliário que nascem do briefing
resumo: Como a lista Eletros e mobiliário segue o briefing: o Importar itens do briefing, o que vai, quantidades, Dividir e o que sai.
modulo: projetos
ordem: 16
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [eletros e mobiliário, itens do briefing, sincronia do briefing, ao sair da edição, remover também, fora do briefing, trazer de volta, fora do card e ainda no briefing, dividir, quantidade desta parte, importar itens do briefing, trazer itens do briefing, briefing novo sem itens, cadeiras pelos lugares, só se já possui, kit banheiro]
relacionados: [projetos-referencias-eletros, briefings-preencher, briefings-kit-banheiro, briefings-ler-imprimir, briefings-criar]
arquivos: [src/utils/briefingItems.ts, src/utils/itensProjeto.ts, src/services/briefingItemsSyncService.ts, src/components/projects/items/ProjectItemsCard.tsx, src/pages/settings/BriefingForm.tsx]
publico: sim
atualizado_em: 2026-12-09
aula:
---

O briefing diz o que entra em cada ambiente; a lista **Eletros e mobiliário** do projeto é o que precisa ser comprado ou medido. O Tramo liga as duas coisas: cada briefing tem o seu projeto (um briefing por projeto). Depois do primeiro **Importar itens do briefing**, no cartão do projeto, a lista acompanha o briefing: ao sair da edição, os itens marcados viram linhas da lista, no cômodo certo, com a quantidade certa. Mudou o briefing, muda a lista.

## O que o briefing manda

- **Os itens com família.** Cada campo do briefing sabe se é **Eletro** (geladeira, cooktop, TV), **Mobiliário** (mesa, sofá, cama) ou **Louças e metais** (cuba, vaso, chuveiro). O que não tem família (alvenaria, instalações, nicho, água quente) não vai.
- **A marcenaria só se já possui.** Armários, guarda-roupa, estante e cristaleira só entram quando o cliente marcou **já possui** no chip; aí vão como Mobiliário.
- **Os assentos.** A mesa (Cozinha, Sala de jantar, Área gourmet) cria as **cadeiras** pelo número de lugares; a ilha, a península e o balcão com refeição criam as **banquetas**. A peça em si (ilha, balcão) é marcenaria e não vai.
- **A torre quente é informação:** o forno e o micro-ondas são os da cocção, com o detalhe **na torre quente**.
- **O kit banheiro**, por banheiro, pelo que o banheiro tem marcado. Veja [O kit banheiro do modelo](/ajuda/briefings-kit-banheiro). O Banheiro de serviço e a Suíte de serviço entram com Cuba, Vaso sanitário e Chuveiro e o kit completo.
- **Os cômodos**: o closet e o banheiro de uma suíte, o Banheiro de apoio da Área gourmet e cada dormitório são grupos próprios da lista.
- **O lavatório externo**: com a Cuba marcada, a resposta do briefing decide se é a mesma cuba (**no lavatório externo**) ou uma a mais (**Cuba (lavatório externo)**, e os itens do kit da Cuba em dobro); sem a Cuba, o lavatório tem a cuba dele.
- Um **Outro item** vai pela família escolhida em **Vai para Eletros e mobiliário como**.
- O que o modelo escondeu, o campo oculto pelo olho e o ambiente desligado não vão.

## O primeiro passo: Importar itens do briefing

Um briefing novo não cria os itens sozinho. Quando quiser a lista, abra o projeto, aba **Documentos**, e clique em **Importar itens do briefing**, no cartão **Eletros e mobiliário**.

1. A janela **Importar itens do briefing** mostra o que o briefing marca, por cômodo, com uma caixinha por item. Tudo vem marcado.
2. Um item cadastrado à mão com o mesmo nome oferece **Usar o existente** (liga o item e o põe no cômodo) ou **Criar novo**.
3. O bloco **Kit banheiro** tem uma caixinha por banheiro. O kit é a cópia guardada no briefing, e os banheiros já vêm marcados.
4. Desmarque o que não quer agora e clique em **Importar N itens**.

O aviso resume: **12 itens importados, 2 ligados aos que já existiam. Daqui em diante o briefing cria e tira os itens sozinho ao sair da edição.**

O que ficou desmarcado não nasce sozinho depois. Ele aparece no fim do cartão, na linha **Fora do card e ainda no briefing**, e **Trazer de volta** o cria.

![A janela Importar itens do briefing, com os itens por cômodo e o kit por banheiro](print:projetos-eletros-do-briefing/02-trazer-itens)
*Cada item com a caixinha; os cadastrados à mão com o mesmo nome oferecem Usar o existente.*

## Depois do Importar: ao sair da edição

Depois do primeiro **Importar itens do briefing**, ao sair da edição do briefing por qualquer saída (**Salvar e Fechar**, **Salvar final**, a seta do cabeçalho ou **Voltar** no setor Geral), o Tramo compara o briefing com a lista e cria o que falta, numa gravação só. O aviso discreto no rodapé resume: **35 itens foram para Eletros e mobiliário · 1 saiu · 2 quantidades acertadas**.

- Nome igual no mesmo cômodo vira um item só (o Micro-ondas da cocção e o da torre quente). Um item cadastrado à mão nunca é juntado.
- O item nasce em nome de quem saiu da edição; essa pessoa e a gestão o completam, e só a gestão o remove.
- O **Fechar Contrato** cria o briefing, mas não cria itens: eles vêm pelo **Importar itens do briefing**, como em qualquer briefing novo.

## Quantidades

- O item acompanha o briefing: Geladeira 2 → 3 no briefing, e a lista diz **1 quantidade acertada**.
- **Dividir**, no item com 2 ou mais unidades, separa as partes (6 + 2; 2 + 1 + 1): a janela **Dividir "Cadeira"** tem uma linha por parte, **+ outra parte** e a conta **soma 8 de 8**; o botão só liga quando a soma bate. A primeira parte fica no item (com a foto); as outras nascem vazias. Dali em diante o briefing não mexe nas partes: se a quantidade mudar, a lista avisa **o briefing diz 9, os itens somam 8 — Ajuste as partes pelo lápis.**, e a **Quantidade desta parte**, no lápis, acerta.
- Um item do **kit banheiro** com a quantidade mudada no lápis fica **definida à mão** e não é mais acertado; **Voltar ao automático**, no lápis, o devolve ao briefing.

![A janela Dividir, com duas partes e a soma conferida](print:projetos-eletros-do-briefing/01-dividir)
*As partes têm de somar a quantidade do briefing; a primeira fica no item.*

## Quando um item sai do briefing

Desmarcar o chip, desligar o ambiente, apagar o dormitório ou tirar o "já possui" da marcenaria tira o item do briefing. Na saída:

- item **vazio** (sem foto, medidas, observação, link nem nome mudado) sai sozinho (**1 saiu**);
- item **com informação**: a janela **Este item saiu do briefing, mas tem informação em Eletros e mobiliário** lista o que ele tem (**Coifa (medidas)**) e pergunta **Remover também de Eletros e mobiliário?** — **Remover** apaga; **Manter** deixa o item na lista com a linha **fora do briefing** (**1 ficou fora do briefing**). Marcar o chip de novo liga o mesmo item outra vez.

## Fora do card e ainda no briefing

Remover pela lixeira um item que veio do briefing não o traz de volta na próxima saída. Ele fica na linha **Fora do card e ainda no briefing: Coifa · Trazer de volta**, no fim do cartão, junto com o que ficou desmarcado no **Importar itens do briefing**.

- **Trazer de volta** recria todos os itens da linha, cada um no cômodo dele.
- Para trazer só um: desmarque e marque de novo o chip dele no briefing, na mesma edição.

![O fim do cartão, com a linha Fora do card e ainda no briefing e o botão Trazer de volta](print:projetos-eletros-do-briefing/03-apagados-trazer-de-volta)
*O item continua marcado no briefing; Trazer de volta o recria no cômodo dele.*

## Briefings criados antes

Um briefing feito antes dessa ligação também não cria nada sozinho: use o mesmo **Importar itens do briefing**. Se esse briefing não guarda a cópia do kit banheiro (os de antes do kit), a janela usa o kit do modelo, com os banheiros desmarcados: marque os que recebem o kit. Ao importar, o briefing passa a guardar essa cópia.

Os projetos que já tinham a lista ligada ao briefing continuam como estavam, sem o botão.

> [!QUEM-PODE]
> **Importar itens do briefing**, Dividir e Trazer de volta são de quem edita o briefing: a gestão e o Coordenador, em qualquer projeto. Depois do Importar, sair da edição cria os itens para essas mesmas pessoas. O Colaborador e o cliente do portal cadastram e mudam só os itens deles.

> [!ATENCAO]
> Duas pessoas no mesmo briefing e na mesma lista: a lista lê o briefing de novo antes de cada gravação. Se alguém gravou no meio de um **Dividir**, o Tramo desfaz as partes e pede **Tente de novo**.

## Perguntas comuns

**Criei o briefing e a lista ficou vazia.** É o esperado: o briefing novo não cria os itens sozinho. Clique em **Importar itens do briefing**, no cartão **Eletros e mobiliário**.

**Marquei o chip e o item não apareceu.** Se o cartão ainda mostra **Importar itens do briefing**, o briefing ainda não foi importado: use o botão. Depois do Importar, os itens nascem ao sair da edição. Na leitura do briefing, o item marcado e ainda sem linha aparece como **pendente**: saia da edição (qualquer saída) e ele nasce.

**A Cristaleira não foi para a lista.** É marcenaria: só vai com **já possui** marcado no chip. Sem a marca, ela é feita no projeto.

**Quero dois itens "Geladeira" na Cozinha.** Pelo briefing, a Geladeira é um item com quantidade; use **Dividir** para ter um por aparelho (2 = 1 + 1), cada um com a própria foto e medidas.
