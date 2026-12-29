import { Link } from 'react-router-dom';
import { billingStatus, getIntegration } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { BotaoCopiar } from '../components/BotaoCopiar';
import { Aba, Abas, useAbas } from '../components/Abas';

/*
 * Roteiro dos testes de pagamento com o Mercado Pago de TESTE (homologacao). Os dados vem do que funcionou no primeiro teste
 * de verdade (21/12/2026) e da documentacao do Mercado Pago. O e-mail e o codigo do comprador de teste sao lidos das
 * Integracoes, para o roteiro nao ficar velho quando a conta de teste mudar.
 */

type Cartao = { bandeira: string; numero: string; codigo: string; oferece: string };
const CARTOES: Cartao[] = [
  { bandeira: 'Visa', numero: '4235 6477 2802 5682', codigo: '123', oferece: 'Só à vista. Use para os testes de 1 parcela.' },
  { bandeira: 'American Express', numero: '3753 651535 56885', codigo: '1234', oferece: 'De 1x a 18x, com juros pagos pelo comprador (12x: +22,11%). Use para testar parcelado.' },
  { bandeira: 'Mastercard', numero: '5031 4332 1540 6351', codigo: '123', oferece: 'Não é reconhecido nesta conta de teste ("A transação não aceita este meio de pagamento").' },
];

const TITULARES: { nome: string; mp: string; tramo: string }[] = [
  { nome: 'APRO', mp: 'Aprovado', tramo: 'Depois de "Conferir pagamento": cobrança paga, assinatura ativa, nota emitida pelo valor pago.' },
  { nome: 'CONT', mp: 'Pendente', tramo: 'Cobrança continua em aberto ("o Mercado Pago ainda não aprovou").' },
  { nome: 'OTHE', mp: 'Recusado (erro geral)', tramo: 'Cobrança continua em aberto; o mesmo link serve para tentar de novo.' },
  { nome: 'CALL', mp: 'Recusado: o cartão pede autorização', tramo: 'Cobrança continua em aberto.' },
  { nome: 'FUND', mp: 'Recusado: saldo insuficiente', tramo: 'Cobrança continua em aberto.' },
  { nome: 'SECU', mp: 'Recusado: código de segurança inválido', tramo: 'Cobrança continua em aberto.' },
  { nome: 'EXPI', mp: 'Recusado: problema na validade', tramo: 'Cobrança continua em aberto.' },
  { nome: 'FORM', mp: 'Recusado: erro no formulário', tramo: 'Cobrança continua em aberto.' },
];

const BOLETO: { campo: string; valor: string }[] = [
  { campo: 'Documento (CPF)', valor: '12345678909' },
  { campo: 'Nome e sobrenome', valor: 'Test Test' },
  { campo: 'CEP', valor: '01310-200' },
  { campo: 'Estado', valor: 'São Paulo' },
  { campo: 'Cidade', valor: 'São Paulo' },
  { campo: 'Bairro', valor: 'Bela Vista' },
  { campo: 'Rua/Avenida', valor: 'Avenida Paulista' },
  { campo: 'Número', valor: '1000' },
];

const CENARIOS: { cenario: string; como: string; esperado: string }[] = [
  { cenario: 'Mensal no cartão', como: 'Visa, titular APRO', esperado: 'Paga pelo valor do plano; assinatura ativa.' },
  { cenario: 'Anual à vista', como: 'Visa, titular APRO', esperado: 'Paga pelo valor do plano.' },
  {
    cenario: 'Anual parcelado',
    como: 'Parcelas escolhidas na assinatura de teste (precisa de regra de parcelamento); Amex, titular APRO, as mesmas parcelas no Mercado Pago',
    esperado: 'Pago = plano + juros (ex.: R$ 801 em 12x = R$ 978,10); os juros aparecem como taxa do parcelamento; a nota sai pelo valor pago.',
  },
  { cenario: 'Cartão recusado', como: 'Qualquer cartão, titular OTHE', esperado: 'Cobrança continua em aberto.' },
  { cenario: 'Pix', como: 'Entrar com o comprador de teste (aba Pix); o Pix não aparece no teste, pague com o saldo da conta', esperado: 'Paga.' },
  { cenario: 'Boleto', como: 'Preencher os dados (aba Boleto) e gerar', esperado: 'Boleto gerado; no teste não dá para pagar: cobrança continua em aberto.' },
  { cenario: 'Cupom', como: 'Criar um cupom em Cupons e digitar o código na assinatura de teste; pagar como nos outros', esperado: 'A cobrança e o link já saem com o desconto; a nota sai pelo valor pago; o cupom mostra o uso.' },
  { cenario: 'Troca de credencial', como: 'Trocar o Access Token em Integrações', esperado: 'O link antigo some da cobrança; "Gerar link" cria um novo com a credencial atual.' },
];

