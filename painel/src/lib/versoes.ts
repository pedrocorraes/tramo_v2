/*
 * O que mudou em cada versão do Tramo, em linguagem de quem usa. A lista vai junto com as telas: o que está aqui está
 * nesta versão. Ao terminar uma entrega, escreva nela ANTES de publicar: a versão mais nova fica em primeiro, e um `id`
 * novo acende o aviso "O que mudou" no menu de todos.
 */

export type TipoDeMudanca = 'novo' | 'melhoria' | 'correcao';
export type LugarDaMudanca = 'painel' | 'app' | 'servidor';

export interface Mudanca {
  tipo: TipoDeMudanca;
  lugar: LugarDaMudanca;
  titulo: string;
  texto: string;
  /** Tela do painel onde se vê a mudança. */
  para?: string;
}

export interface Versao {
  /** O número da versão: ano.mês.dia.sequencial. O sequencial recomeça em 1 a cada dia. É também o "#" do endereço. */
  id: string;
  resumo: string;
  mudancas: Mudanca[];
}

export const TIPOS: Record<TipoDeMudanca, { nome: string; tom: 'ok' | 'marca' | 'mudo' }> = {
  novo: { nome: 'Novo', tom: 'marca' },
  melhoria: { nome: 'Melhoria', tom: 'mudo' },
  correcao: { nome: 'Correção', tom: 'ok' },
};

export const LUGARES: { id: LugarDaMudanca; nome: string }[] = [
  { id: 'painel', nome: 'Painel administrativo' },
  { id: 'app', nome: 'App do escritório' },
  { id: 'servidor', nome: 'Servidor' },
];

