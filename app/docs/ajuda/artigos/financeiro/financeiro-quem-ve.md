---
id: financeiro-quem-ve
titulo: Quem vê o Financeiro
resumo: O Financeiro é do Sócio Titular e dos Administradores; o que cada papel vê do dinheiro, o que cada plano libera e o cadeado.
modulo: financeiro
ordem: 1
papeis: [owner, admin]
plano:
rotas: []
palavras_chave: [quem vê o financeiro, acesso ao financeiro, permissão financeiro, gerente financeiro, valor hora, custo, cadeado financeiro, plano financeiro, basic, pro, premium]
relacionados: [conceito-papeis, conceito-planos, financeiro-painel, projetos-financeiro, projetos-horas]
arquivos: [src/App.tsx, src/components/layout/menuItems.ts, src/config/plans.ts, src/pages/financeiro/Relatorios.tsx]
publico: sim
atualizado_em: 2026-12-13
aula:
---

O dinheiro do escritório fica com a direção. No Tramo, o grupo **Financeiro** do menu só aparece para o **Sócio Titular** e os **Administradores** (os **Sócios** são Administradores); os outros papéis não veem o grupo e, se digitarem o endereço, voltam ao Dashboard.

## Por papel

| Papel | O que vê do dinheiro |
|---|---|
| Sócio Titular e Administradores (os Sócios inclusive) | tudo: Dashboard Financeiro, Categorias, Receitas, Despesas, Orçamento, Relatórios, o botão **Financeiro** de cada projeto e o **FINANCEIRO** na ficha do cliente; o valor da hora e o custo de cada pessoa |
| Gerente | não vê o Financeiro nem o botão **Financeiro** do projeto; vê a aba **Horas** do projeto (custo das horas e margem), o desempenho e o custo de cada pessoa |
| Coordenador e Colaborador | nada do Financeiro; na aba **Horas** do projeto, veem as horas, não o custo |

Na página do projeto, o botão **Financeiro** (Valor Contratado, recebido, falta receber) é só dos dois sócios. Veja [O botão Financeiro do projeto](/ajuda/projetos-financeiro). O valor da hora de cada pessoa fica na engrenagem do cartão dela, na Equipe, e é a gestão que configura. Veja [Capacidade, dias de trabalho e valor da hora](/ajuda/equipe-capacidade).

## Por plano

| Função | Basic | Pro | Premium |
|---|---|---|---|
| Dashboard Financeiro, Categorias, Receitas, Despesas, anexos | sim | sim | sim |
| Relatórios **Fluxo de Caixa** e **A Receber & A Pagar** | sim | sim | sim |
| **Orçamento** (lançamentos programados e metas) e os cartões **Orçamento** em Receitas e Despesas | — | sim | sim |
| Os outros dez relatórios (por categoria, cliente, projeto, item, fornecedor, orçamento) | — | sim | sim |
| **DRE** e o campo **Grupo na DRE** das categorias | — | sim | sim |
| **Fornecedores** (cadastro, categoria vinculada, o fornecedor como Despesa, a ficha e os relatórios por fornecedor) | — | sim | sim |
| **Margem de Lucro Esperada** (Configuração Inicial) e o custo das horas | — | sim | sim |
| Financeiro no portal do cliente (recibos) | — | sim | sim |

O que não está no plano aparece com um cadeado. Aberto, mostra o nome da função, **Disponível no plano Pro** e o botão **Conhecer os planos**. O cadeado só aparece para a gestão. Veja [Planos e licença](/ajuda/conceito-planos).

> [!QUEM-PODE]
> O Gerente não entra no Financeiro, mas vê o custo das horas na aba **Horas** do projeto e no desempenho da equipe.

> [!ATENCAO]
> O Financeiro não tem permissão por botão: quem entra faz tudo, inclusive excluir lançamentos, categorias e fornecedores. Não há perfil "só leitura" do Financeiro. (O Gerente, que não entra no Financeiro, também não exclui clientes, projetos nem fornecedores: ele arquiva.)

## Perguntas comuns

**Quero que o Gerente lance as despesas.** Hoje não dá: só o Sócio Titular e os Administradores entram no Financeiro. O Gerente pode ser promovido a Administrador, que vê tudo do escritório sem ser sócio.

**O cliente vê o Financeiro do projeto?** Pelo portal, com o plano Pro em diante, o cliente vê o Valor Contratado, o recebido e as parcelas do projeto dele. Nada do escritório.
