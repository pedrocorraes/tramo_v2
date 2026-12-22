---
id: conceito-equipe-do-projeto
titulo: "Equipe do projeto: quem trabalha em cada projeto"
resumo: Estar no escritório não é estar no projeto. O que o Coordenador e o Colaborador fazem dentro e fora da equipe de um projeto.
modulo: conceitos
ordem: 2
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [equipe do projeto, equipe, add equipe, coordenador, colaborador, quem edita, permissão, meus projetos, fora da equipe, só leitura, botão projeto]
relacionados: [projetos-equipe, conceito-papeis, equipe-adicionar, central-distribuir]
arquivos: [src/hooks/useProjectAccess.ts, src/utils/projectAccess.ts, src/components/projects/ProjectTeamModal.tsx, src/components/projects/modals/TaskDetailsModal.tsx, src/components/projects/ProjectDetailsView.tsx, src/pages/BriefingView.tsx, src/components/auth/BriefingEditRoute.tsx, src/components/projects/files/ProjectFilesTab.tsx, src/components/projects/references/ProjectReferencesCard.tsx, src/components/projects/items/ProjectItemsCard.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Estar no escritório não é estar no projeto. **A gestão** (Sócio Titular, Administrador e Gerente) trabalha em todos os projetos. **Coordenador e Colaborador** trabalham só nos projetos em que estão na **equipe do projeto**: a lista que a gestão monta pelo botão **+ Equipe**, na página de cada projeto. Nos outros projetos, eles **veem** as fases e as tarefas e mexem só nas próprias tarefas; arquivos, referências e eletros eles continuam acrescentando (sem apagar). O Coordenador, em qualquer projeto, também edita as informações, o briefing e escreve atas.

## Como a pessoa chega ao projeto

- **Na equipe:** o projeto aparece em **Meus Projetos**, no menu. O item só aparece para quem está na equipe de pelo menos um projeto.
- **Fora da equipe:** o projeto não aparece na lista. A pessoa só chega a ele pelo botão **Projeto**, na janela de uma tarefa dela. A página abre sem **+ Convidado**, **+ Equipe**, Recolher e Financeiro, e sem as abas **Histórico** e **Horas**. Nas fases e tarefas a pessoa só **vê** e mexe só na própria tarefa (como responsável ou colaboradora). Arquivos, pastas, referências e eletros ela **acrescenta** e muda só o que ela mesma pôs; não apaga. O Colaborador só lê os projetos das tarefas dele; um projeto que a pessoa não pode ler volta ao Dashboard.

## Na equipe × fora da equipe

| O quê | Coordenador na equipe | Colaborador na equipe | Coordenador ou Colaborador fora da equipe |
|---|---|---|---|
| Criar fases; apagar a fase vazia que criou | sim | sim | não |
| Criar tarefas no projeto | sim | sim | não |
| Editar **qualquer** tarefa do projeto: título, descrição, status, prioridade, checklist, colaboradores, datas, agendamentos e Prazo final | sim | sim | só a **própria** tarefa (abaixo) |
| Trocar o responsável e a Meta / Estimativa das tarefas | sim | não | não |
| Mover tarefas entre as fases, no Quadro | sim | sim | não |
| Apagar a tarefa que criou (nenhuma tarefa com horas lançadas se exclui) | sim | sim | não |
| Cronograma do projeto | edita | edita | só vê |
| Atas | cria; muda as que criou | cria; muda as que criou | o Coordenador cria e muda as que criou; o Colaborador só lê |
| Apagar atas, arquivos, referências e eletros | não (só a gestão) | não | não |
| Obra (etapas e diário) | edita | edita | só lê |
| Briefing | **Criar briefing** e editar | só lê | o Coordenador cria e edita; o Colaborador só lê |
| Arquivos, pastas, referências e eletros | acrescenta; muda o que acrescentou (a pasta: apaga só a que criou, vazia) | acrescenta; muda o que acrescentou (a pasta: idem) | acrescenta; muda o que acrescentou (os dois) |
| **Editar**, no cabeçalho do projeto (nome, início, integrantes, pets, local da obra; os dados do cliente só para leitura) | sim | não | o Coordenador sim; o Colaborador não |
| + Convidado, + Equipe, Recolher, Financeiro, Horas e Histórico | não | não | não |

**Na própria tarefa, fora da equipe:** os dois mudam o título, a descrição, o status, a prioridade, o checklist e os colaboradores. O Coordenador também muda as datas, o Prazo final e os agendamentos; o Colaborador, não.

> [!QUEM-PODE]
> Só a gestão inclui e tira pessoas da equipe do projeto. A gestão não entra na lista porque já trabalha em todos os projetos.

## O que o Coordenador faz a mais que o Colaborador

1. **Briefing, informações do projeto e atas:** em qualquer projeto a que chega, edita o briefing (e tem **Criar briefing**), edita as informações do projeto (**Editar** (no cabeçalho do projeto)) e escreve atas. O Colaborador só lê o briefing, não edita o projeto e cria atas só na equipe.
6. **Responsável e estimativa:** nos projetos em que está na equipe, troca o **Responsável Principal** e a **Meta / Estimativa** das tarefas. O Colaborador, nunca.
2. **Datas das próprias tarefas:** nas tarefas em que é o responsável, mesmo fora da equipe, muda as datas, o Prazo final e os agendamentos. O Colaborador só faz isso nas tarefas avulsas que ele mesmo criou.
3. **Calendário:** arrasta e estica qualquer tarefa em que é o responsável. O Colaborador só arrasta as avulsas que criou.
4. **Repetir:** só o Coordenador repete as próprias tarefas sem projeto.
5. **Tarefas de projeto fora da página do projeto:** cria tarefas dos projetos da equipe dele pelo Calendário e por **Minhas Tarefas**, e usa **Vincular tarefa existente**. Fora da página do projeto, o Colaborador só cria tarefas avulsas para si.

Fora isso, **dentro da equipe** os dois fazem o mesmo.

## Perguntas comuns

**Preciso pôr a pessoa na equipe para ela fazer uma tarefa?** Não. Para uma tarefa só, ponha-a como **responsável** ou **colaboradora** da tarefa. A equipe do projeto é para quem trabalha no projeto inteiro.

**Tirei a pessoa da equipe. O que acontece?** As tarefas continuam com ela. O projeto sai de **Meus Projetos** e ela volta a só ver as fases e as tarefas dos outros (o Coordenador continua editando o briefing e as informações). Arquivos, referências e eletros ela continua acrescentando, e o que ela pôs continua sendo dela para mudar; apagar é da gestão.

**A pessoa fora da equipe precisa mandar um arquivo para o projeto.** Ela mesma manda: abre o projeto pelo botão **Projeto** de uma tarefa dela, vai em **Arquivos** e anexa. Apagar, só a gestão.
