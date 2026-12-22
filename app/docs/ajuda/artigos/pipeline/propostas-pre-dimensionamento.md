---
id: propostas-pre-dimensionamento
titulo: Pré-dimensionamento
resumo: O cartão Pré-dimensionamento: os ambientes com área, a Área Útil, a Área Bruta Estimada (circulação e paredes) e o que vira briefing.
modulo: pipeline
ordem: 4
papeis: [owner, admin, manager]
plano: pre_sizing
rotas: []
palavras_chave: [pré-dimensionamento, área útil, área bruta, área estimada, circulação, paredes, taxas, ambientes da proposta, metragem, rascunho do briefing, salvar rascunho]
relacionados: [propostas-pagina, propostas-fechar-contrato, briefings-criar, briefings-o-que-e]
arquivos: [src/components/projects/proposal/ProposalBriefingCard.tsx, src/utils/areaTotal.ts, src/utils/briefingZipper.ts]
publico: sim
atualizado_em: 2026-11-02
aula:
---

O **Pré-dimensionamento** é a conta de área da proposta: você marca os ambientes que o cliente quer, digita a área de cada um e o Tramo estima a área total da obra. É um rascunho, e é ele que vira o briefing quando o contrato é fechado.

## Marcar os ambientes

1. Na página da proposta, no cartão **Pré-dimensionamento**, marque os ambientes em cada setor: **SERVIÇO**, **SOCIAL** e **PRIVATIVO**.
2. Digite a área de cada um, em m². A **Suíte Principal** tem os sub-ambientes **Banheiro** e **Closet**, cada um com a própria área.
3. **Adicionar Dormitório** acrescenta um dormitório (Dormitório 1, 2…); **Novo Ambiente** acrescenta um ambiente seu, com o nome que você digitar.
4. Clique em **Salvar Rascunho**. A confirmação é **Rascunho salvo com sucesso!**.

![O cartão Pré-dimensionamento, com os ambientes marcados e o Resumo de Áreas](print:propostas-pre-dimensionamento/01-pre-dimensionamento)
*Cada ambiente marcado tem a área; embaixo, a Área Útil e a Área Bruta Estimada.*

## A conta

No rodapé, o **Resumo de Áreas**:

- **Área Útil**: a soma das áreas marcadas, com o número de ambientes.
- **Área Bruta Est.**: a área útil com as **Taxas** de **Circulação** e **Paredes**, em cascata: soma × (1 + circulação) × (1 + paredes). As taxas começam em 15% e 5% e se ajustam pelos botões − e +.
- A conta por extenso, logo abaixo, é a mesma frase que aparece no briefing, na leitura e na impressão.

## O que vira briefing

No **Fechar Contrato**, os ambientes marcados e as áreas vão para o briefing do projeto, no modelo escolhido na Proposta Rápida:

- projeto **sem briefing**: o briefing é criado com esses ambientes e áreas;
- projeto **com um briefing**: só os campos vazios são completados; nada é apagado nem trocado;
- projeto **com dois ou mais briefings**: nenhum é criado nem alterado.

Um ambiente seu (**Novo Ambiente**) entra no briefing como ambiente personalizado do setor. Sem rascunho salvo, nenhum briefing é criado. Veja [Fechar Contrato e ativar o projeto](/ajuda/propostas-fechar-contrato).

> [!QUEM-PODE]
> O Pré-dimensionamento é do plano Premium. Fora dele, o cartão mostra o cadeado **Pré-dimensionamento · Disponível no plano Premium**; a proposta e o orçamento continuam.

> [!DICA]
> Não precisa fechar a conta na primeira reunião: salve o rascunho com o que o cliente já sabe e volte depois. O rascunho fica na proposta até o contrato.

## Perguntas comuns

**A Área Bruta ficou maior do que eu esperava.** As duas taxas se somam em cascata. Ajuste **Circulação** e **Paredes** pelos botões − e + e veja a conta por extenso embaixo.

**Marquei um ambiente sem área.** Ele conta no número de ambientes e vai para o briefing, mas não soma na área.

**Fechei o contrato e o briefing não trouxe os ambientes.** Ou o rascunho não tinha sido salvo, ou o projeto já tinha um briefing com esses campos preenchidos (só o vazio é completado), ou tinha dois briefings.
