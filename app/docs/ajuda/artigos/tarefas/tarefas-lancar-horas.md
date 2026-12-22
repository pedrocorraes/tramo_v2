---
id: tarefas-lancar-horas
titulo: Lançar e corrigir horas à mão
resumo: Lançar hora na aba Tempo, editar e apagar um registro (os seus; a gestão, de qualquer um), a Revisão e as marcas de quem lançou.
modulo: tarefas
ordem: 6
papeis: [owner, admin, manager, team, member]
plano:
rotas: []
palavras_chave: [convite pendente, ainda não aceitou o convite, lançar hora, lançamento manual, horas à mão, corrigir horas, editar registro, apagar registro, aba tempo, revisão, original, lançado por, editado por, sem horário, tarefa excluída]
relacionados: [dia-horas-a-conferir, tarefas-cronometro, tarefas-janela, conceito-revisoes]
arquivos: [src/components/projects/modals/TaskDetailsModal.tsx, src/services/timeLogService.ts]
publico: sim
atualizado_em: 2026-12-13
aula:
---

Nem toda hora passa pelo cronômetro: uma reunião fora, um trabalho feito ontem, um colaborador que ajudou. A aba **Tempo** da tarefa aceita lançamentos à mão e deixa corrigir os registros.

## Lançar hora

1. Abra a tarefa e a aba **Tempo**.
2. Clique em **+ Lançar hora**.
3. Preencha **Data**, **Horas** e **Min**, e uma descrição se quiser. A gestão vê também o campo **Pessoa** (para lançar em nome de outra pessoa) e **Revisão** (a rodada a que o registro pertence).
4. Clique em **Lançar**.

![A aba Tempo com o formulário de lançamento aberto](print:tarefas-lancar-horas/01-aba-tempo)
*Os registros do cronômetro e os manuais ficam na mesma lista; o manual leva o selo MANUAL e mostra só o dia e a duração. O lápis e a lixeira de cada registro ficam sempre à vista.*

O registro manual **não tem horário**: ele aparece só com o dia, a duração e a marca **MANUAL**, na aba Tempo, nas Atividades do desempenho e em Horas a conferir. Por isso ele entra nas horas do dia, mas não na pergunta "atravessa a noite" das Horas a conferir.

Quem lança: o **responsável** pela tarefa, os **colaboradores** dela e quem tem um **item de checklist** atribuído (cada um em nome próprio); a gestão, para qualquer pessoa.

**Quem ainda não aceitou o convite** não recebe horas: ele não aparece no campo **Pessoa**, e o Tramo recusa por qualquer caminho, com **Esta pessoa ainda não aceitou o convite; as horas só podem ser lançadas depois do aceite.** As tarefas e os itens podem ser dele normalmente. Veja [Trazer uma pessoa para a equipe](/ajuda/equipe-adicionar#antes-do-aceite).

## Corrigir e apagar

- Em cada registro, o lápis (**Editar registro de horas**) e a lixeira (**Apagar registro de horas**) ficam sempre à vista. A lixeira abre a janela vermelha, que diz a duração e de quem é o registro ("15 min de Fulano — 30/10 12:00 às 12:15"); **Excluir** confirma.
- Na edição dá para mudar a data, as horas e os minutos, a descrição e, para a gestão, a **Revisão**. Ao salvar, o fim do registro passa a ser o início mais a duração.
- Um cronômetro **ainda ligado** não se edita: pare-o primeiro.
- Quem corrige: cada pessoa os **próprios** registros; a gestão os de **qualquer pessoa**.
- O registro corrigido mostra **editado por …**; o lançado em nome de outra pessoa mostra **lançado por …**.

A lista **Horas a conferir**, no Dashboard, aponta os registros que merecem uma olhada e abre a edição direto pelo botão **Corrigir**. Veja [Horas a conferir](/ajuda/dia-horas-a-conferir).

## A Revisão de cada registro

Cada registro é **Original** ou **Revisão 01**, **02**… O número é a rodada em que a tarefa estava quando o registro foi feito; ele separa o trabalho original do retrabalho na aba Horas do projeto. A gestão pode mudar a rodada de um registro na edição. O porquê está em [Revisões](/ajuda/conceito-revisoes).

> [!ATENCAO]
> Apagar um registro não tem volta. É o único jeito de tirar horas de uma tarefa: excluir a tarefa, a série, o projeto ou o setor **nunca** apaga as horas, e uma tarefa de projeto ou avulsa com horas não se exclui enquanto os registros existirem. A **tarefa de setor** (do Escritório) é a exceção: ela sai com as horas, que ficam no Escritório, com o setor e o nome da tarefa ("nome (excluída)" nos relatórios). Se a dúvida é só o tempo, edite em vez de apagar.

> [!QUEM-PODE]
> Editar e apagar registros de outras pessoas é só da gestão: Sócio Titular, Administrador e Gerente.

## Perguntas comuns

**Lancei 2 horas e o Tempo Decorrido subiu 2 horas, mas a carga da equipe não mudou.** Certo: a carga olha os **agendamentos**, não as horas lançadas. As horas lançadas aparecem no desempenho e na aba Horas do projeto.

**Posso lançar horas numa tarefa concluída?** Sim. O play some, mas o **+ Lançar hora** continua.

**O botão + Lançar hora está apagado.** Você não é responsável, colaborador nem dono de um item de checklist dessa tarefa. Peça para ser incluído como colaborador.
