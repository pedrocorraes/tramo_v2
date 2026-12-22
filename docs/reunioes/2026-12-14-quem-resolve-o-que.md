# Reunião Tramo: quem resolve o quê

14/12/2026 · Ralph Alves

Cópia do [documento online](https://claude.ai/artifact/UD5ZXWbPawTyNMqyq2drYq) feita em 14/12/2026. O que mudar lá não atualiza este arquivo.

## Quem cuida de quê

A reunião termina quando cada pessoa tiver a própria lista, com data, e as decisões da pauta tiverem resposta.

| Pessoa | Cuida de | Primeira entrega | Espera por |
| --- | --- | --- | --- |
| Pedro | Administrativo: contas, cadastros, contador, advogado e respostas de produto | Respostas da pauta e contas de teste do Mercado Pago | Nada |
| Yann | Front-end: telas do administrativo (planos e cobrança) e correções no app | Teste das telas na homologação | Acesso ao código; depois, a API do administrativo no ar |
| Ralph | API, banco e servidor | API do administrativo (tramo-admin) na homologação | O ok para começar |

## Onde estamos

A versão final da V1 já está na homologação da V2. Falta testar as telas à mão e começar o módulo administrativo (planos e cobrança).

| Frente | Situação |
| --- | --- |
| Versão final da V1 | Publicada na homologação. Banco e rotas passaram nos testes automáticos no computador de desenvolvimento; as telas não foram testadas à mão |
| Homologação | No ar em [homolog.saascontrol.api.br](https://homolog.saascontrol.api.br). Os e-mails não saem de verdade: ficam na [caixa de teste](https://homolog.saascontrol.api.br/mailpit/), com senha |
| Módulo administrativo | Regras e plano escritos, com as respostas do Pedro. Nenhum código ainda |
| Mercado Pago e Bling | Nenhuma credencial entregue ainda |
| Código da V2 | Sem nenhum commit: existe só no computador do Ralph |
| Framework usado para compilar | O ajuste necessário não está no GitHub: só o computador do Ralph compila |
| Repositório pedrocorraes/tramo\_v2 | Responde, mas está vazio |

## Pauta: decisões da reunião

As três primeiras destravam o trabalho; as demais podem ser adiadas sem parar ninguém. A sugestão é minha, para servir de ponto de partida.

| # | Decisão | Quem responde | Sugestão | Situação |
| --- | --- | --- | --- | --- |
| 1 | Podemos começar a construir o administrativo? | Pedro | Sim, começando pelo que não usa dinheiro real: login, planos, preços e regras | Aberta |
| 2 | Onde fica o código e quem tem acesso? | Pedro e Ralph | Ralph faz o primeiro envio ao GitHub; Pedro dá acesso a Yann | Aberta |
| 3 | As telas do administrativo ficam num projeto próprio ou dentro do app atual? | Yann e Ralph | Projeto próprio, com React e Vite como o app, publicado em /admin/ | Aberta |
| 4 | Aviso de aumento de preço: 30 ou 90 dias? | Pedro | 30 dias com lembretes. Com 90, quem paga por mês fica até 3 meses a mais no preço antigo, e um anual perto de vencer fica mais um ano | Aberta |
| 5 | Quem já assina pode continuar na versão antiga do plano? | Pedro | Não: todos chegam ao preço novo na renovação | Aberta |
| 6 | Endereço (domínio) e servidor de produção | Pedro e Ralph | Escolher o domínio agora; contratar o servidor quando os testes fecharem | Aberta |
| 7 | Colaborador consegue ler tarefas de projetos que não abre; o Coordenador não tem essa restrição. Fecha? | Pedro | Fechar | Aberta |
| 8 | Telefone, nascimento e valor da hora ficam visíveis para todo o escritório? | Pedro | Só a gestão vê | Aberta |
| 9 | Cadastro aberto ou só com convite? | Pedro | Aberto, com os 30 dias de teste | Aberta |

## Testes de hoje na homologação

São 40 testes no [roteiro](https://claude.ai/artifact/NHDSqNj33MUwLncyEAeP8k), 14 deles novos. Se o tempo faltar, façam primeiro os novos.

Antes de começar:

1. Ralph passa a senha da [caixa de e-mails de teste](https://homolog.saascontrol.api.br/mailpit/), por fora deste documento, e compartilha o roteiro com permissão de Contribuidor.
2. Cada pessoa cria um escritório próprio, chamado TESTE mais o nome, e confirma o cadastro pela caixa de e-mails. Assim um teste não atrapalha o outro.
3. Os convites podem ir para endereços inventados, porque tudo cai na caixa de teste. O escritório novo tem 30 dias no plano Premium, com até 10 usuários.

| Quem | Testes do roteiro | Novos entre eles | Foco |
| --- | --- | --- | --- |
| Pedro (11) | E3, E4, E5, E8, F1 a F6, P4 | E3, E4, E5, E8, F3, F4, P4 | Sócios, Financeiro e propostas: conferir a regra contra o Tramo atual |
| Yann (15) | A1 a A3, E1, E2, E9, B1 a B4, G1, G2, H1 a H3 | E9, B2, B3, B4, H3 | Telas no computador e no celular: acesso, convites, briefing, portal e ajuda |
| Ralph (14) | E6, E7, E10, E11, P1 a P3, P5 a P7, T1 a T4 | E10, E11 | Equipe, projetos, tarefas e horas, acompanhando o painel de auditoria |

O E5 (transferir a titularidade) fica por último, porque troca o papel de quem testa.

Dois testes que não estão no roteiro:

- [ ] Pedro: lançar uma despesa escolhendo um fornecedor novo e outra com um já cadastrado. Esse caso dava erro, foi corrigido e falta o reteste.
- [ ] Yann e Ralph: colar o endereço de um projeto do escritório da outra pessoa. Não pode abrir.

Nos próximos dias, as telas que ainda não foram testadas à mão:

- Pedro: Cotações, atas dos setores, valor/hora, roteiro de obra, o Financeiro novo e as tarefas de proposta perdida.
- Yann: Meu Kanban, telas de horas, exclusões com aviso de impacto, eletros com várias fotos, briefing no portal e o app instalado no celular.

## Pedro: parte administrativa

O Pedro cuida do que depende de CNPJ, contrato, dinheiro e decisão de produto. Senha e token não vão por chat nem e-mail: vão para um cofre de senhas.

### Hoje

- [ ] Responder a pauta acima.
- [ ] Escolher o cofre de senhas e convidar Ralph.
- [ ] Dar acesso ao GitHub para Yann e conferir o repositório: a versão enviada não aparece lá.
- [ ] Fazer os testes da sua linha.

### Em seguida

- [ ] Mercado Pago, contas de teste:
  1. Em [mercadopago.com.br/developers](https://www.mercadopago.com.br/developers/panel/app), com a conta da empresa, criar a aplicação "Tramo assinaturas".
  2. Em Contas de teste, criar um vendedor e um comprador, do Brasil.
  3. Entrar como o vendedor de teste, criar uma aplicação, ativar as credenciais de produção e guardar o Access Token no cofre.
- [ ] Cadastrar a chave Pix na conta real da empresa no Mercado Pago.
- [ ] Perguntar ao suporte do Bling: "Existe ambiente de homologação de NFS-e pela API v3? Qual plano libera a API e a NFS-e? Nosso município emite pelo provedor municipal ou pelo Ambiente Nacional? Quais escopos o aplicativo precisa para contatos e NFS-e?"
- [ ] Perguntar ao contador: código do serviço e alíquota de ISS; no plano anual, uma nota ou uma por mês; multa e juros entram na nota; até quando dá para cancelar.
- [ ] Conferir o certificado digital A1 (e-CNPJ) e a inscrição municipal.

### Antes de vender

- [ ] Advogado: parecer e texto final dos termos e da privacidade. As perguntas e as minutas estão prontas com Ralph.
- [ ] Registrar o domínio de produção e contratar o servidor.
- [ ] Contratar o envio de e-mail de verdade. A configuração técnica fica com Ralph.
- [ ] Definir quem dá o suporte e roda o roteiro a cada versão.

## Yann: front-end

Yann faz as telas do administrativo, que conversam com a API nova, e corrige o que os testes acharem no app. Antes de a API estar no ar, dá para desenhar as telas.

### Hoje

- [ ] Fazer os testes da sua linha. Em tela com defeito, guardar o print e o erro do console do navegador.
- [ ] Combinar com Ralph como rodar o app: com a API no próprio computador ou contra a homologação.
- [ ] Informar o endereço do ambiente de desenvolvimento (por exemplo, http://localhost:5173), para a API liberar.

### Em seguida

- [ ] Desenhar as telas que a API vai atender primeiro: entrar; funções do sistema; planos e versões (rascunho, publicar, retirar); preços e parcelamento; configurações (multa, juros, dias de aviso); dados da empresa; simulador de cálculo.
- [ ] Ligar as telas à API quando ela estiver na homologação, usando o Swagger (a página que lista e testa as rotas).
- [ ] Depois: telas de assinantes, faturas e ligação com Mercado Pago e Bling.

### Correções já conhecidas no app

- [ ] Os links dos termos no cadastro e no convite não abrem nada. Depende do texto do advogado; o registro do aceite é com Ralph.
- [ ] Pedido sem tempo limite: quando trava, a tela espera até 2 minutos.
- [ ] Depois de uma falha de rede, a pessoa pode ser desconectada (corrigir junto com Ralph).
- [ ] A conferência da Central de Ajuda acusa 19 erros por um arquivo que não veio da V1.

## Ralph: API, banco e servidor

Ralph entrega a API do administrativo na homologação primeiro, porque é o que Yann precisa para trabalhar.

### Hoje

- [ ] Liberar os testes: conferir a homologação, passar a senha da caixa de e-mails e compartilhar o roteiro.
- [ ] Fazer os testes da sua linha.
- [ ] Fazer o primeiro commit e enviar o código ao GitHub.
- [ ] Publicar no GitHub o ajuste do Framework.
- [ ] Enviar ao Pedro as respostas das 5 confirmações sobre o banco da V1.

### Em seguida

- [ ] Registrar nas regras de cobrança as decisões da reunião.
- [ ] API do administrativo: login e Swagger na homologação; depois planos, preços, regras e cálculos; criar o usuário de Yann.
- [ ] Corrigir o que os testes acharem.
- [ ] Assinaturas e faturas com Mercado Pago e Bling simulados.
- [ ] Ligar ao Tramo: botão Assinar, licença e limites de cada plano.
- [ ] Testar o Mercado Pago de verdade em modo de teste e a nota pelo Bling (precisa das contas do Pedro).

### Antes de vender

- [ ] Segurança: cifrar CPF, CNPJ e telefone; corrigir a sessão que cai com dois pedidos ao mesmo tempo.
- [ ] Servidor: certificado, e-mail real, cópia de segurança fora do servidor e um teste de restauração.
- [ ] Trazer os dados reais do sistema atual e conferir com Pedro.
- [ ] Criar a coleta das respostas de "Este artigo foi útil?".

## Ordem e dependências

| Momento | Pedro | Ralph | Yann |
| --- | --- | --- | --- |
| Hoje | Responde a pauta, dá o ok e o acesso ao GitHub | Testa e envia o código ao GitHub | Testa as telas, no computador e no celular |
| Em seguida | Cria contas de teste no Mercado Pago e consulta o Bling | API com login, planos e regras, na homologação | Desenha as telas do administrativo |
| Depois | Contador, certificado e inscrição municipal | Cobrança simulada, depois em teste, e nota fiscal | Liga as telas à API |
| Antes de vender | Advogado, domínio, servidor e e-mail | Segurança e dados reais | Botão Assinar e links dos termos |

O que depende de quê:

- a API de Ralph só começa com o ok do Pedro;
- Yann desenha as telas depois que Ralph envia o código;
- Yann liga as telas depois que a API está na homologação;
- a cobrança e a nota dependem das contas de teste, do contador e do certificado, que são do Pedro.

As datas ficam para a reunião.

## Como registrar problemas e fechar a reunião

Marque Falhou no roteiro e anote o bastante para o problema ser corrigido sem nova conversa:

- a tela e o papel de quem testava;
- o que fez, o que esperava e o que aconteceu;
- a hora e o código do erro, se a tela mostrar;
- um print.

Erro em dinheiro, acesso a dado de outra pessoa ou sistema que não abre: avisar Ralph na hora.

Antes de sair da reunião:

- [ ] Cada decisão da pauta marcada como Decidida ou Adiada.
- [ ] Uma data para cada lista.
- [ ] Cofre de senhas escolhido.
- [ ] Próxima reunião marcada, para rever testes e pendências.
