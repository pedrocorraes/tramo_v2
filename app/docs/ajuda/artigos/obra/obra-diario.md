---
id: obra-diario
titulo: Diário de obra
resumo: Registrar o que aconteceu na obra, com fotos e a etapa vinculada; quem escreve (equipe e convidados, em nome próprio) e quem altera.
modulo: obra
ordem: 2
papeis: [owner, admin, manager, team, member, guest]
so_na_equipe: [team, member]
plano: construction_diary
rotas: []
palavras_chave: [diário de obra, nota da obra, foto da obra, publicar nota, anexar fotos, o que aconteceu na obra hoje, registro de campo, diário de campo, vincular a uma etapa]
relacionados: [obra-etapas, obra-no-portal, dia-rascunhos, projetos-equipe, obra-roteiro]
arquivos: [src/components/projects/ProjectConstructionTracker.tsx, src/services/projectConstructionTrackerService.ts, src/hooks/useDraft.ts]
publico: sim
atualizado_em: 2026-10-31
aula:
---

O **Diário de Obra** é o registro do dia a dia da obra: o que foi feito, o que chegou, o que travou, com fotos. Ele fica na aba **Obra** do projeto, ao lado da Régua de Marcos. O cliente e o construtor também escrevem nele, pelo portal.

## Antes de começar

- O diário aparece junto com a primeira etapa: enquanto o projeto não tem nenhuma, a aba mostra só **Nenhuma etapa de obra ainda**, com o campo da primeira etapa e o botão do roteiro. Veja [Etapas da obra](/ajuda/obra-etapas).
- O diário é do plano Pro em diante. No Basic, a gestão vê o cadeado **Diário de obra · Disponível no plano Pro**; as notas já escritas ficam guardadas e voltam no Pro.

## Escrever uma nota

1. Na aba **Obra**, escreva em **O que aconteceu na obra hoje?**.
2. Se a nota é de uma etapa, escolha-a em **Vincular a uma etapa (opcional)**.
3. Para pôr fotos, clique na câmera (**Anexar fotos**) e escolha uma ou mais imagens. A prévia aparece embaixo do texto; o ✕ tira a foto antes de publicar.
4. Clique em **Publicar**.

![O Diário de Obra com uma nota sendo escrita, a foto anexada e o botão Publicar em destaque](print:obra-diario/01-nota-com-foto)
*A nota nova fica em cima; as notas publicadas, da mais recente para a mais antiga, logo abaixo.*

- A nota entra no topo da lista, com a data e a hora, o autor e o selo da etapa.
- Cada foto pode ter até **10 MB**, e só imagens são aceitas. Uma foto acima do limite não é enviada, e o Tramo avisa.
- **Publicar** só liga com texto.
- Clique numa foto para abri-la em tela cheia; as setas passam para a próxima.

## O rascunho

Enquanto você escreve, o texto fica guardado neste aparelho. Se a página recarregar ou a conexão cair, ao voltar à aba Obra o Tramo oferece **Recuperamos a nota que você estava escrevendo, que não tinha sido salva.**, com **Usar** e **Descartar**. As fotos não entram no rascunho: escolha-as de novo. Veja [Texto que não foi salvo](/ajuda/dia-rascunhos).

## Editar e excluir

- O lápis (**Editar nota**) abre o texto e a etapa para mudar e deixa tirar fotos (**Remover foto**); **Salvar** grava. Não dá para acrescentar foto numa nota já publicada: publique outra nota.
- A lixeira (**Excluir nota**) pergunta, numa janela do Tramo, **Excluir esta nota do diário?**. O botão vermelho **Excluir** apaga a nota e as fotos dela.

## Quem pode

- **Escrever**: a gestão; o Coordenador e o Colaborador nos projetos em que estão na equipe; o cliente e o construtor, pelo portal. Toda nota sai em nome de quem escreveu: a de um convidado aparece como **Nome · Cliente** ou **Nome · Construtor**.
- **Editar e excluir**: quem escreveu a nota, e a gestão em qualquer nota, inclusive as dos convidados. O cliente e o construtor **não** editam nem excluem as próprias notas: a nota é registro da obra; para corrigir, publicam outra. A nota de um convidado cujo acesso foi encerrado mostra o nome com **(acesso encerrado)**.
- Fora da equipe do projeto, o Coordenador e o Colaborador só leem. No lugar do campo aparece: **Só leitura. Para escrever no diário, peça a um gestor para incluir você na equipe do projeto.**

> [!ATENCAO]
> No plano Premium, o cliente e o construtor leem o diário inteiro pelo portal, inclusive as notas da equipe. Escreva sabendo que eles leem. Veja [A obra no portal](/ajuda/obra-no-portal).

> [!DICA]
> Vincule a nota à etapa: a lista fica organizada por fase da obra, e excluir uma etapa não apaga as notas dela.

## Perguntas comuns

**Publiquei sem conexão e deu erro.** O Tramo avisa **Sem conexão com o servidor. O texto foi mantido — tente salvar de novo.** O texto continua no campo; espere a conexão voltar e clique em **Publicar** outra vez.

**Uma foto não subiu.** Confira o tamanho (até 10 MB) e se é uma imagem. Quando só algumas fotos falham, a nota é publicada com as que subiram, e o Tramo avisa.

**O cliente escreveu uma nota errada.** Ele não edita nem exclui a própria nota. A gestão edita ou exclui qualquer nota pela aba Obra do projeto.
