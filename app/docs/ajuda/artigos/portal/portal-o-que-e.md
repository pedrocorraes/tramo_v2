---
id: portal-o-que-e
titulo: O portal do cliente e do construtor
resumo: Para que serve o Portal da Obra, a diferença entre cliente e construtor, o que cada um vê e o que depende do plano do escritório.
modulo: portal
ordem: 1
papeis: [owner, admin, manager]
plano: client_portal
rotas: []
palavras_chave: [portal, portal do cliente, portal da obra, construtor, empreiteiro, acesso do cliente, cliente acompanha o projeto, convidado, acesso externo]
relacionados: [portal-convidar, portal-o-que-o-convidado-ve, obra-no-portal, planos-limites, conceito-planos]
arquivos: [src/pages/GuestProjectView.tsx, src/pages/GuestProjects.tsx, src/components/layout/GuestLayout.tsx, src/config/plans.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O **Portal da Obra** é a entrada do cliente e do construtor no projeto, sem entrar no sistema do escritório. Com um convite, a pessoa cria a senha, abre o portal e acompanha o projeto: documentos, obra, arquivos e o financeiro, conforme o tipo de acesso e o plano do escritório.

## Dois tipos de acesso

| | Cliente (casal, contratante) | Construtor (empreiteiro, obra) |
|---|---|---|
| **Documentos** | a ficha do cliente, o local da obra, os briefings, a lista de eletros e mobiliário e as atas | — |
| **Obra** | as etapas e o diário | as etapas e o diário |
| **Arquivos** | os arquivos do projeto | os arquivos do projeto |
| **Financeiro** | as parcelas do contrato | — |
| **Plano** | Pro | Premium |

- O convidado vê **só os projetos em que foi convidado**, numa lista própria, **Seus projetos**. Se foi convidado por mais de um escritório, vê todos na mesma lista.
- No portal não há tarefas, horas, equipe nem o resto do sistema: é a cela de vidro do projeto.
- O cliente **participa**: cadastra os eletros e mobiliário dele (com foto), muda o status das etapas e escreve no diário. O construtor muda o status e escreve no diário. Veja [O que o convidado vê](/ajuda/portal-o-que-o-convidado-ve).

## O que depende do plano

- **Pro**: o portal do cliente, com as abas Documentos, Arquivos e o Financeiro.
- **Premium**: o portal do construtor e a aba **Obra** no portal (a obra compartilhada); a logo e a cor do escritório no portal. No Pro, o portal mostra a marca do Tramo com o nome do escritório.
- **Basic**: sem portal.

Mudar de plano não apaga convites nem acessos: a aba que o plano não inclui some do portal e volta com o plano; um construtor sem o portal do construtor deixa de ver o projeto até o Premium voltar.

## Limites por projeto

Pro: 2 clientes. Premium: 2 clientes e 1 construtor. Veja [Limites de usuários e de convidados](/ajuda/planos-limites).

> [!QUEM-PODE]
> Convidar, revogar e reativar acessos é da gestão: Sócio Titular, Administrador e Gerente, pelo botão **Convidar** da página do projeto.

> [!DICA]
> Convide o cliente logo no início: a lista de eletros e mobiliário nasce com ele (as medidas certas evitam refazer a marcenaria) e o diário de obra dispensa as mensagens soltas.

## Perguntas comuns

**O cliente precisa instalar alguma coisa?** Não. O portal abre no navegador, pelo link do convite, no computador ou no celular.

**O construtor vê o financeiro?** Não. O Financeiro do portal é só do cliente.

**Posso convidar o mesmo cliente para dois projetos?** Sim, um convite por projeto, com o mesmo e-mail. Ele vê os dois em **Seus projetos**.
