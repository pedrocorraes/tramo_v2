---
id: dia-aniversarios
titulo: Aniversários e "Equipe agora" no Dashboard
resumo: Quem aparece no cartão de aniversários (a equipe para todos; clientes e integrantes para a gestão) e o que o cartão Equipe agora mostra.
modulo: dia
ordem: 8
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [aniversário, aniversários, data de nascimento, equipe agora, quem está trabalhando, presença, dia em andamento, cronômetro de cada um]
relacionados: [dia-dashboard, perfil-meu-perfil, dia-iniciar-encerrar]   # rodada 4: equipe-contato
arquivos: [src/components/dashboard/BirthdaysCard.tsx, src/utils/birthdays.ts, src/services/birthdayService.ts, src/components/dashboard/TeamPresenceCard.tsx, src/services/teamPresenceService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Dois cartões do Dashboard falam de pessoas, não de tarefas: **Aniversários**, para todos, e **Equipe agora**, na Visão da Equipe.

## Aniversários

![O cartão Aniversários, com os de hoje e dos próximos dias](print:dia-aniversarios/01-aniversarios)
*Cada linha diz quando é ("Hoje", "Amanhã" ou o dia da semana e a data) e de quem é.*

O cartão mostra os aniversários de **hoje e dos próximos 7 dias**:

- **Equipe**: as pessoas do escritório, pelo nome e o dia, sem a idade. Todos veem.
- **Clientes** e **integrantes dos projetos** (por exemplo, "Integrante · Residência Albuquerque · esposa"): só a gestão vê, com a idade quando o ano foi cadastrado.

De onde vêm as datas:

- a sua, de **Meu Perfil** (data de nascimento); a de cada pessoa da equipe, do perfil dela ou de **Equipe › Contato**;
- a do cliente, do cadastro do cliente;
- a dos integrantes, da aba **Documentos** do projeto.

Para a gestão, cada linha é um atalho: o cliente abre o cadastro dele, a pessoa da equipe abre a Equipe e o integrante abre o projeto. O Tramo não manda mensagem nem aviso no sino: é só o lembrete.

> [!DICA]
> Quem faz aniversário em 29 de fevereiro aparece em 28 de fevereiro nos anos em que o dia não existe.

## Equipe agora

![O cartão Equipe agora, com o estado do dia e o cronômetro de cada pessoa](print:dia-aniversarios/02-equipe-agora)
*No alto, quantas pessoas estão com o dia em andamento, em pausa e sem dia iniciado.*

Na **Visão da Equipe**, o cartão **Equipe agora** mostra, para cada pessoa:

- **Dia**: **Dia em andamento** (desde que horas), **Dia em pausa**, **Dia encerrado** (a que horas) ou **Sem dia iniciado**. Um dia aberto desde uma data anterior aparece como "desde 27/10 08:12 (sem encerrar)": a pessoa esqueceu de encerrar, e o Tramo vai perguntar a ela na próxima abertura.
- **Tarefa no cronômetro**: a tarefa com o cronômetro ligado, com o tempo correndo.
- **Em andamento (responsável)**: as tarefas **Em Andamento** de que a pessoa é responsável, até três, e "+N em andamento" quando há mais.

Só entram as pessoas ativas: um convite que ainda não foi aceito não aparece na lista.

O cartão atualiza sozinho a cada 90 segundos e sempre que você volta para a aba. O botão **atualizado HH:MM** força a leitura na hora.

> [!QUEM-PODE]
> **Equipe agora** é só da gestão: Sócio Titular, Administrador e Gerente. Cada pessoa vê o próprio dia no botão do cabeçalho.

> [!CELULAR]
> No celular, **Equipe agora** vira um cartão por pessoa, com as mesmas informações.

## Perguntas comuns

**Meu aniversário não aparece.** Cadastre a data de nascimento em **Meu Perfil**. Sem ela, o cartão não tem como saber.

**O cartão mostra a minha idade para todo mundo?** Não. Para a equipe aparece só o nome e o dia. A idade aparece só para a gestão, e só nos clientes e integrantes com o ano cadastrado.

**Uma pessoa aparece "Sem dia iniciado", mas ela está trabalhando.** Ela ainda não iniciou o dia nem deu play numa tarefa (o play inicia o dia junto). O tempo trabalhado sem registro entra lançando as horas à mão na tarefa e com a correção do ponto por quem está acima dela.
