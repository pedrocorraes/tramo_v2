---
id: equipe-desempenho
titulo: Desempenho e horas de uma pessoa
resumo: A gaveta Ver Desempenho e Horas: os indicadores do mês (Aproveitamento, Capacidade utilizada, Saldo), Onde foi o tempo e as abas.
modulo: equipe
ordem: 5
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [corrigir o próprio ponto, desempenho, ver desempenho e horas, horas de ponto, horas em tarefas, aproveitamento, capacidade utilizada, saldo da jornada, custo do período, histórico de ponto, adicionar ponto, horas por tipo, onde foi o tempo]
relacionados: [conceito-dia-e-cronometro, dia-horas-a-conferir, comece-dia-a-dia, equipe-valor-hora-historico, equipe-chave-do-titular]
arquivos: [src/components/projects/modals/MemberPerformanceView.tsx, src/components/projects/modals/WorkShiftHistory.tsx, src/components/team/TeamHoursByType.tsx, src/components/hours/HoursByTypeSection.tsx, src/utils/workShifts.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Quanto cada pessoa trabalhou no mês, em que gastou o tempo e como o ponto dela está: tudo isso fica numa gaveta que abre por cima da tela. A gestão abre a de qualquer pessoa, pela Equipe; cada um abre a própria, em Meu Perfil.

## Abrir

- **Equipe**: no cartão da pessoa, clique no ícone de gráfico (**Ver Desempenho e Horas**). O cartão de um convite pendente não tem o botão. A gaveta abre sempre no mês atual e na primeira aba.
- **Meu Perfil › Meu Desempenho**: o seu, para qualquer papel.
- **Equipe › Horas por tipo › Desempenho do mês**: abre já no mês escolhido ali.

![A gaveta de desempenho de uma pessoa, com os indicadores do mês e as abas](print:equipe-desempenho/01-desempenho)
*No alto, o mês; depois os seis indicadores, o cartão Onde foi o tempo e as abas.*

## Os indicadores do mês

- **Horas de ponto**: a soma dos períodos do dia (o ponto) no mês.
- **Horas em tarefas**: o cronômetro mais os lançamentos manuais.
- **Aproveitamento**: horas em tarefas ÷ horas de ponto, nos dias completos (o subtexto diz **tarefas ÷ ponto até ontem**; num mês passado, **no mês**). Acima de 100%, o Tramo avisa que há mais horas em tarefas do que no ponto. Veja [Dia de trabalho, cronômetro e Aproveitamento](/ajuda/conceito-dia-e-cronometro).
- **Capacidade utilizada**: as horas em tarefas dos dias completos contra a capacidade da jornada nesses dias (**12h30 de 160h até ontem**).
- **Saldo da jornada**: ponto menos o esperado nos mesmos dias (**+3h20** ou **−6h**, com **ponto − esperado até ontem**); verde quando positivo, âmbar quando negativo, vermelho quando faltam mais de 10% das horas e mais de 2 h. **Jornada não configurada** quando a capacidade da pessoa é 0 ou ela não tem dias de trabalho.
- **Custo do período**: cada registro de horas × o valor da hora que valia **no dia do registro** (o valor tem histórico: veja [O valor da hora ao longo do tempo](/ajuda/equipe-valor-hora-historico)). Com histórico cadastrado, a linha **Valor/hora hoje: R$ X · o custo do mês usa o valor de cada dia** aparece embaixo. Com o valor em 0 ou em branco, o quadro diz **Valor/hora não configurado**; os registros sem valor na data ficam fora da conta, com o aviso.

Aproveitamento, Capacidade utilizada e Custo são do plano Pro em diante; os outros, de todos os planos.

## Onde foi o tempo e as abas

- **Onde foi o tempo** separa as horas em **Projetos**, **Escritório** e **Avulsas**, com **Ver detalhe** por projeto, por setor e tarefa a tarefa. Tocar numa tarefa abre a janela dela na aba Tempo.
- **Atividades**: cada registro de horas do mês, agrupado por projeto, setor ou avulsa, com o dia, a duração e o horário; os lançamentos à mão mostram só o dia, a duração e a marca **Manual**. Uma tarefa de setor que foi excluída aparece com o nome e **(excluída)**, no setor dela.
- **Resumo** (Pro): horas de ponto e em tarefas, semana a semana.
- **Histórico de Ponto**: cada dia com os períodos, as pausas e o total, e os botões para corrigir. O passo a passo e quem corrige o ponto de quem estão em [Corrigir o ponto](/ajuda/comece-dia-a-dia#corrigir-o-ponto).
- O chip âmbar **Horas a conferir (N)**, no alto, abre os registros suspeitos dos últimos 30 dias. Veja [Horas a conferir](/ajuda/dia-horas-a-conferir).

## Horas por tipo de toda a equipe

Na página **Equipe**, a aba **Horas por tipo** mostra, mês a mês, o escritório inteiro e uma linha por pessoa: horas em Projetos, Escritório e Avulsas, o custo (Pro, pelo valor da hora de cada dia; **sem valor/hora** para quem não tem) e os botões **Ver detalhe** e **Desempenho do mês**.

> [!QUEM-PODE]
> A gestão abre o desempenho de qualquer pessoa. O Coordenador e o Colaborador veem só o próprio, em Meu Perfil. Corrigir o ponto é de quem está acima. Corrigem o próprio ponto o Sócio Titular, os Sócios e quem tem **Pode corrigir o próprio ponto** ligado: para eles, o Histórico de Ponto de **Meu Perfil › Meu Desempenho** mostra **Você pode corrigir o seu ponto em qualquer dia, inclusive hoje. As correções ficam registradas.** e os botões. Veja [Pode corrigir o próprio ponto](/ajuda/equipe-corrigir-proprio-ponto).

![A gaveta de desempenho no celular](print:equipe-desempenho/02-celular)
*No celular, a gaveta ocupa a tela toda.*

## Perguntas comuns

**O Aproveitamento mostra "—".** Não há horas de ponto no mês: a pessoa não iniciou o dia. Sem ponto, não há com o que dividir.

**O Custo do período diz "Valor/hora não configurado".** A pessoa está com o valor da hora em 0 ou em branco; o cartão dela na Equipe mostra o mesmo aviso. Grave o primeiro valor na engrenagem do cartão dela: ele vale para todas as horas, inclusive as já lançadas. Veja [O valor da hora ao longo do tempo](/ajuda/equipe-valor-hora-historico).
