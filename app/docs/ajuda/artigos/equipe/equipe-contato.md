---
id: equipe-contato
titulo: Telefone e data de nascimento
resumo: Quem edita o telefone e a data de nascimento de cada pessoa (ela mesma, o Sócio Titular e os Administradores) e onde eles aparecem.
modulo: equipe
ordem: 4
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [telefone, celular da equipe, whatsapp, data de nascimento, aniversário, contato da equipe, copiar contatos da equipe]
relacionados: [perfil-meu-perfil, dia-aniversarios, equipe-capacidade, clientes-copiar-contatos, dia-horas-a-conferir]
arquivos: [src/pages/TeamManagement.tsx, src/pages/Profile.tsx, src/utils/phone.ts, src/services/birthdayService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Cada pessoa do escritório tem um telefone e uma data de nascimento no Tramo. Servem para o cartão **Aniversários** do Dashboard, para o **Avisar** de Horas a conferir (que abre o WhatsApp) e para **Copiar contatos** da Equipe.

## Onde se preenche

- **A própria pessoa**: em **Meu Perfil › Dados Pessoais**, nos campos **Telefone** e **Data de nascimento**, e **Salvar Alterações**. Veja [Seu perfil](/ajuda/perfil-meu-perfil).
- **O Sócio Titular e o Administrador**, para outra pessoa: em **Equipe**, na engrenagem do cartão dela, seção **Contato**, e **Salvar**. O Administrador edita o contato de quem configura (do Gerente para baixo); o Sócio, também o dos Administradores e o dos outros Sócios.

![A seção Contato da janela da pessoa, com Telefone e Data de nascimento](print:equipe-contato/01-contato)
*Para quem não pode editar, os campos aparecem desligados, com o aviso de quem pode.*

- O Gerente vê a seção Contato das pessoas que configura, mas não edita: **Só Sócio Titular e Administrador alteram o telefone e a data de nascimento de outra pessoa.**
- O telefone ganha a máscara ao digitar: **(31) 99999-9999** ou **(31) 9999-9999**. A data vai de 1900 até hoje.

## Onde aparecem

- **Aniversários**, no Dashboard: só o nome e o dia, sem a idade, para todo o escritório; de hoje e dos próximos 7 dias. Veja [Aniversários e Equipe agora](/ajuda/dia-aniversarios).
- **Avisar**, na lista de Horas a conferir (gestão): com telefone, abre o WhatsApp com a mensagem pronta; sem telefone, copia a mensagem. Veja [Horas a conferir](/ajuda/dia-horas-a-conferir).
- **Equipe**: o telefone no cartão da pessoa, com um ícone de copiar, e o botão **Copiar contatos** (só e-mails, só telefones, ou os dois) para a lista da aba aberta.

> [!QUEM-PODE]
> O telefone e a data de nascimento de outra pessoa só o Sócio Titular e o Administrador mudam. Ninguém muda os do Sócio Titular, e só o Titular e os Sócios mudam os de um Administrador.

> [!DICA]
> Peça a cada pessoa que preencha o próprio telefone e aniversário em Meu Perfil, na primeira entrada: é o jeito mais rápido de completar a Equipe.

## Perguntas comuns

**Quero tirar o telefone.** Apague o campo e salve: em branco, o dado é removido.

**O aniversário aparece com a idade?** Não. O Dashboard mostra só o nome e o dia.

**O Gerente precisa do telefone de uma pessoa e não consegue cadastrar.** Ele vê o telefone no cartão da pessoa, se já estiver preenchido; para cadastrar, a própria pessoa ou um Sócio.
