---
id: equipe-valor-hora-historico
titulo: O valor da hora ao longo do tempo
resumo: O valor/hora com data: o primeiro valor, Mudar o valor a partir de uma data, corrigir e apagar um período; o custo usa o valor de cada dia.
modulo: equipe
ordem: 10
papeis: [owner, admin, manager]
plano: time_cost_analysis
rotas: []
palavras_chave: [valor/hora, valor da hora, valor por hora, mudar o valor, a partir de quando, histórico do valor/hora, período, reajuste, custo das horas, valor de cada dia, valor/hora não configurado]
relacionados: [equipe-capacidade, equipe-desempenho, projetos-horas, equipe-chave-do-titular, conceito-dia-e-cronometro]
arquivos: [src/pages/TeamManagement.tsx, src/services/hourlyRateService.ts, src/utils/valorHoraPeriodo.ts, src/components/projects/modals/MemberPerformanceView.tsx, src/components/team/TeamHoursByType.tsx, src/components/projects/ProjectTimeDashboard.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O valor da hora de uma pessoa muda com o tempo: um reajuste, uma promoção. O Tramo guarda cada valor com a data a partir da qual ele vale, e o custo de cada registro de horas usa o valor que valia **no dia do registro**. Assim, mudar o valor hoje não muda o custo do que já foi feito.

## O quadro na engrenagem

Em **Equipe**, na engrenagem do cartão da pessoa (**Configurar Capacidade de Trabalho**), o valor da hora é um quadro, não mais um campo:

- em cima, a referência **Na equipe desde dd/mm/aaaa · primeiro registro de horas em dd/mm/aaaa**;
- a linha **Valor/hora: R$ X desde dd/mm/aaaa** (o valor de hoje e desde quando vale), ou **Valor/hora: R$ X (sem período cadastrado)** para quem ainda tem só o valor antigo, ou **Valor/hora não configurado**;
- o botão **Mudar o valor**;
- o histórico, um período por linha (**dd/mm/aaaa · R$ X**, com **hoje** no que vale agora), com o lápis e a lixeira.

![A engrenagem de uma pessoa, com o quadro do valor/hora e o histórico de períodos](print:equipe-valor-hora-historico/02-historico)
*O valor de hoje em cima; embaixo, cada período com a data em que começou a valer.*

## O primeiro valor

Para quem ainda não tem período, **Mudar o valor** pede só o valor: **Este valor vale para todas as horas desta pessoa, inclusive as já lançadas.** O período nasce na data do primeiro registro de horas dela (ou hoje, se ela nunca lançou), e o aviso **Valor/hora não configurado** some do cartão.

## Mudar o valor a partir de uma data

1. Clique em **Mudar o valor** e digite o valor novo em **Valor/hora (R$)**.
2. Em **A partir de quando?**, escolha **Hoje**, **Início deste mês** ou **Outra data** (nunca depois de hoje).
3. Leia a consequência, que o Tramo escreve embaixo: **As horas antes de dd/mm/aaaa continuam com R$ X; a partir dessa data, R$ Y.** Se a data escolhida for anterior a um período que já existe, ele avisa quais ficam no meio.
4. Clique em **Gravar**.

![O formulário Mudar o valor, com a escolha A partir de quando?](print:equipe-valor-hora-historico/01-mudar-o-valor)
*Hoje, Início deste mês ou Outra data; a frase embaixo diz o que muda e o que fica.*

- Escolher a mesma data de um período que já existe pergunta **Trocar?** e troca o valor daquele período.
- O **Salvar** da janela continua gravando a capacidade e os dias; ele não cria período.

## Corrigir e apagar

- O lápis (**Corrigir o valor ou a data**) abre o período para mudar o valor ou a data **A partir de**. Uma data que já tem outro período é recusada: **Já existe um valor para esta data.**
- A lixeira pergunta **Apagar este período?**. Apagando o último, a pessoa fica sem valor/hora: o cartão volta a mostrar **Valor/hora não configurado**, e o custo das horas dela sai "sem valor/hora".

## Como o custo usa o histórico

- **Desempenho** (**Custo do período**), **Equipe › Horas por tipo** e a aba **Horas** do projeto calculam cada registro de horas pelo valor que valia no dia dele. No desempenho, a linha **Valor/hora hoje: R$ X · o custo do mês usa o valor de cada dia** lembra disso.
- Antes do primeiro período vale o primeiro: cadastrar o primeiro valor com uma data recente não zera o custo das horas antigas.
- O **Custo Estimado** da aba Horas usa o valor de hoje.
- Quem está com o valor em 0 ou em branco aparece como **Valor/hora não configurado** (não mais R$ 0,00) em todas as telas, e os registros sem valor na data ficam fora do custo, com o aviso (**N registros sem valor/hora na data**; por tipo, **sem valor/hora**).

> [!QUEM-PODE]
> Quem configura a ficha da pessoa: o Sócio Titular (inclusive a própria); os Sócios, a própria e a de todos menos o Titular; o Administrador, do Gerente para baixo; o Gerente, a de Coordenador e Colaborador. O valor da hora é do plano Pro em diante.

> [!ATENCAO]
> Mudar o valor **a partir de hoje** é o jeito de reajustar sem mexer no passado. Corrigir a data de um período antigo muda o custo de todos os registros daquele período, nos relatórios e nos projetos.

## Perguntas comuns

**Reajustei o valor e o custo do mês passado mudou.** A data escolhida ficou antes do início do mês passado. Abra o lápis do período e corrija a data **A partir de**.

**O quadro diz "sem período cadastrado".** A pessoa tem o valor antigo, gravado antes do histórico existir. Clique em **Mudar o valor** e grave o primeiro valor: ele passa a valer para todas as horas dela.

**A pessoa vê o próprio valor?** Em **Meu Perfil › Meu Desempenho**, no Custo do período. Os colegas, não.
