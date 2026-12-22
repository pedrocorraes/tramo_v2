---
id: equipe-chave-do-titular
titulo: "Os Sócios: o cartão Sócios e o que um Sócio faz"
resumo: O cartão Sócios da Equipe, como o Sócio Titular torna alguém Sócio (ou Administrador), o que o Sócio faz a mais e o que muda na DRE.
modulo: equipe
ordem: 9
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [sócio, sócios, cartão sócios, adicionar sócio, tornar sócio, sócio ou administrador, chave do titular, chave, configura as fichas, sócio-administrador, administrador, remuneração dos sócios, pró-labore]
relacionados: [conceito-papeis, equipe-adicionar, equipe-transferir-titularidade, equipe-capacidade, financeiro-categorias, equipe-corrigir-proprio-ponto]
arquivos: [src/pages/TeamManagement.tsx, src/utils/roleLabels.ts, src/components/team/RoleChangeSection.tsx, src/components/team/RoleChangeConfirmModal.tsx, src/contexts/SociosContext.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

**Sócio** é o Administrador que o Sócio Titular marca como dono do escritório. Não é um papel a mais: no acesso, o Sócio vê o mesmo que o Administrador. A diferença está na Equipe (o Sócio configura toda a equipe, inclusive os outros Administradores e a si mesmo) e no Financeiro (o que ele recebe entra na DRE como remuneração de sócio).

## O cartão Sócios

No topo da **Equipe** fica o cartão **Sócios**: *Os donos do escritório: o Titular e os Sócios. Configuram toda a equipe e entram na linha de sócios da DRE.* Nele aparecem o Sócio Titular, com a etiqueta **Titular**, e cada Sócio, com a etiqueta **Sócio**, na cor do sistema. Os outros cartões (Administradores, Gerentes, Coordenadores, Colaboradores) vêm embaixo, em cinza.

Para o Sócio Titular, o cartão Sócios tem dois botões: **Adicionar sócio** e **Transferir titularidade**.

![O cartão Sócios na Equipe, visto pelo Sócio Titular, com Adicionar sócio e Transferir titularidade](print:equipe-chave-do-titular/01-cartao-socios)
*O Titular com a etiqueta Titular e cada Sócio com a etiqueta Sócio. Os botões do cartão aparecem só para o Titular.*

## Tornar alguém Sócio

Só o **Sócio Titular** decide quem é Sócio. Há dois caminhos:

- **Uma pessoa nova:** no cartão Sócios, **Adicionar sócio**. A janela de convite mostra **Convidando como: Sócio**, com a frase do que o Sócio faz. Veja [Trazer uma pessoa para a equipe](/ajuda/equipe-adicionar).
- **Um Administrador que já está na equipe:** na engrenagem do cartão dele, seção **Papel**, escolha **Sócio** e clique em **Alterar**. Para deixar de ser Sócio, o mesmo caminho, com **Administrador**.

Antes de confirmar, o Tramo mostra um aviso amarelo sobre a DRE:

- ao virar Sócio: *A partir de hoje (dd/mm/aaaa), os pagamentos desta pessoa entram na DRE em "Remuneração dos sócios". Os meses anteriores continuam como estão.*
- ao deixar de ser Sócio: *A partir de hoje (dd/mm/aaaa), os pagamentos desta pessoa voltam a entrar na DRE junto com a Equipe. Os meses anteriores continuam em "Remuneração dos sócios".*

![A confirmação Mudar de Administrador para Sócio, com o aviso amarelo da DRE](print:equipe-chave-do-titular/02-papel-socio)
*A confirmação mostra o que o Sócio faz e, em amarelo, desde quando a linha da DRE muda.*

"Hoje" é o dia em Brasília. Em **Financeiro › Categorias**, a pessoa passa a mostrar **(desde dd/mm/aaaa)** ao lado da linha, e o lápis mostra o **Histórico**. Veja [Categorias financeiras](/ajuda/financeiro-categorias#a-linha-da-dre-de-cada-pessoa).

## O que o Sócio faz a mais que o Administrador

Na Equipe, sobre **os Administradores, os outros Sócios e sobre si mesmo**, o Sócio faz o que o Administrador só faz do Gerente para baixo:

- a **ficha** pela engrenagem: capacidade, dias de trabalho, valor/hora (e o histórico), aviso ao sair e contato;
- o **papel**: trocar um Administrador para Gerente, Coordenador ou Colaborador, e promover um Gerente a Administrador;
- **arquivar e reativar** os Administradores e os outros Sócios (não a si mesmo);
- **Adicionar Administrador** e excluir o convite pendente de um;
- o **ponto**: o próprio, em **Meu Perfil › Meu Desempenho**, e o dos Administradores, em **Ver Desempenho e Horas**. Veja [O dia a dia da equipe](/ajuda/comece-dia-a-dia#corrigir-o-ponto).

No Financeiro, o Sócio aparece na lista de sócios do **aporte** (veja [Lançar receitas](/ajuda/financeiro-receitas#o-aporte-de-um-socio)) e ganha embaixo do nome, em Categorias, o item **Distribuição de lucros**, Fora da DRE.

## O que continua só do Titular

- Decidir quem é Sócio (o **Adicionar sócio** e a escolha **Sócio / Administrador**).
- A ficha, o papel e o ponto do próprio **Sócio Titular**.
- A aba **Assinatura** e **Transferir titularidade**.

> [!QUEM-PODE]
> Só o Sócio Titular torna alguém Sócio ou devolve a pessoa a Administrador. Os Sócios veem o cartão Sócios como todos; os botões dele são só do Titular.

> [!DICA]
> Use **Administrador** para quem cuida da gestão sem ser dono, como um gerente financeiro: ele vê o Financeiro e as Configurações, mas não configura sócios nem outros Administradores, e o que recebe fica na linha da Equipe na DRE.

## Perguntas comuns

**O que aconteceu com a "chave do Titular"?** Ela virou o Sócio. Quem tinha a chave ligada passou a ser Sócio, com o mesmo poder na Equipe.

**Tornei alguém Sócio e o mês passado da DRE não mudou.** É o esperado: a troca vale a partir do dia em que foi feita. Os pagamentos de antes continuam na linha em que estavam.

**Posso renomear "Sócio"?** Não. Os cinco papéis se renomeiam em **Equipe › Nomes dos papéis**; o Sócio, não.

**O Sócio pode transferir a titularidade ou mexer na assinatura?** Não. Isso é só do Titular.

**Convidei como Sócio e a pessoa ainda não aceitou.** Enquanto o convite está pendente, ela ainda não conta como Sócio; passa a contar quando aceitar. Até lá, a linha dela na DRE não guarda histórico.
