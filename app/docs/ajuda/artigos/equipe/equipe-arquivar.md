---
id: equipe-arquivar
titulo: Arquivar, reativar e excluir um convite
resumo: Arquivar (a pessoa sai do sistema; as tarefas vão para o Backlog e as horas ficam), Reativar pela hierarquia e excluir um convite.
modulo: equipe
ordem: 7
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [sócio arquivado, reativar sócio, excluir convite, passar tudo para, copiar lista, deixar sem responsável, convite com tarefas, arquivar colaborador, arquivar pessoa, desligar, reativar, arquivados, excluir convite, convite pendente, acesso suspenso, responsável arquivado]
relacionados: [equipe-adicionar, conceito-papeis, central-distribuir, equipe-capacidade]   # rodada 5: planos-limites
arquivos: [src/pages/TeamManagement.tsx, src/services/teamService.ts, src/contexts/AuthContext.tsx, src/pages/TaskCenter.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Quando alguém sai do escritório, a pessoa é **arquivada**, não apagada: o histórico de tarefas, horas e ponto fica, ela perde o acesso e sai das listas de responsáveis e das telas do dia a dia. Quem ainda não entrou (convite pendente) pode ter o convite excluído.

## Arquivar

1. Em **Equipe**, no cartão da pessoa, clique no ícone de arquivo (**Arquivar Colaborador**).
2. A janela **Arquivar Colaborador?** diz o que acontece com as tarefas abertas dela ("Fulano tem 3 tarefas abertas. Elas não mudam: aparecem no Backlog da Central de Tarefas com a etiqueta "responsável arquivado"…"). Confirme com **Arquivar**.

![A janela Arquivar Colaborador?, com o aviso do que acontece](print:equipe-arquivar/01-arquivar)
*O texto do botão é o mesmo para qualquer papel.*

O que acontece:

- A pessoa **sai do sistema**: na próxima vez que entrar, ou ao voltar para a aba já aberta, ela vê a tela de entrada com o aviso **Seu acesso a este escritório está suspenso. Fale com a gestão.**
- Ela some da aba **Ativos** e dos seletores de responsável, da Central de Tarefas, do Calendário, da Equipe do Projeto, de Aniversários e de Equipe agora.
- As tarefas em que ela é responsável **não mudam**: as abertas aparecem no **Backlog** da Central de Tarefas com a etiqueta **responsável arquivado: Nome**, para a gestão arrastar para quem vai assumir. Nos projetos e em Horas a conferir, a pessoa aparece com a marca **arquivada**.
- As horas e o ponto ficam guardados, e continuam nos relatórios e em **Horas por tipo**.
- Ela deixa de contar no limite de usuários do plano.

Se a gravação não for aceita (por exemplo, por falta de permissão), nada muda e o Tramo avisa: **Nada foi alterado…**

## Reativar

1. Em **Equipe**, abra a aba **Arquivados**. O cartão mostra **Arquivado em: dd/mm/aaaa**.
2. Clique em **Reativar**. A pessoa volta ao grupo do papel que tinha, com a jornada e o valor da hora de antes, e volta a entrar no sistema.

O botão **Reativar** só aparece para quem pode arquivar aquela pessoa (a hierarquia abaixo). Se o escritório está no limite de usuários do plano, o Tramo avisa: **Limite de usuários do plano atingido (N de M). Para reativar esta pessoa, arquive alguém da equipe ou mude de plano.**

## Excluir um convite pendente

Quem ainda não aceitou o convite tem a lixeira (**Excluir Convite Pendente**) no cartão. É o único caso em que alguém é apagado da Equipe.

1. Clique na lixeira. A janela **Excluir convite** pergunta **Excluir o convite de Nome (e-mail)? O link do convite deixa de valer. Dá para convidar de novo depois.** e confere o que está com o convite.
2. **Sem tarefas nem itens:** clique em **Excluir convite**.
3. **Com tarefas ou itens de checklist:** a janela lista cada um, em **Tarefas (n)** e **Itens de checklist (n)**: a tarefa com o projeto e a agenda (**agendada para dd/mm/aaaa**, **agendada (sem data)** quando só tem horário marcado, ou **sem data**); o item, entre aspas, com a tarefa em que está e o projeto.
   - **Copiar lista** copia tudo, para guardar ou mandar a alguém.
   - Em **Passar tudo para:**, escolha quem recebe as tarefas e os itens: uma pessoa ativa da equipe ou outro convite pendente (**· convite pendente**).
   - **Deixar sem responsável** só fica disponível quando nenhuma tarefa está agendada: tarefa agendada precisa de responsável.
   - Clique em **Excluir convite**. O Tramo passa tudo e exclui o convite de uma vez só; se algo impedir, nada muda e a janela diz por quê.
4. O aviso confirma: **Convite excluído. As tarefas e os itens passaram para Nome.** (ou **…ficaram sem responsável.**).

![A janela Excluir convite com uma tarefa agendada e um item, e a escolha Passar tudo para](print:equipe-arquivar/02-excluir-convite)
*Com uma tarefa agendada, "Deixar sem responsável" fica desligado.*

**Quando não dá para excluir:**

- **Há horas em nome do convite** (de antes de o Tramo travar as horas de quem não aceitou): a janela avisa **O convite de Nome não pode ser excluído: há N registros de horas em nome desta pessoa. Apague esses registros na tarefa e exclua de novo.** Apague os registros na aba **Horas** da tarefa e volte.
- **Outra ligação no sistema:** **Não foi possível excluir o convite: ainda há dados do sistema ligados a esta pessoa.** Fale com o suporte.
- **Quem já entrou ou foi arquivado** não tem lixeira: arquive ou reative.

**A categoria da pessoa no Financeiro:** se nada a usa, ela sai junto com o convite. Se já tem lançamento, fica em **Categorias**, solta da pessoa, na linha da Equipe.

## Quem arquiva quem

| Quem está logado | Arquiva e reativa |
|---|---|
| Sócio Titular | todo mundo, menos a si mesmo |
| Sócio | também os Administradores e os outros Sócios (não a si mesmo) |
| Administrador | Gerente, Coordenador e Colaborador |
| Gerente | Coordenador e Colaborador |

Ninguém arquiva a si mesmo, e o Sócio Titular nunca é arquivado: para ele sair, antes transfere a titularidade. Veja [Transferir a titularidade do escritório](/ajuda/equipe-transferir-titularidade) e [Os Sócios](/ajuda/equipe-chave-do-titular). Um Sócio arquivado deixa de ser Sócio; ao ser reativado, volta como **Administrador**, porque só o Sócio Titular faz sócios. Para ele voltar como Sócio, o Titular o promove pela engrenagem (**Papel** › **Sócio**).

**O Sócio arquivado e a DRE.** Arquivar não mexe na linha da DRE da pessoa: o que ela recebe enquanto está arquivada (um acerto final, por exemplo) continua em **Remuneração dos sócios**. Ao ser **reativada**, como volta como Administrador, a linha dela passa para a da Equipe **a partir do dia da reativação**; os pagamentos de antes continuam em sócios. Em **Financeiro › Categorias**, a pessoa mostra **(desde dd/mm/aaaa)** e o **Histórico** no lápis. Se o Titular a tornar Sócio de novo, a linha volta para sócios a partir desse dia. Veja [Categorias financeiras](/ajuda/financeiro-categorias#a-linha-da-dre-de-cada-pessoa).

> [!ATENCAO]
> Arquivar corta o acesso na hora, inclusive de quem está com o Tramo aberto. As tarefas abertas da pessoa ficam esperando no Backlog com a etiqueta: redistribua-as na Central de Tarefas.

> [!DICA]
> Arquive em vez de excluir. Com o histórico guardado, a aba Horas dos projetos e os relatórios continuam certos, e a pessoa pode voltar com um clique.

## Perguntas comuns

**Convidei com o e-mail errado e o convite já tem tarefas.** Convide de novo com o e-mail certo e, ao excluir o convite errado, escolha o convite novo em **Passar tudo para:**.

**Reativei um sócio e o pró-labore dele foi para a linha da Equipe.** É o esperado: reativado, ele volta como Administrador. Para ele voltar a ser Sócio (e a linha voltar para Remuneração dos sócios a partir desse dia), o Titular abre a engrenagem dele › **Papel** › **Sócio**.

**Arquivei e a pessoa ainda consegue entrar?** Não. Ela é levada para a tela de entrada com o aviso de acesso suspenso, neste aparelho e em qualquer outro em que entre.

**Preciso passar as tarefas dela para outra pessoa depois de arquivar.** Na **Central de Tarefas**, as tarefas abertas dela estão no Backlog, com a etiqueta **responsável arquivado**: arraste cada uma para quem vai assumir.

**O botão Reativar não aparece.** Você não arquiva esse papel (o Gerente só reativa Coordenador e Colaborador; um Administrador só é reativado pelo Titular ou por um Sócio). E, no limite do plano, ninguém volta sem arquivar outra pessoa.
