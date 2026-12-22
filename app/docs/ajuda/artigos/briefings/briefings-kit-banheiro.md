---
id: briefings-kit-banheiro
titulo: O kit banheiro do modelo
resumo: O card Kit banheiro do construtor: a lista sugerida de louças e metais, Aparece quando, a quantidade por peça e como chega ao projeto.
modulo: briefings
ordem: 7
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [kit banheiro, louças e metais, torneira do lavatório, ducha higiênica, registro, papeleira, toalheiro, cabide, saboneteira, aparece quando, lista sugerida, kit por banheiro, metais do banheiro, importar itens do briefing]
relacionados: [briefings-modelos, projetos-eletros-do-briefing, briefings-preencher, projetos-referencias-eletros]
arquivos: [src/components/briefing/privativo/KitBanheiroCard.tsx, src/utils/kitBanheiro.ts, src/utils/briefingItems.ts, src/utils/lavatorioExterno.ts, src/components/projects/items/ProjectItemsCard.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Todo banheiro leva as mesmas louças e metais: torneira, ducha higiênica, registros, papeleira, toalheiros. Em vez de perguntar isso no briefing, o modelo tem um **kit banheiro**: a lista do que entra em cada banheiro do projeto, pré-lançada na lista **Eletros e mobiliário** pelo **Importar itens do briefing**, sem ninguém digitar.

## O card no construtor

![O card Kit banheiro no construtor do modelo, com os itens e a coluna Aparece quando](print:briefings-kit-banheiro/01-kit-banheiro)
*Cada item tem o nome, "Aparece quando", a quantidade e a lixeira; embaixo, + Item do kit e Restaurar a lista sugerida.*

1. Abra o construtor do modelo (**Personalizar**, **Editar** ou **Novo Modelo**, na página Briefings) e vá ao setor **Privativo**: o card **Kit banheiro** fica ao lado do Banheiro privativo. Ele existe só no construtor; o briefing não o mostra.
2. Cada linha tem o **nome** do item, **Aparece quando**, a quantidade (**×**) e a lixeira **Tirar do kit**; as setas mudam a ordem.
3. **+ Item do kit** acrescenta um item seu (ele nasce **Sempre**). **Usar a lista sugerida** / **Restaurar a lista sugerida** volta à lista do Tramo.
4. **Salvar Modelo** grava.

## A lista sugerida

| Item | Aparece quando |
|---|---|
| Torneira do lavatório, Válvula e sifão da cuba, Toalheiro de rosto | tem Cuba |
| Ducha higiênica, Acabamento da válvula de descarga, Papeleira | tem Vaso sanitário |
| Registro de pressão (chuveiro), Registro de gaveta (geral) | tem Chuveiro |
| Toalheiro de corpo, Cabide (gancho), Saboneteira / porta-sabonete líquido | Sempre |

O modelo do sistema e os modelos novos vêm com essa lista. Um modelo do escritório criado antes do kit abre com o kit **vazio** (**Kit vazio — nada é pré-lançado**) e o botão **Usar a lista sugerida**.

## Aparece quando

O item só vai para o banheiro que tem o campo escolhido marcado: **Sempre**, **tem Cuba**, **tem Vaso sanitário**, **tem Chuveiro**, **tem Bidê** ou **tem Banheira de imersão ou Hidromassagem**. E ele acompanha a **quantidade** do campo:

- Cuba 2 no banheiro da suíte: Torneira do lavatório 2, Válvula e sifão 2, Toalheiro de rosto 2.
- Chuveiro 2: os dois registros em 2.
- Lavatório externo com "são duas cubas": uma cuba a mais para os itens da Cuba; sem a Cuba marcada, o lavatório externo vale como uma cuba.
- Bidê e cada banheira valem 1; **Sempre** é 1 por banheiro.
- A quantidade do kit (o **×**) é por peça: um item ×2 num banheiro com 2 chuveiros dá 4.

## Onde o kit cai

Em todo banheiro do briefing: Banheiro social, Banheiro de apoio da Área gourmet, Banheiro privativo, o banheiro da Suíte principal e o de cada dormitório, o Banheiro de serviço e a Suíte de serviço (esses dois entram com Cuba, Vaso sanitário e Chuveiro, então recebem o kit inteiro). Cada banheiro é um grupo da lista do projeto. O kit não repete um campo que o briefing já marcou: se o escritório puser "Cuba" no kit, ela não nasce duas vezes.

## No briefing e na lista

- O briefing recebe uma **cópia** do kit ao nascer, como faz com o resto do modelo: mudar o kit depois vale para os próximos briefings.
- O kit chega ao projeto pelo **Importar itens do briefing**, no cartão **Eletros e mobiliário**: é o kit da cópia do briefing, com os banheiros já marcados. Depois disso, a lista acompanha o briefing.
- Um briefing de antes do kit não tem a cópia: o **Importar itens do briefing** usa o kit do modelo, com os banheiros desmarcados. Marque os que recebem o kit; ao importar, o briefing passa a guardar a cópia.
- Na lista do projeto, os itens do kit são **Louças e metais**, com a quantidade do briefing. Pelo lápis, a quantidade se muda à mão: o item fica **quantidade definida à mão** e deixa de acompanhar o briefing até **Voltar ao automático**. Desmarcar o Chuveiro tira os registros (vazios saem sozinhos; com informação, o Tramo pergunta). Veja [Os eletros e o mobiliário que nascem do briefing](/ajuda/projetos-eletros-do-briefing).

> [!DICA]
> Um item que o escritório sempre especifica (porta-escova, ducha de mão) entra uma vez no kit e aparece em todos os banheiros de todos os projetos novos.

> [!QUEM-PODE]
> O construtor é da gestão: Sócio Titular, Administrador e Gerente. **Novo Modelo** e **Personalizar** são do plano Pro em diante.

## Perguntas comuns

**O kit não apareceu num banheiro.** Se o cartão ainda mostra **Importar itens do briefing**, nada foi pré-lançado: use o botão. Depois, confira se o banheiro tem algo marcado (o Banheiro de apoio só existe com um campo marcado) e se os itens do kit têm o "Aparece quando" que o banheiro atende: num banheiro só com Chuveiro, a torneira e a papeleira não entram.

**Tirei um item do kit e ele continua nos briefings antigos.** O briefing guarda a cópia do kit de quando nasceu. O modelo vale para os próximos.

**Quero 2 toalheiros de corpo por banheiro.** Ponha ×2 no item: ele é "Sempre", então entra em 2 un. em cada banheiro.
