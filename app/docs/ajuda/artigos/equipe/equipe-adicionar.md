---
id: equipe-adicionar
titulo: Trazer uma pessoa para a equipe
resumo: Convidar alguém para o escritório, escolher o papel e o que a pessoa faz para entrar, pelo e-mail do convite.
modulo: equipe
ordem: 1
papeis: [owner, admin, manager]
plano:
rotas: [/team]
palavras_chave: [adicionar sócio, convidando como, antes do aceite, horas do convite, convidar, convite, adicionar colaborador, nova pessoa, equipe, papel, cargo, sócio-administrador, gerente, coordenador, colaborador, estagiário, limite de usuários, e-mail do convite, administrador]
relacionados: [conceito-papeis, comece-primeiro-acesso, projetos-equipe, equipe-arquivar, equipe-capacidade]   # sem espaço (5): faq-criei-conta-sem-convite, equipe-nomes-dos-papeis; rodada 5: planos-limites
arquivos: [src/pages/TeamManagement.tsx, src/components/projects/modals/InviteMemberModal.tsx, src/services/teamService.ts]
publico: sim
atualizado_em: 2026-12-13
conferir: [P02]   # P02: e-mail do convite descrito como se chegasse (docs/ajuda/PENDENCIAS.md)
aula:
---

Cada pessoa do escritório entra no Tramo com um **papel**: Sócio Titular, Administrador, Gerente, Coordenador ou Colaborador. O papel define o que ela vê e o que pode mudar. Este artigo mostra como convidar alguém e o que acontece depois.

## Antes de começar

- **Decida o papel da pessoa.** Em resumo:
  - **Sócio** é dono do escritório junto com o Titular: configura toda a equipe e entra como sócio no Financeiro. Só o Sócio Titular convida um Sócio. Veja [Os Sócios](/ajuda/equipe-chave-do-titular).
  - **Administrador** cuida de tudo do escritório, inclusive Financeiro e Configurações, sem ser sócio (por exemplo, um gerente financeiro).
  - **Gerente** cuida da equipe, dos clientes, dos projetos e das tarefas.
  - **Coordenador** e **Colaborador** trabalham nos projetos em que a gestão os põe na **equipe do projeto**. O Coordenador, na equipe, também escolhe o responsável e a estimativa das tarefas; e edita as informações e o briefing de qualquer projeto e as datas das próprias tarefas. O Colaborador cuida das tarefas dele.

  A tabela completa está em [Papéis](/ajuda/conceito-papeis), e a diferença dentro dos projetos em [Equipe do projeto](/ajuda/conceito-equipe-do-projeto).
- **Quem convida só dá papéis abaixo do seu:**
  - o Sócio Titular convida Sócio, Administrador, Gerente, Coordenador e Colaborador;
  - o Sócio convida Administrador, Gerente, Coordenador e Colaborador;
  - o Administrador convida Gerente, Coordenador e Colaborador;
  - o Gerente convida Coordenador e Colaborador.
- **Só existe um Sócio Titular por escritório.** Para passar o papel a outra pessoa, o Sócio Titular usa **Transferir titularidade**, no cartão dele.

## Passo a passo

1. No menu, abra **Equipe**. No celular, toque em **Mais › Equipe**.
2. Encontre o cartão do papel que a pessoa vai ter e clique no **Adicionar** dele (por exemplo, **Adicionar Colaborador**; o botão usa o nome que o escritório deu ao papel). Para um Sócio, é o **Adicionar sócio** do cartão **Sócios**, que só o Sócio Titular vê. Cada um só vê o botão nos cartões abaixo do seu.

![A página Equipe com o botão Adicionar Colaborador em destaque](print:equipe-adicionar/01-adicionar)
*O papel do convite é o do cartão em que você clicou em **Adicionar**.*

3. A janela **Convidar Membro** mostra **Convidando como:** com o papel (por exemplo, **Colaborador**) e uma frase do que ele faz. O papel vem do cartão: para outro papel, feche e use o **Adicionar** do outro cartão. Preencha **Nome Completo** e **E-mail**.
4. Clique em **Enviar Convite**. No limite de usuários do plano, o Tramo avisa antes: **Limite de usuários do plano atingido (N de M). Para convidar mais pessoas, arquive alguém da equipe ou mude de plano.**