const ABAS = [
  { id: 'passos', nome: 'Passo a passo' },
  { id: 'cartoes', nome: 'Cartões' },
  { id: 'titular', nome: 'Nome do titular' },
  { id: 'pix', nome: 'Pix' },
  { id: 'boleto', nome: 'Boleto' },
  { id: 'cenarios', nome: 'Cenários' },
] as const;
type IdDeAba = (typeof ABAS)[number]['id'];

function Secao({ ativa, titulo, texto, children }: { ativa: boolean; titulo: string; texto?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Aba ativa={ativa} className="mt-4">
      <h2 className="sr-only">{titulo}</h2>
      {texto && <p className="mb-4 max-w-3xl text-paper-300">{texto}</p>}
      {children}
    </Aba>
  );
}

function Valor({ texto, rotulo }: { texto: string; rotulo: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="num text-paper-50">{texto}</span>
      <BotaoCopiar texto={texto.replace(/\s/g, '')} rotulo={rotulo} />
    </span>
  );
}

const th = 'px-4 py-3 text-left font-normal rotulo';
const td = 'px-4 py-2.5 align-top';

export default function TestGuide() {
  useTitulo('Roteiro de testes');
  const dados = useAsync(async (s) => {
    const [estado, mp] = await Promise.all([billingStatus(s).catch(() => null), getIntegration('mercadopago', s).catch(() => null)]);
    return { estado, mp };
  }, 'roteiro-de-testes');
  const hml = dados.data?.mp?.values.homologacao ?? {};
  const emailComprador = hml.test_buyer_email?.value ?? '';
  const codigoComprador = hml.test_buyer_code?.value ?? '';
  const producao = dados.data?.estado?.simulation === false;
  const [aba, setAba] = useAbas<IdDeAba>(ABAS.map((x) => x.id));

  return (
    <>
      <header>
        <p className="rotulo">Cobrança</p>
        <h1 className="mt-2 text-[26px] leading-tight">Roteiro de testes</h1>
        <p className="mt-2 max-w-3xl text-paper-300">
          Como repetir, em homologação, os testes de pagamento com o Mercado Pago de teste. Nada aqui move dinheiro: os cartões, o Pix e o boleto são de
          mentira.
        </p>
        {producao && (
          <p role="note" className="mt-4 max-w-3xl text-warn">
            Este servidor é de produção: aqui não existe assinatura de teste. O roteiro vale para a homologação.
          </p>
        )}
      </header>

      <Abas rotulo="Partes do roteiro" itens={[...ABAS]} atual={aba} aoEscolher={setAba} className="mt-4" />

      <Secao ativa={aba === 'passos'} titulo="Passo a passo">
        <ol className="max-w-3xl list-decimal space-y-3 pl-5 text-paper-100 marker:text-paper-500">
          <li>
            Confira que o Mercado Pago está em <strong className="font-medium">homologação</strong>, com as credenciais de teste da aplicação, em{' '}
            <Link to="/integracoes/mercadopago" className="text-tramo-300 underline-offset-4 hover:underline">
              Integrações → Mercado Pago
            </Link>
            . Para testar parcelado, é preciso uma regra em{' '}
            <Link to="/configuracoes#parcelamento" className="text-tramo-300 underline-offset-4 hover:underline">
              Configurações → Parcelamento
            </Link>
            .
          </li>
          <li>
            Em{' '}
            <Link to="/assinaturas" className="text-tramo-300 underline-offset-4 hover:underline">
              Assinaturas
            </Link>
            , toque em <strong className="font-medium">Criar assinatura de teste</strong> e escolha plano, ciclo, forma de pagamento e parcelas.
          </li>
          <li>
            Na assinatura, copie o link de pagamento e abra numa <strong className="font-medium">janela anônima</strong> (sem estar logado no Mercado Pago).
          </li>
          <li>Pague com os dados desta página: cartão, nome do titular (decide o resultado), CPF, ou os dados do Pix e do boleto.</li>
          <li>
            Volte à assinatura e toque em <strong className="font-medium">Conferir pagamento</strong>. Sem endereço público para os avisos do Mercado Pago, é
            assim que o Tramo fica sabendo.
          </li>
          <li>Compare com a coluna &ldquo;No Tramo&rdquo; da aba Cenários.</li>
        </ol>
      </Secao>

      <Secao ativa={aba === 'cartoes'} titulo="Cartões de teste" texto="Para todos: validade 11/30, CPF 12345678909 e o nome do titular conforme o resultado que você quer (APRO para aprovar).">
        <div className="cartao overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-ink-700">
              <tr>
                <th className={th}>Bandeira</th>
                <th className={th}>Número</th>
                <th className={th}>Código</th>
                <th className={th}>O que o Mercado Pago oferece</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {CARTOES.map((c) => (
                <tr key={c.numero}>
                  <td className={`${td} text-paper-100`}>{c.bandeira}</td>
                  <td className={td}>
                    <Valor texto={c.numero} rotulo={`número do ${c.bandeira}`} />
                  </td>
                  <td className={`${td} num text-paper-100`}>{c.codigo}</td>
                  <td className={`${td} text-paper-300`}>{c.oferece}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao ativa={aba === 'titular'} titulo="O nome do titular decide o resultado" texto="No ambiente de teste do Mercado Pago, o que se escreve em &ldquo;Nome do titular&rdquo; define o que acontece com o pagamento.">
        <div className="cartao overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-ink-700">
              <tr>
                <th className={th}>Titular</th>
                <th className={th}>No Mercado Pago</th>
                <th className={th}>No Tramo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {TITULARES.map((t) => (
                <tr key={t.nome}>
                  <td className={td}>
                    <span className="num font-medium text-paper-50">{t.nome}</span>
                  </td>
                  <td className={`${td} text-paper-100`}>{t.mp}</td>
                  <td className={`${td} text-paper-300`}>{t.tramo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao ativa={aba === 'pix'} titulo="Pix" texto="No Pix o Mercado Pago pede para entrar na conta do comprador de teste (o e-mail da assinatura de teste é o dele).">
        <div className="cartao max-w-3xl space-y-4 p-5 text-paper-100">
          {emailComprador ? (
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
              <dt className="rotulo pt-0.5">E-mail</dt>
              <dd>
                <Valor texto={emailComprador} rotulo="e-mail do comprador de teste" />
              </dd>
              <dt className="rotulo pt-0.5">Código de verificação</dt>
              <dd>
                {codigoComprador ? <Valor texto={codigoComprador} rotulo="código do comprador de teste" /> : <span className="text-paper-500">não cadastrado</span>}
              </dd>
            </dl>
          ) : (
            <p className="text-paper-300">
              Nenhum comprador de teste cadastrado. Cadastre em{' '}
              <Link to="/integracoes/mercadopago" className="text-tramo-300 underline-offset-4 hover:underline">
                Integrações → Mercado Pago
              </Link>{' '}
              (homologação, Usuários de teste).
            </p>
          )}
          <ul className="list-disc space-y-2 pl-5 text-paper-300 marker:text-paper-500">
            <li>
              Escolha entrar por <strong className="font-medium text-paper-100">E-mail</strong> e informe o código acima (o código da conta de teste, os últimos 6
              dígitos do ID). A senha também serve: fica em Integrações, botão Mostrar.
            </li>
            <li>
              O QR Code do Pix não aparece no teste: o Mercado Pago só oferece Pix quando o vendedor tem chave Pix, e o vendedor de teste não tem. Pague com o
              <strong className="font-medium text-paper-100"> saldo da conta</strong>; o Tramo marca a cobrança como paga.
            </li>
          </ul>
        </div>
      </Secao>

      <Secao ativa={aba === 'boleto'} titulo="Boleto" texto="O boleto pede documento e endereço do pagador. Dados de teste:">
        <div className="cartao max-w-3xl overflow-x-auto">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-ink-700">
              {BOLETO.map((b) => (
                <tr key={b.campo}>
                  <th scope="row" className={`${th} w-48`}>
                    {b.campo}
                  </th>
                  <td className={td}>
                    <Valor texto={b.valor} rotulo={b.campo} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-sm text-paper-500">
          No teste o boleto é gerado, mas não pode ser pago: a cobrança continua em aberto depois de &ldquo;Conferir pagamento&rdquo;.
        </p>
      </Secao>

      <Secao ativa={aba === 'cenarios'} titulo="Cenários e o que esperar no Tramo" texto="Feitos com o Mercado Pago de teste em 21/12/2026, menos o do cartão recusado e o do cupom (ainda por fazer).">
        <div className="cartao overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-ink-700">
              <tr>
                <th className={th}>Cenário</th>
                <th className={th}>Como</th>
                <th className={th}>No Tramo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-700">
              {CENARIOS.map((c) => (
                <tr key={c.cenario}>
                  <td className={`${td} font-medium text-paper-50`}>{c.cenario}</td>
                  <td className={`${td} text-paper-100`}>{c.como}</td>
                  <td className={`${td} text-paper-300`}>{c.esperado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>
    </>
  );
}
