---
id: portal-convidar
titulo: Convidar o cliente ou o construtor
resumo: O botão Convidar: Acessos Externos, Novo Convite (nome, e-mail, tipo), o Link de Acesso Gerado, os limites, revogar e reativar.
modulo: portal
ordem: 2
papeis: [owner, admin, manager]
plano: client_portal
rotas: []
palavras_chave: [convidar, convite do portal, novo convite, link de acesso, acessos externos, revogar acesso, reativar acesso, convidado pendente, link de 14 dias, mandar o link]
relacionados: [portal-aceitar-convite, portal-o-que-e, planos-limites, projetos-pagina, faq-convite-nao-chegou]
arquivos: [src/components/projects/ProjectGuestsModal.tsx, src/services/projectGuestService.ts, src/components/projects/ProjectDetailsView.tsx]
publico: sim
atualizado_em: 2026-12-13
conferir: [P02]
aula:
---

Convidar é criar o acesso do cliente ou do construtor a um projeto. O Tramo gera um **link de acesso**: por ele a pessoa cria a senha e entra no portal. O link vale 14 dias e é ligado ao e-mail do convite.

## Passo a passo

1. Abra o projeto e clique em **Convidar**, no cabeçalho. A janela **Acessos Externos** mostra os convidados do projeto, com o tipo (**Cliente** ou **Construtor**) e a situação (**Pendente**, **Ativo** ou **Revogado**).
2. Em **Novo Convite**, preencha **Nome** e **E-mail** e escolha o **Tipo de Acesso**: **Cliente** (Casal / Contratante) ou **Construtor** (Empreiteiro / Obra).
3. Clique em **Enviar Convite**.
4. Em **Link de Acesso Gerado**, clique em **Copiar** (**Copiado!**) e mande o link ao convidado, por e-mail ou mensagem.

![A janela Acessos Externos, com o Novo Convite preenchido](print:portal-convidar/01-novo-convite)
*Nome, e-mail e o tipo de acesso. Enviar Convite gera o link.*

![O Link de Acesso Gerado, com o botão Copiar](print:portal-convidar/02-link-gerado)
*O link vale 14 dias; copie e mande ao convidado.*

- O convidado abre o link, confere o e-mail e cria a senha. Veja [Para o convidado: aceitar o convite e entrar](/ajuda/portal-aceitar-convite). Até lá o convite fica **Pendente**; depois, **Ativo**.
- O link é da pessoa convidada: só a conta com aquele e-mail aceita. Um membro do escritório que abrir o link vê um aviso e nada acontece.
- Passados 14 dias sem aceitar, o link vence: a página do convite avisa e o escritório faz um convite novo.

## Revogar e reativar

- A lixeira **Revogar acesso** pergunta **Revogar este acesso?** e tira o acesso do convidado na hora (o portal deixa de mostrar o projeto). Nada é apagado: as notas e os itens dele continuam no projeto.
- Um acesso revogado volta por **Reativar** (**Reativar este acesso?**), sem convite novo.

## Limites

Por projeto cabem 2 clientes (Pro e Premium) e 1 construtor (Premium). Contam os pendentes e os ativos; no limite, o tipo fica desligado e a janela avisa: **Limite de 2 convidados do tipo Cliente atingido.** Fora do Premium, o tipo **Construtor** mostra o cadeado. Veja [Limites de usuários e de convidados](/ajuda/planos-limites).

> [!QUEM-PODE]
> Sócio Titular, Administrador e Gerente. O convite é por projeto: para outro projeto do mesmo cliente, outro convite, com o mesmo e-mail.

> [!ATENCAO]
> Confira o e-mail antes de enviar: o convidado só consegue criar a conta com o e-mail do convite. Um e-mail errado pede revogar e convidar de novo.

## Perguntas comuns

**O cliente diz que o link não abre.** Veja a situação na janela: **Pendente** e dentro dos 14 dias, copie o link de novo e mande; vencido, faça um convite novo. Veja [A pessoa não recebeu o convite](/ajuda/faq-convite-nao-chegou).

**Quero trocar o cliente por outro.** Revogue o acesso do primeiro e convide o segundo; a vaga libera na hora.

**O construtor terminou a obra.** Revogue o acesso: ele deixa de ver o projeto, e o que escreveu no diário fica.