## O que acontece depois

1. A pessoa aparece no cartão com a marca **⏳ Convite pendente**.
2. Ela recebe um **e-mail do Tramo** com o convite do escritório.
3. Pelo link do e-mail, ela cria a senha e entra direto no escritório, com o papel escolhido. O passo a passo do lado dela está em [Primeiro acesso](/ajuda/comece-primeiro-acesso).
4. Enquanto a pessoa não entra, você pode excluir o convite pela lixeira (**Excluir Convite Pendente**) do cartão dela. Se o convite já tiver tarefas ou itens de checklist, a janela mostra a lista e pede para quem passam. O cartão pendente não tem a engrenagem, o selo de capacidade nem o botão de desempenho. Veja [Arquivar, reativar e excluir um convite](/ajuda/equipe-arquivar#excluir-um-convite-pendente).

## Antes do aceite

Enquanto a pessoa não aceita o convite:

- **dá para** pôr o convite como responsável de tarefas e de itens de checklist, para deixar o trabalho dela pronto;
- **não dá para** lançar horas em nome dela. O convite não aparece na lista de pessoas do **+ Lançar hora**, e o Tramo recusa por qualquer caminho: **Esta pessoa ainda não aceitou o convite; as horas só podem ser lançadas depois do aceite.**

Quando ela aceita, as tarefas e os itens continuam com ela, e as horas passam a valer normalmente.

![Uma pessoa no grupo com a marca Convite pendente](print:equipe-adicionar/02-convite-pendente)
*O convite pendente fica no cartão até a pessoa entrar.*

> [!ATENCAO]
> Confira o e-mail antes de enviar: o convite vale para **aquele** e-mail. Se a pessoa criar uma conta por conta própria, com outro e-mail, ela ganha um escritório vazio em vez de entrar no seu. Veja [Criei uma conta em vez de aceitar o convite](/ajuda/faq-criei-conta-sem-convite).

> [!DICA]
> O contador **Usuários: N de M**, no alto da página, soma as pessoas ativas e os convites pendentes (sem limite no plano, mostra **Usuários: N (sem limite)**). No limite do plano, o Tramo só bloqueia novos convites e a reativação de pessoas arquivadas; ninguém é desligado.

## Depois que a pessoa entrou

- **Para pôr a pessoa num projeto**, use **+ Equipe** na página do projeto. Isso vale para Coordenador e Colaborador; a gestão já trabalha em todos os projetos. Veja [Equipe do projeto](/ajuda/projetos-equipe).
- **Para definir a jornada e o valor da hora**, clique na engrenagem do cartão da pessoa (**Configurar Capacidade de Trabalho**): a janela **Definir Carga de Trabalho**. Veja [Capacidade, dias de trabalho e valor da hora](/ajuda/equipe-capacidade) e [O valor da hora ao longo do tempo](/ajuda/equipe-valor-hora-historico).
- **Para trocar o papel de alguém**, na mesma janela, seção **Papel**: escolha o papel novo e clique em **Alterar**. O Tramo mostra o que a pessoa passa a poder e deixa de poder e pede confirmação em **Mudar papel**. Só o Sócio Titular e os Administradores trocam papéis: o Administrador só entre Gerente, Coordenador e Colaborador; o Sócio também de e para Administrador; e só o Sócio Titular escolhe **Sócio** ou **Administrador**. Ninguém troca o próprio papel, e ninguém vira Sócio Titular por aqui: para isso existe **Transferir titularidade**.

## Perguntas comuns

**A pessoa diz que não recebeu o e-mail.** Peça para ela olhar a pasta de spam e conferir se o e-mail do convite é o que ela usa. Se o e-mail estiver errado, apague o convite e crie outro.

**Convidei com o e-mail errado.** Convide de novo com o e-mail certo. Depois, exclua o convite errado: se ele já tinha tarefas ou itens, escolha o convite novo em **Passar tudo para:**.

**Posso ter dois Sócios Titulares?** Não. O Tramo aceita um Sócio Titular por escritório; os outros donos entram como **Sócio**. Veja [Os Sócios](/ajuda/equipe-chave-do-titular).

**Posso lançar horas para quem ainda não aceitou o convite?** Não. As horas só valem depois do aceite. As tarefas e os itens, sim.