export const VERSOES: Versao[] = [
  {
    id: '2027.01.01.5',
    resumo: 'Dashboard, comunicações e o detalhe do que cada escritório faz.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Dashboard', texto: 'A primeira tela do painel reúne os alertas de todas as áreas, cada um com o link de onde se resolve, e os números de tráfego, financeiro, monitor, backups e configurações pendentes.', para: '/' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Comunicações', texto: 'Tudo o que foi enviado e anotado para os escritórios, com quem respondeu. Filtros por período, origem, situação, canal, pessoa e texto.', para: '/comunicacoes' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Requisições de cada escritório', texto: 'Na ficha do escritório, a aba Requisições mostra quais partes do sistema ele usa, com consultas, gravações e erros.', para: '/consumo' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Registros por tipo', texto: 'Quantos projetos, tarefas, lançamentos financeiros e outros registros cada escritório tem, e quantos são dos últimos 30 dias.', para: '/consumo' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Páginas que não contam', texto: 'Em Uso do sistema, aba Páginas, o botão Não contar tira da lista as páginas que não interessam à análise. Dá para voltar atrás.', para: '/uso#paginas' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Listas de 10 em 10', texto: 'As listas do painel mostram 10 registros por vez, como em Últimas execuções do backup.', para: '/armazenamento#execucoes' },
    ],
  },
  {
    id: '2027.01.01.4',
    resumo: 'Explicação dos números do monitor e limpeza automática do Redis.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Como ler, no monitor', texto: 'As abas Desempenho e Redis ganharam o botão Como ler, que explica cada programa, coluna e gráfico.', para: '/monitor#desempenho' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Nomes dos programas', texto: 'Servidor VPS, FrontEnd VPS, Servidor SMTP, Registros para Auditoria, MailPit e Medidor de Desempenho, também nos alertas.', para: '/monitor#desempenho' },
      { tipo: 'correcao', lugar: 'servidor', titulo: 'Redis sem acúmulo', texto: 'Os registros de acessos vencidos agora saem sozinhos. Antes ficavam para sempre e, com o tempo, encheriam a memória.', para: '/monitor#redis' },
      { tipo: 'melhoria', lugar: 'servidor', titulo: 'Falta da senha das cópias', texto: 'Quando o backup não sai por falta da senha, a mensagem diz em que tela do TramoServices resolver.', para: '/armazenamento#backup' },
    ],
  },
  {
    id: '2027.01.01.3',
    resumo: 'Aviso de endereço errado no destino do backup.',
    mudancas: [
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Certificado de outro servidor', texto: 'Se o certificado do destino estiver em nome de outro servidor, a tela alerta antes de você confiar: pode ser o endereço digitado errado.', para: '/armazenamento#destinos' },
    ],
  },
  {
    id: '2027.01.01.2',
    resumo: 'O backup passa a aceitar FTP de hospedagens com certificado próprio.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Certificado próprio no FTP', texto: 'Se o servidor do destino usar certificado próprio, a tela o mostra e você confirma, como no FileZilla. Dali em diante, só ele é aceito.', para: '/armazenamento#destinos' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Porta de outro tipo de acesso', texto: 'O cadastro do destino avisa quando a porta é de FTP e o tipo é SFTP, ou o contrário, e troca com um clique.', para: '/armazenamento#destinos' },
    ],
  },
  {
    id: '2027.01.01.1',
    resumo: 'Desempenho dos programas à vista, backup sob comando e proteção contra quem insiste na senha.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Desempenho em tempo real', texto: 'Gráficos de processador, memória e disco do servidor e de cada programa. Continuam funcionando mesmo se o painel parar.', para: '/monitor#desempenho' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Redis', texto: 'Memória, comandos por segundo e histórico do Redis. Nenhum dado de cliente aparece.', para: '/monitor#redis' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Fazer o backup agora', texto: 'Cada tipo de dado tem o botão Fazer agora, com o andamento na própria linha.', para: '/armazenamento#backup' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Testar conexão do destino', texto: 'O destino do backup só é gravado depois de passar no teste.', para: '/armazenamento#destinos' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Bloqueio automático de endereço', texto: 'Quem insiste na senha errada do painel é bloqueado, e chega um aviso por e-mail. É possível liberar na tela.', para: '/monitor#situacao' },
      { tipo: 'novo', lugar: 'painel', titulo: 'E-mails para concluir a assinatura', texto: 'Em Falar, três modelos: oferecer ajuda, oferecer um cupom ou fazer uma pergunta, com a prévia ao lado.', para: '/uso' },
      { tipo: 'novo', lugar: 'painel', titulo: 'E-mails do pagamento e da nota', texto: 'O cliente recebe o link de pagamento da primeira cobrança e o aviso de nota fiscal emitida.', para: '/emails' },
      { tipo: 'novo', lugar: 'painel', titulo: 'O que mudou', texto: 'Esta tela, com as novidades de cada versão.' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Auditoria por período', texto: 'Filtro por data inicial e final, com atalhos para hoje, 7 dias e 30 dias.', para: '/auditoria' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Nota fiscal em reais', texto: 'O valor máximo por nota deixou de ser em centavos, e os textos explicam o que cada opção faz.', para: '/integracoes/nfse' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Uso e consumo sempre atuais', texto: 'As telas buscam os dados do app ao abrir, sem precisar clicar em Atualizar.', para: '/consumo' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Limite de disco para teste', texto: 'Na homologação, o alerta de disco aceita valores baixos, para testar o aviso.', para: '/monitor#configuracao' },
    ],
  },
  {
    id: '2026.12.31.1',
    resumo: 'Do pagamento ao pedido no Bling, com a nota fiscal à espera do seu comando.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Pedido no Bling ao pagar', texto: 'Na homologação, cada pagamento cria um pedido de teste no Bling.', para: '/assinaturas' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Nota fiscal sob comando', texto: 'Depois do pagamento, a nota espera a emissão: pelo painel, pelo Bling ou automática, se ligada nas configurações.', para: '/notas' },
      { tipo: 'correcao', lugar: 'painel', titulo: 'Nome do escritório nas cobranças', texto: 'Trocar o nome no app passa a valer também em Assinaturas e Cobranças.', para: '/cobrancas' },
      { tipo: 'novo', lugar: 'app', titulo: 'Link de pagamento na assinatura', texto: 'A tela da assinatura mostra o link de pagamento, com botão para copiar.' },
      { tipo: 'novo', lugar: 'app', titulo: 'Nome do escritório no cadastro', texto: 'Campo opcional ao criar a conta.' },
    ],
  },
  {
    id: '2026.12.30.1',
    resumo: 'Uso do sistema, monitor com alertas e confirmação em duas etapas.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Uso do sistema', texto: 'Quem está em teste, quem assinou, quem cancelou e até onde cada um foi na compra. Os contatos ficam registrados, com a resposta.', para: '/uso' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Consumo por escritório', texto: 'Espaço, registros, usuários e requisições de cada escritório.', para: '/consumo' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Monitor e alertas', texto: 'Confere os programas, o servidor, os acessos e as cobranças, e avisa por e-mail.', para: '/monitor' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Confirmação em duas etapas', texto: 'Além da senha, um código do celular para entrar no painel. Cada pessoa liga a sua no menu, no ícone de chave.', para: '/usuarios' },
      { tipo: 'correcao', lugar: 'painel', titulo: 'Auditoria toda em português', texto: 'Ações que apareciam com o nome técnico ganharam nome próprio, também no filtro.', para: '/auditoria' },
      { tipo: 'correcao', lugar: 'painel', titulo: 'Desconto do plano anual', texto: 'O painel e o app mostram o mesmo percentual.', para: '/planos' },
      { tipo: 'correcao', lugar: 'painel', titulo: 'Limite de entrada', texto: 'Só tentativa errada conta no limite. Entrar várias vezes com a senha certa não bloqueia mais.' },
      { tipo: 'novo', lugar: 'app', titulo: 'Consumo do plano', texto: 'O titular vê quanto já usou de cada item do plano, e o espaço disponível no teste grátis.' },
      { tipo: 'novo', lugar: 'app', titulo: 'Permissão de e-mails e novidades', texto: 'O cadastro pede a permissão para e-mails sobre o uso e oferece, à parte, receber novidades.' },
      { tipo: 'melhoria', lugar: 'app', titulo: 'Critérios da senha à vista', texto: 'O cadastro, a troca de senha e os convites mostram o que falta para a senha ser aceita.' },
    ],
  },
  {
    id: '2026.12.29.1',
    resumo: 'Planos, cobranças e notas em telas próprias, e o assistente de configuração.',
    mudancas: [
      { tipo: 'novo', lugar: 'painel', titulo: 'Assistente de configuração', texto: 'Passo a passo para deixar o painel pronto, com o que já está feito e o que falta.', para: '/assistente' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Cobranças e Notas fiscais', texto: 'Duas telas novas, e os passos do pagamento até a nota dentro de cada assinatura. Financeiro passou a se chamar Pendências financeiras.', para: '/cobrancas' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Transferir planos para a produção', texto: 'Leva planos e pacotes da homologação para a produção com um código de uso único.', para: '/planos' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Funções dos planos editáveis', texto: 'O nome e a descrição das funções podem ser alterados, com a indicação da rotina afetada.', para: '/planos#funcoes' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Condições de pagamento', texto: 'Liga e desliga cartão, Pix e boleto.', para: '/configuracoes#parcelamento' },
      { tipo: 'novo', lugar: 'painel', titulo: 'Armazenamento e backup', texto: 'Uma regra de backup para cada tipo de dado, e a escolha de onde ficam os arquivos dos clientes.', para: '/armazenamento' },
      { tipo: 'melhoria', lugar: 'painel', titulo: 'Faixa do ambiente e menu estreito', texto: 'O alto da tela diz se é homologação ou produção. As telas ganharam abas e menos rolagem.' },
      { tipo: 'novo', lugar: 'app', titulo: 'Comparação dos planos', texto: 'Os planos lado a lado, no mensal e no anual, com os limites de cada um.' },
      { tipo: 'melhoria', lugar: 'app', titulo: 'Renovação por link', texto: 'O cliente abre a página de pagamento sem senha e escolhe a forma de pagar.' },
      { tipo: 'novo', lugar: 'servidor', titulo: 'Programa travado reinicia sozinho', texto: 'Um vigia confere os programas, e cada um tem um teto de memória.' },
    ],
  },
];

