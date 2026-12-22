---
id: dia-horas-a-conferir
titulo: Horas a conferir
resumo: Os registros de horas que podem estar errados, os critérios, Corrigir, Avisar e Está certo; os seus no Meu Painel e os da equipe na gestão.
modulo: dia
ordem: 7
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [horas a conferir, registro de horas, cronômetro longo, lançamento errado, corrigir horas, está certo, avisar, whatsapp, atravessa a noite, sobreposição, avisos leves, fim de semana]
relacionados: [dia-cronometro-esquecido, dia-dashboard, comece-dia-a-dia, tarefas-lancar-horas]   # rodada 4/5: equipe-desempenho
arquivos: [src/components/hours/HoursReviewCard.tsx, src/components/hours/HoursReviewPanel.tsx, src/config/hoursReview.ts, src/utils/hoursReview.ts]
publico: sim
atualizado_em: 2026-10-28
conferir: [P09]   # P09: quem deixa de ver o registro marcado Está certo (docs/ajuda/PENDENCIAS.md)
aula:
---

**Horas a conferir** é a lista dos registros de horas que provavelmente estão errados: um cronômetro esquecido, um lançamento manual longo demais, dois cronômetros ao mesmo tempo. O Tramo não corrige nada sozinho; ele aponta, e você ou a gestão decidem.

## O que entra na lista

Um registro entra quando:

- é de cronômetro e passou de **10 horas**;
- é de cronômetro e **atravessou a noite** (começou num dia e terminou em outro);
- é um cronômetro **ainda ligado** há mais de 10 horas;
- aconteceu **ao mesmo tempo** que outro cronômetro da mesma pessoa;
- é um lançamento manual com mais de **8 horas**.

Dois casos são só **avisos leves**, que não entram na contagem e ficam escondidos até você marcar **Avisos leves**: registro no sábado ou domingo, e registro fora dos dias de trabalho da pessoa (os dias ficam na capacidade, na Equipe).

A lista olha os **últimos 30 dias**, pela data de início do registro (dá para ver 7 ou 90). Um cronômetro ainda ligado entra sempre, de qualquer data. O motivo aparece escrito em cada registro, por exemplo "Cronômetro de 12h 30min (mais de 10 h)".

## Onde aparece

![O cartão Suas horas a conferir no alto do Dashboard, com o botão Conferir em destaque](print:dia-horas-a-conferir/01-cartao-no-meu-painel)
*Com algum registro a conferir, o cartão âmbar fica logo abaixo das abas do Dashboard.*

- **Dashboard › Meu Painel**: **Suas horas a conferir (N)**, só com os seus registros. Todos os papéis.
- **Dashboard › Visão da Equipe**: **Horas a conferir (N)**, com os de toda a equipe, "N registros de P pessoas", agrupados por pessoa. Só a gestão.
- **Equipe › Ver Desempenho e Horas** e **Meu Perfil › Meu Desempenho**: o atalho **Horas a conferir (N)** no cabeçalho do desempenho abre a lista só daquela pessoa.

Sem nada a conferir, o cartão vira uma linha discreta ("nada nos últimos 30 dias"), que ainda abre a lista; o atalho do desempenho some. Se a leitura falhar, aparece "Não foi possível conferir as horas" com **Tentar de novo**, nunca "nada".

## A lista e as ações

![A lista Horas a conferir com os motivos e os botões de cada registro](print:dia-horas-a-conferir/02-lista)
*Cada registro traz o dia, o horário, a tarefa, o tempo e o motivo. **Como é decidido** explica os critérios na própria lista.*

- **Corrigir**: abre a janela da tarefa na aba **Tempo**, já com a edição daquele registro aberta (data, horas e minutos, descrição). Ao salvar, o fim do registro passa a ser o início mais a duração. Aparece nos registros parados que você pode editar: os seus, ou qualquer um para a gestão.
- **Abrir a tarefa**: só num cronômetro seu ainda ligado. Abre a tarefa na aba Tempo, de onde você para o cronômetro.
- **Avisar …**: só para a gestão, num registro de outra pessoa. Abre o WhatsApp com uma mensagem pronta, usando o telefone cadastrado na Equipe. Sem telefone, a mensagem é copiada para você colar numa conversa. Nada é enviado pelo sino.
- **Está certo**: tira o registro da lista. A caixa **Marcados como certos (k)** mostra de novo os marcados, com **Voltar a conferir**. Se o registro for alterado depois, ele volta à lista.

![A janela da tarefa aberta pelo Corrigir, na aba Tempo, com a edição do registro](print:dia-horas-a-conferir/03-corrigir)
*O **Corrigir** leva direto ao registro, dentro da tarefa.*

> [!QUEM-PODE]
> Coordenador e Colaborador veem só os próprios registros. A gestão vê os de toda a equipe, e é a única que tem o **Avisar**.

> [!CELULAR]
> No celular, a lista abre em tela cheia e o **Avisar** abre o WhatsApp do aparelho.

## Perguntas comuns

**Lancei 9 horas à mão num dia de verdade longo. Está errado?** Não necessariamente: o Tramo só pede uma conferida. Se está certo, marque **Está certo** e ele sai da sua lista.

**Meu registro de sábado apareceu.** Trabalho no fim de semana é só um aviso leve: não conta no cartão e aparece só com **Avisos leves** marcado.

**Isso depende do plano?** Não. Horas a conferir está em todos os planos.
