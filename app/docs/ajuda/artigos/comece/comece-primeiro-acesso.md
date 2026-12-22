---
id: comece-primeiro-acesso
titulo: "Primeiro acesso: entrar, criar a conta ou aceitar o convite"
resumo: Entrar com e-mail e senha, recuperar a senha e o que fazer quando o escritório convidou você.
modulo: comece
ordem: 2
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/login, /register, /forgot-password, /reset-password]
palavras_chave: [entrar, login, senha, esqueci a senha, recuperar senha, criar conta, cadastro, cadastre-se, convite, primeiro acesso, e-mail]
relacionados: [perfil-meu-perfil, equipe-adicionar, comece-o-tramo, faq-criei-conta-sem-convite, faq-esqueci-a-senha]
arquivos: [src/pages/Login.tsx, src/pages/Register.tsx, src/pages/ForgotPassword.tsx, src/pages/ResetPassword.tsx, src/contexts/AuthContext.tsx]
publico: sim
atualizado_em: 2026-10-28
conferir: [P01, P02]   # P01: tela Criar nova senha (Item 289) · P02: e-mails descritos como se chegassem (docs/ajuda/PENDENCIAS.md)
aula:
---

Para usar o Tramo você precisa de uma conta: um e-mail e uma senha. Se o escritório convidou você, a conta nasce pelo link do e-mail do convite. Este artigo cobre o primeiro acesso, entrar e recuperar a senha.

## Entrar

1. Abra o endereço do Tramo do seu escritório.
2. Digite o e-mail e a senha.
3. Se quiser continuar conectado neste aparelho, marque **Lembrar de mim**.
4. Clique em **Entrar**.

![A tela de entrar, com um e-mail de exemplo preenchido](print:comece-primeiro-acesso/01-entrar)
*A tela de entrar. O **Esqueceu a senha?** leva à recuperação da senha.*

## O primeiro acesso, pelo convite

1. Abra o **e-mail do convite** que o Tramo mandou. Se ele não estiver na caixa de entrada, olhe a pasta de spam.
2. Clique no link do e-mail.
3. Crie a sua senha (pelo menos 6 caracteres) e confirme.

Você entra direto no escritório, já com o papel que a gestão escolheu no convite. Das próximas vezes, entre pela tela de entrar, com o mesmo e-mail e a senha que você criou.

> [!ATENCAO]
> Foi convidado? Não crie uma conta nova pela tela **Cadastre-se**: com outro e-mail, o Tramo entende que é um escritório novo e cria um escritório vazio no seu nome. Se isso já aconteceu, veja [Criei uma conta em vez de aceitar o convite](/ajuda/faq-criei-conta-sem-convite).

## Esqueci a senha

1. Na tela de entrar, clique em **Esqueceu a senha?**.
2. Digite o e-mail da conta e clique em **Enviar Link de Recuperação**. O Tramo avisa que enviou e pede para você verificar a caixa de entrada (e a pasta de spam).

![A tela de recuperar a senha, com o botão Enviar Link de Recuperação](print:comece-primeiro-acesso/02-recuperar-senha)
*O link chega por e-mail e vale por pouco tempo.*

3. Abra o link do e-mail. Aparece a tela **Criar nova senha**.
4. Digite a senha nova duas vezes e clique em **Salvar nova senha**. O Tramo mostra **Senha alterada** e abre o Dashboard.

Se o link venceu ou já foi usado, a tela avisa e oferece **Pedir outro link**.

## Sair e trocar de conta

- Para sair, abra o menu da sua foto, no canto direito do cabeçalho, e clique em **Sair do Sistema**.
- Para trocar a senha estando conectado, use **Meu Perfil › Segurança**. O Tramo pede a senha atual antes de trocar.

> [!DICA]
> Sem conexão com o servidor, o Tramo mostra o aviso **Sem conexão com o servidor** e tenta de novo sozinho. Você não precisa entrar outra vez quando a conexão volta.

## Perguntas comuns

**Fui convidado como cliente ou construtor.** O seu acesso é pelo **portal**, por um link que o escritório manda. Abra o link, crie a senha com o e-mail convidado e pronto: você vê só os projetos em que foi convidado.

**O e-mail de recuperação não chegou.** Confira a pasta de spam e se o e-mail digitado é o da conta. Depois de alguns minutos, peça outro link.

**Posso usar o Tramo em dois aparelhos?** Sim. Entre com a mesma conta em cada um.
