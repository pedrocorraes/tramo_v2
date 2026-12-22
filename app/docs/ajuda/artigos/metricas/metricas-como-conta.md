---
id: metricas-como-conta
titulo: Como cada número das Métricas é contado
resumo: A conta exata de cada cartão e gráfico das Métricas: que projetos entram, por qual data, o que fica de fora e a taxa de conversão.
modulo: metricas
ordem: 2
papeis: [owner, admin, manager]
plano: metrics
rotas: []
palavras_chave: [como conta, taxa de conversão, data de início, data de cadastro, proposta aberta, recusada, perdida, convertida, contrato fechado, arquivados, projetos iniciados por mês]
relacionados: [metricas-visao, conceito-ciclo-do-projeto, projetos-perdida-arquivar-excluir, projetos-recolher-reabrir]
arquivos: [src/pages/Metricas.tsx, src/utils/proposalAccess.ts, src/services/proposalService.ts]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Cada número das Métricas sai de uma regra simples sobre a lista de projetos do escritório. Aqui estão as regras, uma por cartão, para você saber o que entra e o que fica de fora. Nenhuma conta usa estimativa de horas ou valor.

## Antes: o que é "proposta aberta"

Um projeto é uma **proposta aberta** quando ainda não teve o **Fechar Contrato** (não há data de fechamento), não está **Em Andamento** nem em **Acompanhamento**, e tem uma proposta, ou o status **Proposta**, ou está numa etapa do funil de vendas. É a mesma regra da lista de projetos e do Pipeline. A proposta **recusada** (o antigo "perdida") é a marcada pelo **Marcar como Recusada**. Veja [O ciclo do projeto](/ajuda/conceito-ciclo-do-projeto).

## Os cartões

| Cartão | Entra | Por qual data | Fica de fora |
|---|---|---|---|
| **Projetos iniciados** | projeto que não é proposta aberta e não é recusado; arquivados entram | a **Data de início**; se vazia, a data de cadastro | propostas abertas e recusadas |
| **Propostas Abertas** | proposta aberta, não recusada, não arquivada | nenhuma (é **agora**) | arquivadas |
| **Propostas Recusadas** ("Marcadas como recusadas") | proposta marcada como recusada; arquivadas entram | a data em que foi marcada como recusada; se vazia, a de cadastro | — |
| **Convertidas** | projeto com contrato fechado (o **Fechar Contrato**), não recusado; arquivados entram | a data do fechamento | projetos criados pelo **Novo Projeto**, que nunca tiveram proposta |
| **Em Andamento** | status **Em Andamento**, não arquivado, não recusado, não proposta aberta | nenhuma (**agora**) | arquivados |
| **Acompanhamento** | status **Acompanhamento**, não arquivado, não recusado | nenhuma (**agora**) | arquivados |

**Taxa de conversão** = convertidas ÷ (convertidas + recusadas) × 100, as duas do mesmo período, arredondada. Sem recusadas nem convertidas, 0%. As propostas ainda abertas não entram na conta.

**Período**: **Este mês** = o mês e o ano de hoje; **Este ano** = o ano de hoje; **Tudo** = sem corte. Um projeto sem data (em **Este mês** e **Este ano**) fica de fora.

## Os gráficos

- **Projetos Iniciados por Dia / por Mês**: os mesmos projetos do cartão **Projetos iniciados**, distribuídos pela data de início (ou de cadastro). Em **Este mês**, um ponto por dia; em **Este ano**, de janeiro a dezembro; em **Tudo**, do primeiro mês com projeto até hoje, no máximo 36 meses. A mensagem **Nenhum projeto iniciado ainda.** aparece só quando não há projeto iniciado em toda a base.
- **Portfólio por Categoria** e **Portfólio por Template**: os projetos **ativos** (em andamento ou em acompanhamento: não arquivados, não recusados e sem as propostas abertas), agrupados pela categoria de receita e pelo Template de processo. Não dependem do período. **Sem categoria** e **Sem template** recolhem os que não têm. Em **Tudo**, o cartão de iniciados conta os mesmos projetos que o gráfico mostra.

## Exemplo

Um escritório fechou 3 contratos em 2026 e marcou 2 propostas como recusadas no mesmo ano; outras 4 propostas estão abertas. Em **Este ano**: **Convertidas** 3, **Propostas Recusadas** 2, **Propostas Abertas** 4 (agora) e taxa de conversão 3 ÷ (3 + 2) = **60%**. As 4 abertas só vão mudar a taxa quando fecharem ou forem recusadas.

> [!ATENCAO]
> O contador ao lado do título diz **N projetos ativos · de M cadastrados**: os ativos são os em andamento e em acompanhamento (a dica do contador: "sem propostas abertas ou recusadas e sem arquivados"); os cadastrados somam tudo, inclusive propostas, recusadas e arquivados. Nenhum dos dois é a soma dos cartões.

> [!DICA]
> Um projeto antigo sem **Data de início** conta pela data de cadastro, que pode ser outra. Preencha a data em **Editar** (no cabeçalho do projeto) para a conta ficar certa.

## Perguntas comuns

**Arquivei um projeto e ele continua em Projetos iniciados.** Arquivar não apaga o início: o cartão conta pela data, mesmo arquivado. Só os cartões de **agora** (abertas, em andamento, acompanhamento) tiram os arquivados.

**O cartão chamava "Propostas Perdidas".** É o mesmo cartão: "recusada" é o nome novo de "perdida", na tela inteira.

**Reabri um projeto recolhido. O que muda?** Ele sai de **Acompanhamento** e volta para **Em Andamento**. Nada muda nos iniciados nem nas convertidas.
