---
id: conceito-papeis
titulo: "Papéis: Sócio Titular, Administrador, Gerente, Coordenador e Colaborador"
resumo: O que cada papel faz no Tramo, quem é Sócio, quem convida, muda o papel e corrige o ponto de quem, e os nomes que o escritório pode trocar.
modulo: conceitos
ordem: 1
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [papel, papéis, cargo, permissão, permissões, quem pode, sócio titular, sócio, sócios, sócio-administrador, gerente, coordenador, colaborador, hierarquia, gestão, estagiário, administrador]
relacionados: [conceito-equipe-do-projeto, equipe-adicionar, projetos-equipe, equipe-chave-do-titular, equipe-corrigir-proprio-ponto, comece-dia-a-dia]
arquivos: [src/utils/roleLabels.ts, src/utils/roleHierarchy.ts, src/utils/roleChange.ts, src/pages/TeamManagement.tsx, src/components/layout/menuItems.ts, src/utils/projectAccess.ts, src/services/adminKeyService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Cada pessoa do escritório entra no Tramo com um **papel**. O papel decide o que ela vê no menu e o que pode mudar. Nesta Central, **a gestão** quer dizer os três primeiros papéis: **Sócio Titular**, **Administrador** e **Gerente**.

## Os cinco papéis

| Papel | Em uma frase |
|---|---|
| **Sócio Titular** | Tudo, inclusive a assinatura e a cobrança. Existe **um só** por escritório. |
| **Administrador** | Tudo do escritório, menos a assinatura e a titularidade: Configurações, Financeiro e o papel das pessoas. O Administrador pode ser **Sócio** (abaixo). |
| **Gerente** | Gestão de equipe, clientes, projetos e tarefas. |
| **Coordenador** | Trabalha nos projetos em que está na equipe, onde também escolhe o responsável e a estimativa das tarefas; edita as informações e o briefing de qualquer projeto do escritório. |
| **Colaborador** | Cuida das próprias tarefas e trabalha nos projetos em que está na equipe; só lê os projetos da equipe dele e os das tarefas dele. |

## O que cada papel faz

| O quê | Sócio Titular | Administrador | Gerente | Coordenador | Colaborador |
|---|---|---|---|---|---|
| Dashboard, Minhas Tarefas e Calendário | sim | sim | sim | sim | sim |
| Ver os projetos em **Meus Projetos** | todos | todos | todos | só os da equipe | só os da equipe |
| Ler um projeto fora da equipe (pela janela de uma tarefa sua) | todos | todos | todos | qualquer um | só os das tarefas dele |
| Criar, arquivar e excluir projetos, propostas e clientes | sim | sim | sim | não | não |
| **Editar**, no cabeçalho do projeto (as informações do projeto) | sim | sim | sim | sim (os dados do cliente, só lê) | não |
| Montar a equipe do projeto (**+ Equipe**) e convidar para o portal (**+ Convidado**) | sim | sim | sim | não | não |
| Trabalhar nas fases e tarefas de um projeto | todos | todos | todos | os da equipe | os da equipe |
| Editar os briefings | sim | sim | sim | sim | só lê |
| Escrever atas | sim | sim | sim | em qualquer projeto | só na equipe |
| Apagar arquivos, eletros, referências e atas | sim | sim | sim | não | não |
| Mudar as datas e o Prazo final das próprias tarefas, fora da equipe | sim | sim | sim | sim | só nas avulsas que criou |
| Estimativa de horas e trocar o responsável da tarefa | sim | sim | sim | só na equipe do projeto | não |
| Central de Tarefas, Pipeline, Processos e Templates, Clientes, Equipe, Métricas e Escritório | sim | sim | sim | não | não |
| Financeiro e Configurações | sim | sim | não | não | não |
| Assinatura e **Transferir titularidade** | sim | não | não | não | não |

Algumas telas também dependem do **plano** do escritório. Nesses casos a gestão vê um cadeado.

A diferença entre Coordenador e Colaborador dentro dos projetos está em [Equipe do projeto](/ajuda/conceito-equipe-do-projeto).

## Sócio: o Administrador que é dono do escritório

**Sócio** não é um sexto papel. É o Administrador que o Sócio Titular marca como sócio. Na Equipe, o Titular e os Sócios ficam juntos no cartão **Sócios**, no topo. Os outros Administradores ficam no cartão deles.

- **Quem decide:** só o Sócio Titular, de dois jeitos: pelo **Adicionar sócio**, no cartão Sócios, ou pela engrenagem de um Administrador, na seção **Papel** (**Sócio** ou **Administrador**). Veja [Os Sócios](/ajuda/equipe-chave-do-titular).
- **O que o Sócio faz a mais que o Administrador:** configura toda a equipe, inclusive os outros Administradores, os outros Sócios e a si mesmo; e corrige o próprio ponto. Assinatura, titularidade e a ficha do Titular continuam só do Titular.
- **No Financeiro:** o que o Sócio recebe entra na DRE em **Remuneração dos sócios**; o dos outros, na linha da Equipe. A troca vale **a partir do dia** em que foi feita: os meses anteriores ficam como estavam. Veja [Categorias financeiras](/ajuda/financeiro-categorias#a-linha-da-dre-de-cada-pessoa).
- **O nome "Sócio" é fixo:** o escritório renomeia os cinco papéis, mas não o Sócio.

## A hierarquia: quem mexe com quem

Na Equipe, cada um só mexe com quem está **abaixo** dele:

| Quem | Convida e ajusta (jornada, valor da hora, ponto) | Troca o papel de |
|---|---|---|
| **Sócio Titular** | todos os papéis (o ponto, inclusive o próprio) | todos, menos ele mesmo |
| **Sócio** | todos, menos o Sócio Titular (o ponto, inclusive o próprio) | Administrador, Gerente, Coordenador e Colaborador (quem é Sócio, só o Titular decide) |
| **Administrador** | Gerente, Coordenador e Colaborador | Gerente, Coordenador e Colaborador |
| **Gerente** | Coordenador e Colaborador | ninguém |
| **Coordenador** e **Colaborador** | ninguém | ninguém |

- Ninguém troca o próprio papel.
- O ponto é corrigido por quem está acima. Corrigem o próprio ponto: o Sócio Titular, os Sócios e quem tem **Pode corrigir o próprio ponto** ligado na engrenagem. O Administrador que não é Sócio não corrige o próprio ponto nem o de outro Administrador, nem muda a jornada e o valor da hora deles. Veja [Pode corrigir o próprio ponto](/ajuda/equipe-corrigir-proprio-ponto) e o passo a passo em [O dia a dia da equipe](/ajuda/comece-dia-a-dia#corrigir-o-ponto).

## Um Sócio Titular por escritório

O Tramo aceita um **Sócio Titular** por escritório. Para passar o papel a outra pessoa, o próprio Sócio Titular usa **Transferir titularidade**, no cartão dele, na página **Equipe**. Quem recebe precisa ter conta no escritório e estar ativo.

## Os nomes do seu escritório

O escritório pode trocar os nomes dos papéis, por exemplo "Coordenador" por "Arquiteto Sênior". Quem troca é o Sócio Titular ou o Administrador, em **Equipe › Nomes dos papéis**.

- O nome novo aparece no Tramo inteiro.
- O que cada papel pode fazer **não muda**.
- Esta Central usa os nomes padrão no texto. As caixas **Quem pode** mostram os nomes do seu escritório.
- **Sócio** não se renomeia.

## Perguntas comuns

**Qual papel dou a um estagiário?** Em geral, **Colaborador**. Para ele trabalhar num projeto inteiro, inclua-o na equipe do projeto.

**O Gerente vê o Financeiro?** Não. O Financeiro e as Configurações são do Sócio Titular e dos Administradores (os Sócios inclusive).

**Qual a diferença entre Administrador e Sócio?** No acesso, quase nenhuma: os dois veem tudo do escritório. O Sócio configura também os outros Administradores e corrige o próprio ponto, e no Financeiro entra como sócio (pró-labore em Remuneração dos sócios, retirada e aporte). O Administrador é para quem cuida da gestão sem ser sócio, como um gerente financeiro.

**O Gerente exclui um cliente ou um projeto?** Sim: criar, arquivar e excluir clientes, projetos e fornecedores é de toda a gestão. O Tramo protege o que importa por conta própria: as horas, os lançamentos e as programações nunca saem junto, e o que está em uso não sai.
