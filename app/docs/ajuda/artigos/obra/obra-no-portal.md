---
id: obra-no-portal
titulo: A obra no portal do cliente e do construtor
resumo: O que o cliente e o construtor veem na aba Obra do portal e o que mudam: só o status das etapas e notas no diário, em nome próprio.
modulo: obra
ordem: 4
papeis: [owner, admin, manager, guest]
plano: portal_construction
rotas: [/guest/project/:projectId]
palavras_chave: [portal, obra no portal, cliente acompanha a obra, construtor, empreiteiro, status da etapa pelo cliente, nota do cliente, portal da obra]
relacionados: [portal-o-que-o-convidado-ve, portal-convidar, portal-o-que-e, obra-etapas, obra-diario]
arquivos: [src/pages/GuestProjectView.tsx, src/components/layout/GuestLayout.tsx, src/components/projects/ProjectConstructionTracker.tsx, src/components/projects/ProjectGuestsModal.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

Pelo portal, o cliente e o construtor acompanham a obra sem entrar no sistema do escritório: veem as etapas e o diário e participam dele. É a mesma aba **Obra** da página do projeto, com menos botões.

## O que o convidado vê

- Ao abrir o projeto no portal, a aba **Obra** é a primeira, quando o plano a inclui. O construtor vê as abas **Obra** e **Arquivos**; o cliente vê também **Documentos** e o botão **Financeiro**, conforme o plano do escritório.
- A **Régua de Marcos**, com o andamento, as etapas, o status de cada uma e o **Previsto: início – fim** (só leitura; o selo **Atrasada** não aparece no portal).
- O **Diário de Obra** inteiro: todas as notas e fotos, da equipe e dos outros convidados.
- Enquanto o escritório não cria a primeira etapa: **As etapas da obra ainda não foram configuradas. Aguarde o escritório aplicar um roteiro.**

## O que o convidado muda

- **O status de uma etapa**: clicando na etiqueta, como a equipe faz. Só o status: ele não cria, renomeia, reordena nem exclui etapas, e não aplica roteiro.
- **Notas no diário**, com foto e etapa, sempre em nome próprio: para a equipe, a nota aparece como **Nome · Cliente** ou **Nome · Construtor**. O convidado não edita nem exclui as próprias notas (não há lápis nem lixeira para ele): para corrigir, publica outra.
- Para corrigir ou apagar uma nota de convidado, a gestão faz isso pela aba Obra do projeto.

> [!ATENCAO]
> Qualquer outra alteração de etapa vinda do portal é recusada. O que o convidado escreve é dele; o que a equipe escreve ele só lê.

## Quem pode e o plano

- **Convidar** é da gestão, pelo botão **Convidar** da página do projeto: **Acessos Externos › Novo Convite**, com o tipo **Cliente / Casal / Contratante** ou **Construtor / Empreiteiro / Obra**. Por projeto cabem 2 clientes no Pro e, no Premium, 2 clientes e 1 construtor.
- O portal do cliente é do plano Pro em diante; o do construtor e a aba **Obra** no portal são do Premium. Sem o plano, o convidado não vê a aba; nada é apagado, e ela volta quando o plano mudar.
- No Premium, o portal mostra a logo e a cor do escritório. No Pro, o ícone do Tramo com o nome do escritório e "Portal da Obra".

> [!DICA]
> Peça ao construtor que registre o dia no diário, com fotos: a equipe e o cliente veem na hora, sem mensagens soltas.

## Perguntas comuns

**O cliente não vê a aba Obra no portal.** A aba Obra no portal é do plano Premium. No Pro, o cliente vê Documentos, Arquivos e Financeiro, mas a obra fica só para a equipe.

**O construtor pode escrever no diário?** Sim, em nome próprio, com foto. E pode mudar o status das etapas. Convidar um construtor é do plano Premium.

**Quero esconder uma nota da equipe do cliente.** Não dá: o diário é um só. Exclua a nota ou reescreva-a; para anotações internas, use os comentários da tarefa do projeto.
