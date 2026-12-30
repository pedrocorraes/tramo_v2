// "Como ler": o que significa cada coluna e cada número das telas de uso, e as regras de cada situação, para quem analisa.
// Os assuntos repetem as abas da tela; os números são os configurados agora. As regras são decididas no servidor
// (docs/METRICAS.md): coluna ou regra que mudar tem que mudar aqui.

import { useState, type ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import { getPrazosDeUso, type PrazosDeUso } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { ASSINATURA, INTERESSE, MOTIVO_DE_SAUDE, ORDEM_DE_PAROU, PAROU, SAUDE, SITUACAO } from '../lib/uso';
import { Aba, Abas, useAbas } from './Abas';
import { Chip } from './Chip';
import { Dialogo } from './Dialogo';
import { ErroTela, Esqueleto } from './Estados';

interface Parte {
  id: string;
  nome: string;
  conteudo: ReactNode;
}

interface Assunto {
  id: string;
  nome: string;
  partes: Parte[];
}

type Linha = [ReactNode, ReactNode];

function Tabela({ linhas, nota }: { linhas: Linha[]; nota?: ReactNode }) {
  return (
    <>
      <dl className="divide-y divide-ink-700">
        {linhas.map(([nome, texto], i) => (
          <div key={i} className="grid gap-x-4 gap-y-0.5 py-1.5 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-baseline">
            <dt className="text-sm font-medium text-paper-50">{nome}</dt>
            <dd className="text-sm text-paper-300">{texto}</dd>
          </div>
        ))}
      </dl>
      {nota && <p className="mt-2 text-[13px] text-paper-500">{nota}</p>}
    </>
  );
}

const selo = (x: { texto: string; tom: 'ok' | 'aviso' | 'marca' | 'mudo' }) => <Chip tom={x.tom}>{x.texto}</Chip>;

const colunas = (linhas: Linha[], nota?: ReactNode): Parte => ({ id: 'colunas', nome: 'Colunas', conteudo: <Tabela linhas={linhas} nota={nota} /> });

/** As regras das colunas que têm níveis, usadas em mais de um assunto. */
function regras(p: PrazosDeUso) {
  const folgas = p.offday_weight_percent === 0 ? 'Fim de semana e feriado não contam como parado.' : `Fim de semana e feriado valem ${p.offday_weight_percent}% de um dia útil.`;
  const interesse: Parte = {
    id: 'interesse',
    nome: 'Interesse',
    conteudo: (
      <Tabela
        linhas={[
          [selo(INTERESSE.hot), 'Criou um projeto e usou em 3 dias ou mais nos últimos 7 (em semana com feriado, menos dias bastam). Ou abriu a tela de planos ou de assinatura, mesmo uma vez só.'],
          [selo(INTERESSE.cold), `Nunca usou, ou está há ${p.inactive_days} dias ou mais sem usar.`],
          [selo(INTERESSE.warm), 'Todos os outros.'],
        ]}
        nota={`Vale só para quem está em teste. ${folgas} Dos cinco primeiros passos, só o projeto pesa aqui.`}
      />
    ),
  };
  const assinatura: Parte = {
    id: 'assinatura',
    nome: 'Assinatura',
    conteudo: (
      <Tabela
        linhas={[
          [selo(ASSINATURA.unpaid), 'Contratou e o pagamento não foi confirmado.'],
          [selo(ASSINATURA.started), 'Na tela de assinatura, escolheu plano, ciclo ou forma de pagar, aplicou cupom ou aceitou os termos.'],
          [selo(ASSINATURA.analyzed), `Ficou mais de ${p.glance_seconds} s na tela de assinatura, sem escolher nada.`],
          [selo(ASSINATURA.glanced), `Ficou até ${p.glance_seconds} s.`],
          [selo(ASSINATURA.plans), 'Abriu a tela de planos, sem registro na tela de assinatura.'],
          [<span className="font-normal text-paper-500">não abriu</span>, 'Nada disso.'],
        ]}
        nota="Vale o nível mais adiantado. O tempo mostrado é o da visita mais longa, contado com a tela à vista. Só o Titular abre a assinatura."
      />
    ),
  };
  const parou: Parte = {
    id: 'parou',
    nome: 'Onde parou',
    conteudo: (
      <>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-paper-100">
          {ORDEM_DE_PAROU.filter((k): k is Exclude<typeof k, ''> => k !== '').map((k) => (
            <li key={k}>{PAROU[k]}</li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-paper-500">Cada escritório aparece no primeiro item da lista que se aplica a ele: a ordem vai de quem chegou mais perto de assinar ao mais distante.</p>
      </>
    ),
  };
  const saude: Parte = {
    id: 'saude',
    nome: 'Saúde',
    conteudo: (
      <Tabela
        linhas={[
          [selo(SAUDE.risk), `Sem acesso há ${p.risk_days} dias ou mais, pagamento em atraso ou cancelamento pedido.`],
          [selo(SAUDE.attention), 'Uso caiu mais da metade em 30 dias, 80% do espaço ou dos usuários (planos com 5 ou mais), ou renovação em 7 dias sem pagamento.'],
          [selo(SAUDE.healthy), 'Nenhum dos casos acima.'],
        ]}
        nota={`Vale só para assinantes. ${folgas}`}
      />
    ),
  };
  const situacoes: Parte = {
    id: 'situacoes',
    nome: 'Situações',
    conteudo: (
      <Tabela
        linhas={[
          [selo(SITUACAO.waiting), 'E-mail enviado, ou anotado como Enviado, sem resposta registrada.'],
          [selo(SITUACAO.answered), 'Respondeu, sem dizer se tem interesse.'],
          [selo(SITUACAO.interested), 'Respondeu que tem interesse.'],
          [selo(SITUACAO.not_interested), 'Respondeu que não tem interesse.'],
          [selo(SITUACAO.no_answer), 'Não atendeu, ou foi registrado que não respondeu.'],
        ]}
        nota="O sistema não lê a caixa de e-mail nem o telefone: quem recebe a resposta é que a registra, em Registrar resposta."
      />
    ),
  };
  return { folgas, interesse, assinatura, parou, saude, situacoes };
}

const passos = 'criar um projeto, cadastrar um cliente, criar uma tarefa, convidar alguém e lançar algo no financeiro';
const diasDeUso = 'Em quantos dias diferentes alguém abriu uma tela ou gravou algo. Conta desde que a medição começou.';
const ultimoUso = 'A última vez que alguém do escritório entrou ou usou o sistema. "nunca": ninguém entrou.';

const colunasDeContato: Linha[] = [
  ['Escritório', 'O nome e, embaixo, a fase em que está hoje.'],
  ['Selo colorido', 'A situação da resposta: veja Situações.'],
  ['Canal e assunto', 'E-mail, telefone ou outro, e o texto que foi enviado.'],
  ['Data e "por"', 'Quando foi feito e quem registrou.'],
  ['Falar de novo em', 'A data marcada para voltar a procurar.'],
  ['Recado enviado', 'O que foi escrito dentro do e-mail ao cliente.'],
  ['Observação', 'Anotação interna; o cliente não vê.'],
  ['Resposta', 'A linha com a barra verde: o que respondeu, em que dia e quem registrou.'],
];

/** Os assuntos da tela "Uso do sistema", na ordem das abas dela. */
function daTelaDeUso(p: PrazosDeUso): Assunto[] {
  const r = regras(p);
  const escritorio: Linha = ['Escritório', 'O nome (clique para abrir a ficha) e, embaixo, o Titular e o último contato.'];
  return [
    {
      id: 'visao',
      nome: 'Visão geral',
      partes: [
        {
          id: 'indicadores',
          nome: 'Indicadores',
          conteudo: (
            <Tabela
              linhas={[
                ['Em teste', 'Escritórios dentro dos dias de teste. Embaixo, quantos acabam em 7 dias.'],
                ['Conversão', 'Dos testes que acabaram no período, quantos pagaram.'],
                ['Assinantes', `Quantos assinam hoje. "Ativos" são os que usaram há menos de ${p.inactive_days} dias.`],
                ['Receita em risco', 'Quanto pagam por mês, somados, os assinantes em Risco.'],
                ['Falar hoje', 'Contatos marcados para hoje ou atrasados.'],
                ['Acessos no período', 'Visitas ao sistema. Depois de 30 minutos parado, conta outra.'],
                ['Procurados', 'Escritórios que receberam contato no período e quantos voltaram a usar em até 7 dias.'],
              ]}
              nota="O período se escolhe no alto da tela."
            />
          ),
        },
        {
          id: 'funil',
          nome: 'Onde desistem',
          conteudo: (
            <Tabela
              linhas={[
                ['Abriu o cadastro', 'Navegadores sem conta que abriram a tela de cadastro; cada um conta uma vez.'],
                ['Criou a conta', 'Cadastros feitos.'],
                ['Confirmou o e-mail', 'Clicou no link de confirmação.'],
                ['Usou o sistema', 'Entrou ou fez algo pelo menos uma vez.'],
                ['Criou o 1º projeto', 'Tem pelo menos um projeto.'],
                ['Convidou a equipe', 'Tem mais de uma pessoa.'],
                ['Viu os planos', 'Abriu a tela de planos ou de assinatura.'],
                ['Assinou', 'Pagou pelo menos uma vez.'],
              ]}
              nota="Conta os cadastros feitos no período e quantos deles chegaram a cada passo."
            />
          ),
        },
      ],
    },
    {
      id: 'teste',
      nome: 'Em teste',
      partes: [
        colunas([
          escritorio,
          ['Termina em', 'Quantos dias faltam para o teste acabar. A lista começa por quem termina antes.'],
          ['Último uso', ultimoUso],
          ['Dias de uso', diasDeUso],
          ['Passos', `Quantos dos 5 primeiros passos já fez: ${passos}.`],
          ['Interesse', 'Quente, Frio ou Morno: veja Interesse, acima.'],
          ['Assinatura', 'Até onde foi na assinatura, com o tempo da visita mais longa: veja Assinatura, acima.'],
        ]),
        r.interesse,
        r.assinatura,
      ],
    },
    {
      id: 'nao-converteu',
      nome: 'Não converteu',
      partes: [
        colunas(
          [
            escritorio,
            ['Parou em', 'O ponto em que ficou: veja Onde parou, acima.'],
            ['Venceu há', 'Há quantos dias o teste acabou; "hoje" se acabou hoje. "no prazo": os dias não acabaram, mas o e-mail não foi confirmado em 48 horas.'],
            ['Dias de uso', diasDeUso],
            ['Assinatura', 'Até onde foi na assinatura: veja Assinatura, acima.'],
          ],
          'Os botões acima da lista filtram por onde parou.',
        ),
        r.parou,
        r.assinatura,
      ],
    },
    {
      id: 'assinantes',
      nome: 'Assinantes',
      partes: [
        colunas(
          [
            ['Escritório', 'O nome (clique para abrir a ficha) e, embaixo, o plano e o último contato.'],
            ['Último uso', ultimoUso],
            ['Uso no mês', 'Quanto mudou a média de acessos por dia útil: últimos 30 dias contra os 30 anteriores. -50% é metade; "—" é sem base para comparar.'],
            ['Saúde', 'Risco, Atenção ou Saudável: veja Saúde, acima.'],
            ['Motivo', `O que pôs em Risco ou Atenção: ${Object.values(MOTIVO_DE_SAUDE).join(', ')}.`],
          ],
          '"Continuam assinando depois de", no alto: dos que pagaram a primeira vez há 1, 3, 6 ou 12 meses, quantos seguiam assinando depois desse tempo.',
        ),
        r.saude,
      ],
    },
    {
      id: 'cancelados',
      nome: 'Cancelamentos',
      partes: [
        colunas(
          [
            ['Escritório', 'O nome (clique para abrir a ficha).'],
            ['Quando', 'O dia em que a assinatura acabou; se ainda vai acabar, o dia do pedido.'],
            ['Como', 'Cancelou, desistiu nos primeiros dias ou parou por falta de pagamento.'],
            ['Motivo informado', 'O que o cliente marcou ao cancelar, com o que escreveu. "não informado" quando não respondeu.'],
          ],
          'Mostra os cancelamentos do período escolhido no alto.',
        ),
      ],
    },
    { id: 'contatos', nome: 'Contatos', partes: [colunas(colunasDeContato, 'Filtros: Aguardando resposta, Responderam, Sem resposta e quem registrou.'), r.situacoes] },
    {
      id: 'novidades',
      nome: 'Novidades',
      partes: [
        colunas(
          [
            ['Pessoa', 'O Titular e, embaixo, o escritório.'],
            ['E-mail', 'Para onde enviar as novidades.'],
            ['Situação', 'A fase do escritório: em teste, assinante, não converteu ou cancelado.'],
            ['Aceitou em', 'O dia em que marcou "Quero receber novidades" no cadastro.'],
            ['Tirar da lista', 'Para só as novidades; os e-mails sobre a conta continuam.'],
          ],
          'Entra quem marcou a caixinha, confirmou o e-mail e não pediu para parar.',
        ),
      ],
    },
    {
      id: 'paginas',
      nome: 'Páginas',
      partes: [
        colunas(
          [
            ['Página', 'A tela do app e o endereço dela.'],
            ['Aberturas', 'Quantas vezes foi aberta no período.'],
            ['Escritórios', 'Quantos escritórios diferentes a abriram.'],
            ['Em teste', 'Aberturas feitas por quem está em teste.'],
            ['Não converteu', 'Aberturas de quem não converteu.'],
            ['Assinantes', 'Aberturas de assinantes.'],
          ],
          'A fase é a de hoje, mesmo que a tela tenha sido aberta antes.',
        ),
      ],
    },
  ];
}

/** Os assuntos da ficha de um escritório: o resumo do alto e as abas dela. */
function daFicha(p: PrazosDeUso): Assunto[] {
  const r = regras(p);
  return [
    {
      id: 'resumo',
      nome: 'Resumo',
      partes: [
        {
          id: 'campos',
          nome: 'Campos',
          conteudo: (
            <Tabela
              linhas={[
                ['Cadastro', 'O dia em que a conta foi criada.'],
                ['Último uso', ultimoUso],
                ['Dias de uso', diasDeUso],
                ['Primeiros passos', `Quantos dos 5 já fez: ${passos}.`],
                ['Plano', 'O plano em uso; no teste, o plano do teste.'],
                ['Teste, Parou em, Atenção a', 'Muda com a fase: quando o teste acaba, onde parou ou o que pede atenção no assinante.'],
                ['Assinatura', 'Antes de assinar: até onde foi, quantas visitas e a mais longa.'],
              ]}
            />
          ),
        },
        r.interesse,
        r.assinatura,
        r.saude,
      ],
    },
    {
      id: 'uso',
      nome: 'Uso',
      partes: [
        colunas(
          [
            ['Acessos por dia', 'Visitas ao sistema. Depois de 30 minutos parado, conta outra.'],
            ['Requisições por dia', 'Chamadas que o app fez ao servidor: mede o volume de trabalho, não o número de pessoas.'],
            ['Faixas ao fundo', 'Fins de semana e feriados: queda nesses dias é esperada.'],
            ['Telas mais abertas', 'Quantas vezes cada tela foi aberta nos últimos 30 dias.'],
            ['Erros', 'Na tabela: falhas do servidor naquele dia.'],
          ],
          'Passe o mouse sobre uma barra para ver o dia.',
        ),
      ],
    },
    {
      id: 'dados',
      nome: 'Dados e espaço',
      partes: [
        colunas([
          ['Projetos, Clientes, Tarefas', 'Quantos estão guardados.'],
          ['Lançamentos', 'Lançamentos do financeiro.'],
          ['Arquivos', 'Quantos arquivos foram enviados.'],
          ['Pessoas na equipe', 'Todas as contas do escritório, inclusive as desativadas.'],
          ['Usuários', 'Contas ativas e o limite do plano.'],
          ['Usaram na semana', 'Contas ativas que entraram ou usaram nos últimos 7 dias.'],
          ['Erros em 30 dias', 'Falhas do servidor, de quantas requisições.'],
          ['Armazenamento', `Espaço dos arquivos, por tipo. "Perto do limite" a partir de 80%; o envio para acima do limite mais ${p.storage_margin_percent}%.`],
        ]),
      ],
    },
    { id: 'contatos', nome: 'Contatos', partes: [colunas(colunasDeContato.slice(1)), r.situacoes] },
  ];
}

function PartesDoAssunto({ a }: { a: Assunto }) {
  const [parte, setParte] = useAbas(a.partes.map((x) => x.id), { noEndereco: false });
  if (a.partes.length === 1) return <>{a.partes[0].conteudo}</>;
  return (
    <>
      <Abas rotulo={a.nome} atual={parte} aoEscolher={setParte} itens={a.partes.map((x) => ({ id: x.id, nome: x.nome }))} />
      {a.partes.map((x) => (
        <Aba key={x.id} ativa={parte === x.id} className="mt-2">
          {x.conteudo}
        </Aba>
      ))}
    </>
  );
}

function Texto({ assuntos, inicial }: { assuntos: Assunto[]; inicial: string }) {
  const [id, setId] = useState(inicial);
  const atual = assuntos.find((a) => a.id === id) ?? assuntos[0];
  return (
    <div className="grid gap-x-5 gap-y-3 sm:grid-cols-[160px_minmax(0,1fr)]">
      <nav aria-label="Assuntos" className="flex flex-wrap gap-1 sm:flex-col sm:flex-nowrap sm:border-r sm:border-ink-700 sm:pr-3">
        {assuntos.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-current={a.id === atual.id ? 'page' : undefined}
            onClick={() => setId(a.id)}
            className={`rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${a.id === atual.id ? 'bg-ink-800 text-paper-50' : 'text-paper-500 hover:text-paper-100'}`}
          >
            {a.nome}
          </button>
        ))}
      </nav>
      {/* altura mínima: a janela não muda de tamanho a cada assunto */}
      <div className="min-w-0 sm:min-h-[420px]">
        <PartesDoAssunto key={atual.id} a={atual} />
      </div>
    </div>
  );
}

function Conteudo({ tela, inicial }: { tela: 'uso' | 'ficha'; inicial: string }) {
  const { data, error, recarregar } = useAsync((s) => getPrazosDeUso(s), 'regras');
  if (error && !data) return <ErroTela erro={error} aoTentar={recarregar} />;
  if (!data) return <Esqueleto className="h-64 w-full" />;
  return <Texto assuntos={tela === 'uso' ? daTelaDeUso(data) : daFicha(data)} inicial={inicial} />;
}

/** O botão "Como ler" e a janela, aberta no assunto da aba em que se está. */
export function ComoLer({ tela = 'uso', inicial }: { tela?: 'uso' | 'ficha'; inicial: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="botao-discreto !py-2">
        <CircleHelp aria-hidden className="h-4 w-4" /> Como ler
      </button>
      <Dialogo aberto={aberto} aoFechar={() => setAberto(false)} titulo="O que cada coluna e situação significam" largo>
        <Conteudo tela={tela} inicial={inicial} />
      </Dialogo>
    </>
  );
}