const CHAVE = 'tramo-painel:versao-vista';

/** Há uma versão que esta pessoa ainda não abriu neste navegador? */
export function temVersaoNova(): boolean {
  try {
    return window.localStorage.getItem(CHAVE) !== VERSOES[0].id;
  } catch {
    return false; // navegador sem armazenamento: melhor não avisar do que avisar para sempre
  }
}

export function marcarVersaoVista(): void {
  try {
    window.localStorage.setItem(CHAVE, VERSOES[0].id);
  } catch {
    /* sem armazenamento, o aviso também não aparece */
  }
}

/** "2027.01.01.1" vira "01/01/2027". Sem Date, para o fuso não trocar o dia. */
export const dataDaVersao = (id: string): string => id.split('.').slice(0, 3).reverse().join('/');

/** A versão em texto corrido, para mandar por mensagem ou e-mail. */
export function versaoEmTexto(v: Versao): string {
  const linhas = [`Tramo, versão ${v.id} (${dataDaVersao(v.id)})`, v.resumo];
  for (const lugar of LUGARES) {
    const itens = v.mudancas.filter((m) => m.lugar === lugar.id);
    if (itens.length) linhas.push('', lugar.nome, ...itens.map((m) => `- ${m.titulo} (${TIPOS[m.tipo].nome.toLowerCase()}): ${m.texto}`));
  }
  return linhas.join('\n');
}
