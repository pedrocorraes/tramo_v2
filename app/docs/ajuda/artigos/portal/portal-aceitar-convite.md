---
id: portal-aceitar-convite
titulo: "Para o convidado: aceitar o convite e entrar"
resumo: Abrir o link do convite, criar a senha com o e-mail convidado, a lista Seus projetos e como entrar nas próximas vezes.
modulo: portal
ordem: 3
papeis: [guest]
plano:
rotas: [/invite/:token, /guest]
palavras_chave: [aceitar convite, link do convite, criar senha, entrar no portal, seus projetos, convite expirado, convite já aceito, você foi convidado, acesso ativado]
relacionados: [portal-o-que-o-convidado-ve, portal-convidar, faq-esqueci-a-senha, portal-o-que-e]
arquivos: [src/pages/InviteLanding.tsx, src/pages/GuestProjects.tsx, src/services/projectGuestService.ts, src/pages/Login.tsx]
publico: sim
atualizado_em: 2026-11-02
aula:
---

Você recebeu um link do escritório de arquitetura. Por ele você cria a sua senha e entra no **Portal da Obra**, onde acompanha o projeto. Leva um minuto, e depois é só entrar com o e-mail e a senha.

## Aceitar o convite

1. Abra o link que o escritório mandou. A página diz **Você foi convidado!** e o nome do projeto.
2. Confira o **E-mail**: é o que o escritório cadastrou, e é com ele que você vai entrar.
3. Em **Crie uma Senha**, digite uma senha com pelo menos 6 caracteres.
4. Clique em **Criar conta e acessar**. A página confirma **Acesso ativado com sucesso!** e abre a lista **Seus projetos**.

![A página do convite, com o e-mail e o campo da senha](print:portal-aceitar-convite/01-convite)
*O e-mail vem preenchido; você só cria a senha.*

Se você já tem conta no portal (foi convidado antes, por este ou outro escritório), entre com ela e abra o link: o botão é **Aceitar Convite**, sem senha nova.

## Seus projetos

![A lista Seus projetos do portal](print:portal-aceitar-convite/02-seus-projetos)
*Cada cartão é um projeto, com o escritório e o seu tipo de acesso: Cliente ou Construtor.*

- A lista mostra os projetos em que você foi convidado, de todos os escritórios, com o selo **Cliente** ou **Construtor**. Clique num cartão para abrir o projeto. Veja [O que o convidado vê](/ajuda/portal-o-que-o-convidado-ve).
- **Atualizar** recarrega a lista. **Sair**, no alto, encerra a sessão.

## Entrar nas próximas vezes

Abra o endereço do Tramo que o escritório usa e entre com o **e-mail do convite** e a senha que você criou: a lista Seus projetos abre direto. Esqueceu a senha? Use **Esqueceu a senha?** na tela de entrar.

## Se o link não abrir

- **Convite expirado**: o link venceu (ele vale 14 dias). Peça um novo convite ao escritório.
- **Convite já aceito**: você já tem acesso; clique em **Acessar agora** e entre com a sua senha.
- **Convite Inválido**: o link está incompleto ou foi revogado. Peça outro ao escritório.
- **Este link é para o cliente convidado**: você está entrado como membro de um escritório. Saia e entre com a conta do convidado.

> [!DICA]
> No celular, salve o endereço na tela inicial: o portal funciona no navegador, sem instalar nada.

## Perguntas comuns

**Fui convidado para dois projetos.** Os dois aparecem em **Seus projetos**, com a mesma conta.

**Quero usar outro e-mail.** O convite é ligado ao e-mail cadastrado pelo escritório. Peça ao escritório um convite novo com o outro e-mail.

**Não vejo mais o projeto na lista.** O escritório revogou o acesso, ou o plano dele deixou de incluir o portal. Fale com o escritório.
