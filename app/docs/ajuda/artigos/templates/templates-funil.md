---
id: templates-funil
titulo: Funil de vendas
resumo: As etapas da negociação das propostas, como mudar a lista (renomear leva as propostas; excluir pergunta o destino) e onde ela aparece.
modulo: templates
ordem: 5
papeis: [owner, admin, manager]
plano: crm_funnel
rotas: [/projects/templates?tab=funil]
palavras_chave: [funil de vendas, funil, crm, etapas da negociação, etapa da proposta, contato inicial, reunião, elaboração, apresentação, negociação, aguardando aprovação, salvar funil, renomear etapa, excluir etapa]
relacionados: [templates-processo, conceito-ciclo-do-projeto, conceito-template]   # rodada 5: pipeline-visao, propostas-pagina
arquivos: [src/pages/ProjectTemplates.tsx, src/services/crmFunnelService.ts, src/contexts/CrmFunnelContext.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O **funil de vendas** é a lista das etapas por que uma proposta passa até virar contrato. Ele é um só para o escritório e fica em **Processos e Templates › Funil de Vendas (CRM)**. As etapas aparecem no Pipeline e na página de cada proposta.

## As etapas padrão

Todo escritório começa com seis etapas: **Contato Inicial**, **Reunião**, **Elaboração**, **Apresentação**, **Negociação** e **Aguardando Aprovação**. Mude, acrescente ou tire o que não fizer sentido para o seu jeito de vender.

## Mudar o funil

![A aba Funil de Vendas, com as etapas numeradas e o botão Salvar Funil](print:templates-funil/01-funil)
*As etapas numeradas na ordem da negociação; cada uma tem as setas, o lápis e a lixeira.*

1. Em **Processos e Templates**, abra a aba **Funil de Vendas (CRM)**.
2. Para acrescentar, clique em **Adicionar etapa**, digite o nome em **Nome da nova etapa...** e clique em **Adicionar**.
3. Para renomear, use o lápis; para tirar, a lixeira (a última etapa não se tira: o funil precisa de pelo menos uma).
4. Para mudar a ordem, use as setas **↑** e **↓** de cada etapa (também no celular) ou arraste.
5. Clique em **Salvar Funil**. O botão confirma com **✓ Salvo às HH:MM**.

Dois nomes iguais não são aceitos: **Já existe a etapa "…". Cada etapa precisa de um nome diferente.** Enquanto houver mudança sem salvar, a aba mostra **Alterações não salvas**; trocar de aba ou fechar a janela do navegador pergunta antes (**O funil tem alterações não salvas. Sair sem salvar?**).

## O que acontece com as propostas

A proposta guarda o nome da etapa em que está, e o Tramo cuida das mudanças:

- **Renomear** uma etapa leva as propostas dela junto para o nome novo.
- **Excluir** uma etapa que tem propostas em aberto pergunta, ao salvar, **A etapa "…" tem 3 propostas em aberto. Para qual etapa elas vão?**, com a lista das etapas que ficaram.
- **Trocar os nomes** de duas etapas entre si (A vira B e B vira A) é recusado no mesmo salvar: renomeie uma de cada vez e salve entre uma e outra, para as propostas não se misturarem.

Se alguma proposta não puder ser levada, o Tramo avisa quais; no Pipeline elas aparecem na primeira coluna até alguém mover.

## Onde as etapas aparecem

- No **Pipeline**, o grupo **Propostas** tem uma coluna por etapa (a explicação da aba diz: **Estas etapas são as colunas das propostas no Pipeline.**).
- Na página da proposta, em **Etapa da Negociação**, onde a gestão move a proposta de uma etapa para a outra.

> [!ATENCAO]
> Se as etapas do escritório não carregarem (sem conexão, por exemplo), a aba mostra **Não foi possível carregar as etapas do funil do escritório.** e esconde a lista e o Salvar: assim um funil vazio nunca é gravado por cima do seu. **Tentar de novo** recarrega.

> [!QUEM-PODE]
> O funil é da gestão: Sócio Titular, Administrador e Gerente. O funil, o Pipeline e as propostas são do plano Premium.

## Perguntas comuns

**Renomeei uma etapa. E as propostas que estavam nela?** Foram junto, no mesmo salvar. Abra o Pipeline para conferir.

**Posso ter dois funis?** Não: o funil é único para o escritório.

**Quem vê o funil?** Só a gestão, no Pipeline e nas propostas. O Coordenador e o Colaborador não veem propostas.
