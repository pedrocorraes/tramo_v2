---
id: planos-cadeado
titulo: O cadeado "Disponível no plano…"
resumo: O que o cadeado quer dizer, onde ele aparece (menu, páginas, abas, botões e cartões), quem o vê e o botão Conhecer os planos.
modulo: planos
ordem: 2
papeis: [owner, admin, manager]
plano:
rotas: []
palavras_chave: [cadeado, disponível no plano, função bloqueada, conhecer os planos, com cadeado no seu plano, upgrade, não consigo abrir, botão travado]
relacionados: [planos-comparar, conceito-planos, planos-limites]
arquivos: [src/components/plans/UpgradeNotice.tsx, src/components/layout/Sidebar.tsx, src/components/layout/menuItems.ts, src/config/plans.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O cadeado marca uma função que o plano do escritório não inclui. Ele não esconde a função: diz qual plano a tem (**Disponível no plano Pro** ou **Premium**) e oferece **Conhecer os planos**. O que estiver guardado nela não se perde.

## Onde ele aparece

![Uma tela inteira com o cadeado e o botão Conhecer os planos](print:planos-cadeado/01-pagina)
*A página inteira trancada: o nome da função, o plano que a inclui e Conhecer os planos.*

- **No menu**: o item fica com um cadeado ao lado (a dica diz **… — com cadeado no seu plano**); clicar abre a página trancada. Por exemplo, **Métricas** fora do Premium.
- **Uma página inteira**: o nome da função, **Disponível no plano …** e o botão **Conhecer os planos** no lugar do conteúdo (Cronograma Geral, Escritório, Orçamento, Pipeline no Basic).
- **Um bloco da tela**: o mesmo aviso no lugar de um cartão (**Nova Proposta Rápida**, **Pré-dimensionamento**, **Aparência e Tema**).
- **Uma aba**: só o cadeado e o nome na barra de abas (os relatórios do Pro em Financeiro › Relatórios); a dica explica.
- **Um botão ou campo**: uma linha pontilhada com o nome, o plano e **Conhecer os planos** (**Fornecedores**, **Novo Modelo** e **Personalizar** nos briefings, o tipo **Construtor** no convite do portal, os cartões **Meta e % da Meta** de Receitas e Despesas).

![O menu lateral com um item com cadeado](print:planos-cadeado/02-menu)
*No menu, o cadeado fica ao lado do nome; a página abre trancada.*

## Quem vê

- **Sócio Titular, Administrador e Gerente** veem o cadeado e o botão.
- **Coordenador e Colaborador** não veem nada: para eles a função não aparece. Assim ninguém da equipe recebe um convite para mudar de plano que não é dele.
- No **portal**, o convidado não vê cadeado: a aba que o plano não inclui não existe para ele.

## Conhecer os planos

O botão abre a página **Planos do Tramo**, com o que entra em cada plano e o plano atual do escritório. A troca de plano é feita pela plataforma de assinatura, com o Sócio Titular. Veja [Os planos: Basic, Pro e Premium](/ajuda/planos-comparar).

> [!DICA]
> Antes de pedir a mudança de plano, veja na página o que mais vem junto: o Pro traz, por exemplo, o Cronograma Geral, o desempenho com custo e o portal do cliente de uma vez.

## Perguntas comuns

**O cadeado apareceu numa tela que eu usava.** O plano do escritório mudou (ou o teste grátis terminou). O que estava lá continua guardado e volta com o plano. Veja [Planos e licença](/ajuda/conceito-planos).

**Um Colaborador diz que não vê Métricas.** Fora do plano, ele não vê nem o cadeado. Dentro do plano, Métricas é da gestão: também não aparece para ele. Veja [Por que não vejo um item do menu?](/ajuda/faq-nao-vejo-o-menu).

**O cadeado diz Pro, mas o escritório é Pro.** Recarregue a página: o plano é lido ao entrar e ao voltar para a aba. Se continuar, o Sócio Titular confere a situação em **Configurações › Assinatura**.
