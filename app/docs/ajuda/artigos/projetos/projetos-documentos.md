---
id: projetos-documentos
titulo: "Documentos: ficha técnica, local da obra, briefing e atas"
resumo: O que fica na aba Documentos (contratante, integrantes, pets, local da obra, briefing, referências, eletros e atas) e quem altera.
modulo: projetos
ordem: 5
papeis: [owner, admin, manager, team, member]
plano:
rotas: [/projects/:id?tab=documentos]
palavras_chave: [documentos, ficha técnica, contratante, integrantes, pets, local da obra, endereço da obra, briefing do projeto, criar briefing, referências, eletros e mobiliário, atas]
relacionados: [projetos-editar, projetos-atas, projetos-referencias-eletros, projetos-eletros-do-briefing, projetos-pagina, dia-aniversarios]
arquivos: [src/components/projects/ProjectDetailsView.tsx]
publico: sim
atualizado_em: 2026-11-13
aula:
---

A aba **Documentos** é a ficha do projeto: quem é o cliente, quem mora ou trabalha no espaço, onde é a obra, e os documentos que o escritório produz com o cliente (o briefing, as referências, a lista de eletros e mobiliário, as atas).

## O que há na aba

![A aba Documentos de um projeto](print:projetos-documentos/01-aba-documentos)
*De cima para baixo: a Ficha Técnica do Cliente, o Local da Obra, os Briefings, as Referências, a lista Eletros e mobiliário e as Atas de Reunião.*

- **Ficha Técnica do Cliente**: o **Contratante Principal** (nome, ocupação, CPF, RG, nascimento, e-mail, telefone e endereço), a data de **Início do projeto**, as observações, os **Integrantes** (quem mais participa: nome, relação, ocupação, nascimento, telefone, e-mail) e os **Pets**.
- **Documentação & Local**: o **Local da Obra** (CEP, logradouro, número, bairro, cidade e estado).
- **Briefings**: o briefing do projeto, com o status (Rascunho ou Finalizado). Clique nele para ler; o **Voltar** da leitura traz de volta a esta aba. **Criar briefing** aparece enquanto o projeto não tem briefing (um por projeto).
- **Referências** e **Eletros e mobiliário**: as imagens de referência e a lista do que entra no projeto, por cômodo, alimentada pelo briefing. Veja [Referências e Eletros e mobiliário](/ajuda/projetos-referencias-eletros).
- **Atas de Reunião**: veja [Atas de reunião](/ajuda/projetos-atas).

## Quem altera

- A **ficha técnica**, os **integrantes**, os **pets** e o **local da obra** mudam pelo botão **Editar** (no cabeçalho do projeto): a gestão e o Coordenador (os dados do contratante, só a gestão). Veja [Editar as informações do projeto](/ajuda/projetos-editar).
- **Criar briefing** e editar o briefing: a gestão e o Coordenador, em qualquer projeto. O Colaborador lê.
- **Referências e eletros**: qualquer pessoa do escritório acrescenta, dentro ou fora da equipe do projeto; muda quem pôs, ou a gestão; **apaga só a gestão**. Os itens que o briefing cria seguem o briefing.
- **Atas**: cria a gestão, o Coordenador em qualquer projeto e o Colaborador na equipe; cada um muda a que escreveu; apaga só a gestão.

Os dados do contratante são os do cadastro do cliente: mudar aqui muda lá, e vice-versa.

> [!DICA]
> Cadastre a data de nascimento do contratante e dos integrantes: eles entram no cartão **Aniversários** do Dashboard, visível para a gestão.

> [!QUEM-PODE]
> Coordenador e Colaborador fora da equipe do projeto acrescentam referências e eletros (mudam só os que puseram; não apagam). O Coordenador edita o briefing e escreve atas em qualquer projeto; o Colaborador os lê, e só nos projetos que ele pode ler (os da equipe e os das tarefas dele).

## Perguntas comuns

**Onde está o telefone do cliente?** Na Ficha Técnica, em Contratante Principal. Ele também está em **Clientes**, no cadastro do cliente.

**O briefing não aparece aqui.** Ele foi criado sem vínculo com este projeto. Abra o briefing pela lista **Briefings** e confira o projeto dele.

**Posso ter dois contratantes?** O contratante principal é um; as outras pessoas entram como **Integrantes**, com a relação (cônjuge, sócio, filho…).
