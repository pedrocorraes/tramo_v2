import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import {
  ApiError,
  createInstallmentRule,
  getCompany,
  getInstallmentRules,
  listSettings,
  patchSettings,
  putCompany,
  type CampoDaEmpresa,
  type Configuracao,
  type Empresa,
  type Parcelamento,
} from '../lib/api';
import { dataHora, lerReais, paraCampo, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { Interruptor } from '../components/Interruptor';
import { ErroTela, Esqueleto } from '../components/Estados';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

function Secao({ id, titulo, texto, children }: { id: string; titulo: string; texto: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-12 scroll-mt-8">
      <h2 className="text-xl">{titulo}</h2>
      <p className="mt-1.5 max-w-2xl text-paper-300">{texto}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ parcelamento */

const dia = (iso: string) => dataHora(iso);

function ParcelamentoBloco({ p, aoMudar }: { p: Parcelamento; aoMudar: (n: Parcelamento) => void }) {
  const atual = p.current;
  const [maximo, setMaximo] = useState(atual?.max_installments ?? 12);
  const [minimo, setMinimo] = useState(atual ? paraCampo(atual.min_installment_cents) : '100,00');
  const [desde, setDesde] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const centavos = lerReais(minimo);
  const valido = typeof centavos === 'number' && centavos >= 0;

  async function salvar() {
    if (!valido) return;
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      aoMudar(await createInstallmentRule({ max_installments: maximo, min_installment_cents: centavos as number, ...(desde ? { valid_from: desde } : {}) }));
      setOk(true);
      setDesde('');
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar a regra.'));
    } finally {
      setEnviando(false);
    }
  }

  // exemplo com o anual de R$ 1.200,00 (para quem ajusta enxergar o efeito)
  const exemplo = valido ? Math.max(1, Math.min(maximo, (centavos as number) > 0 ? Math.floor(120000 / (centavos as number)) : maximo)) : null;

  return (
    <div className="cartao p-6">
      <p className="text-paper-100">
        {atual ? (
          <>
            Vale agora: <strong className="font-medium text-paper-50">até {atual.max_installments}x</strong>, com parcela mínima de{' '}
            <strong className="num font-medium text-paper-50">{reais(atual.min_installment_cents)}</strong>, desde {dia(atual.valid_from)}.
          </>
        ) : (
          <span className="text-warn">Nenhuma regra cadastrada: o plano anual só é vendido à vista.</span>
        )}
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="rotulo block">Máximo de parcelas</span>
          <select value={maximo} onChange={(e) => setMaximo(Number(e.target.value))} className="campo mt-2 w-full">
            {Array.from({ length: 12 }, (_, n) => n + 1).map((n) => (
              <option key={n} value={n}>
                {n === 1 ? '1 (só à vista)' : `${n}x`}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo block">Parcela mínima (R$)</span>
          <input value={minimo} onChange={(e) => setMinimo(e.target.value)} inputMode="decimal" className={`campo num mt-2 w-full ${valido ? '' : 'border-bad'}`} />
        </label>
        <label className="block">
          <span className="rotulo block">Vale a partir de</span>
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="campo mt-2 w-full" />
          <span className="mt-1 block text-sm text-paper-500">Vazio = agora.</span>
        </label>
      </div>
      {exemplo !== null && (
        <p className="mt-3 text-sm text-paper-500">
          Exemplo: um anual de R$ 1.200,00 poderia ser pago em até {exemplo}x.
        </p>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
      {ok && (
        <p role="status" className="mt-3 text-sm text-ok">
          Regra gravada.
        </p>
      )}
      <div className="mt-4">
        <button type="button" onClick={() => void salvar()} disabled={enviando || !valido} className="botao-primario">
          {enviando ? 'Gravando…' : 'Gravar regra nova'}
        </button>
      </div>

      {p.rules.length > 0 && (
        <details className="mt-6 border-t border-ink-700 pt-4">
          <summary className="cursor-pointer text-sm text-paper-300 hover:text-paper-50">Histórico ({p.rules.length})</summary>
          <ul className="mt-3 space-y-2 text-sm">
            {p.rules.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-paper-300">
                <span>
                  até {r.max_installments}x, mínimo <span className="num">{reais(r.min_installment_cents)}</span>, desde {dia(r.valid_from)}
                </span>
                <span className="text-paper-500">por {r.created_by ?? '—'}</span>
                {r.in_force && <Chip tom="ok">Vale agora</Chip>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ regras de cobrança */

/** O valor no campo, como a pessoa escreve: bps vira por cento, centavos vira reais, lista vira "90, 30". */
function paraTexto(c: Configuracao, v: Configuracao['value']): string {
  if (c.type === 'integer_list') return (v as number[]).join(', ');
  if (c.type === 'boolean') return '';
  const n = v as number;
  if (c.unit === 'bps') return (n / 100).toString().replace('.', ',');
  if (c.unit === 'centavos') return paraCampo(n);
  return String(n);
}

/** O texto do campo de volta no formato da API; undefined = não dá para entender. */
function doTexto(c: Configuracao, t: string): number | number[] | undefined {
  const s = t.trim();
  if (c.type === 'integer_list') {
    if (s === '') return [];
    const partes = s.split(/[,;\s]+/).filter(Boolean);
    if (!partes.every((p) => /^\d+$/.test(p))) return undefined;
    return partes.map(Number);
  }
  if (c.unit === 'bps') {
    if (!/^\d+([.,]\d{1,2})?$/.test(s)) return undefined;
    return Math.round(Number(s.replace(',', '.')) * 100);
  }
  if (c.unit === 'centavos') {
    const r = lerReais(s);
    return typeof r === 'number' ? r : undefined;
  }
  return /^\d+$/.test(s) ? Number(s) : undefined;
}

function legivel(c: Configuracao, v: Configuracao['value']): string {
  if (c.type === 'boolean') return v ? 'ligado' : 'desligado';
  if (c.type === 'integer_list') return (v as number[]).length ? `${(v as number[]).join(', ')} dias` : 'nenhum';
  const n = v as number;
  if (c.unit === 'bps') return `${(n / 100).toString().replace('.', ',')}%`;
  if (c.unit === 'centavos') return reais(n);
  if (c.unit === 'dias') return `${n} ${n === 1 ? 'dia' : 'dias'}`;
  return String(n);
}

/** "De 15 a 365 dias", "De 0% a 10%", "Cada um de 1 a 365 dias, até 6". */
function faixa(c: Configuracao): string {
  const um = (n: number) => (c.unit === 'bps' ? `${(n / 100).toString().replace('.', ',')}%` : c.unit === 'centavos' ? reais(n) : String(n));
  const fim = c.unit === 'dias' ? ' dias' : '';
  if (c.type === 'integer_list') return `Separe por vírgula. Cada um de ${um(c.min ?? 0)} a ${um(c.max ?? 0)}${fim}, até 6.`;
  return `De ${um(c.min ?? 0)} a ${um(c.max ?? 0)}${fim}.`;
}

const sufixo = (c: Configuracao) => (c.unit === 'bps' ? '%' : c.unit === 'centavos' ? 'R$' : c.unit === 'dias' ? 'dias' : '');

function LinhaDeConfiguracao({ c, aoMudar }: { c: Configuracao; aoMudar: (lista: Configuracao[]) => void }) {
  const [texto, setTexto] = useState(paraTexto(c, c.value));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const lido = c.type === 'boolean' ? undefined : doTexto(c, texto);
  // fora dos limites: a tela avisa na mesma unidade do campo, em vez de mandar e mostrar o texto técnico da API
  const fora =
    lido !== undefined && c.min !== undefined && c.max !== undefined && (Array.isArray(lido) ? lido.length > 6 || lido.some((n) => n < c.min! || n > c.max!) : lido < c.min || lido > c.max);
  const mudou = c.type !== 'boolean' && lido !== undefined && !fora && JSON.stringify(lido) !== JSON.stringify(c.value);
  const invalido = c.type !== 'boolean' && (lido === undefined || fora);

  async function gravar(valor: number | boolean | number[] | null) {
    setEnviando(true);
    setErro(null);
    try {
      const lista = await patchSettings({ [c.key]: valor });
      const nova = lista.find((x) => x.key === c.key);
      if (nova) setTexto(paraTexto(nova, nova.value));
      aoMudar(lista);
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <li className="grid gap-x-8 gap-y-3 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <p className="font-medium text-paper-50">{c.label}</p>
        <p className="mt-1 text-sm text-paper-300">{c.description}</p>
        <p className="mt-2 text-sm text-paper-500">
          Padrão: {legivel(c, c.default)}
          {c.is_default ? ' (em uso)' : c.updated_by ? ` · mudado por ${c.updated_by} em ${dataHora(c.updated_at)}` : ''}
        </p>
      </div>
      <div>
        {c.type === 'boolean' ? (
          <Interruptor marcado={c.value as boolean} aoMudar={(v) => void gravar(v)} desligado={enviando}>
            {c.value ? 'Ligado' : 'Desligado'}
          </Interruptor>
        ) : (
          <div className="flex items-center gap-2">
            {sufixo(c) === 'R$' && <span className="text-paper-500">R$</span>}
            <input
              aria-label={c.label}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              inputMode={c.type === 'integer_list' ? 'text' : 'decimal'}
              className={`campo num w-full ${invalido ? 'border-bad' : ''}`}
            />
            {sufixo(c) && sufixo(c) !== 'R$' && <span className="shrink-0 text-paper-500">{sufixo(c)}</span>}
          </div>
        )}
        {c.type !== 'boolean' && c.min !== undefined && c.max !== undefined && (
          <p className={`mt-1 text-[13px] ${invalido ? 'text-bad' : 'text-paper-500'}`}>
            {lido === undefined ? `Não entendi o valor. ${faixa(c)}` : faixa(c)}
          </p>
        )}
        {erro && (
          <p role="alert" className="mt-2 text-sm text-bad">
            {erro}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {c.type !== 'boolean' && (
            <button type="button" onClick={() => void gravar(lido as number | number[])} disabled={!mudou || enviando} className="botao-primario !px-4 !py-2">
              {enviando ? 'Gravando…' : 'Gravar'}
            </button>
          )}
          {!c.is_default && (
            <button type="button" onClick={() => void gravar(null)} disabled={enviando} className="botao-discreto !px-4 !py-2">
              <RotateCcw aria-hidden className="h-4 w-4" /> Voltar ao padrão
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ empresa */

const CAMPOS: Array<{ k: CampoDaEmpresa; rotulo: string; dica?: string; ajuda?: string; largo?: boolean }> = [
  { k: 'legal_name', rotulo: 'Razão social', largo: true },
  { k: 'trade_name', rotulo: 'Nome fantasia' },
  { k: 'cnpj', rotulo: 'CNPJ' },
  { k: 'email_contact', rotulo: 'E-mail de contato' },
  { k: 'email_support', rotulo: 'E-mail de suporte' },
  {
    k: 'email_privacy',
    rotulo: 'E-mail de privacidade (LGPD)',
    ajuda: 'O canal para quem tem dados no Tramo pedir acesso, correção ou exclusão. Pode ser um e-mail só para isso, como privacidade@suaempresa.com.br.',
  },
  {
    k: 'dpo_name',
    rotulo: 'Encarregado de dados (DPO)',
    ajuda:
      'Quem responde pelos dados pessoais (LGPD, art. 41). Não precisa ser técnico, advogado nem ter registro ou certificação: pode ser um sócio, um funcionário ou uma empresa contratada, desde que conheça a lei. O que é obrigatório é indicar a pessoa e divulgar nome e contato (por isso este campo e o e-mail de privacidade ao lado). Pequena empresa pode ser dispensada de indicar, mas ainda precisa de um canal para os titulares: confirme com um advogado.',
  },
  { k: 'phone', rotulo: 'Telefone' },
  { k: 'address_street', rotulo: 'Endereço', dica: 'Rua, número e complemento', largo: true },
  { k: 'address_city', rotulo: 'Cidade' },
  { k: 'address_state', rotulo: 'UF' },
  { k: 'address_zip', rotulo: 'CEP' },
];

function EmpresaBloco({ e, aoMudar }: { e: Empresa; aoMudar: (n: Empresa) => void }) {
  const [valores, setValores] = useState<Record<CampoDaEmpresa, string>>(() => Object.fromEntries(CAMPOS.map((c) => [c.k, e[c.k] ?? ''])) as Record<CampoDaEmpresa, string>);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const mudados = CAMPOS.filter((c) => valores[c.k].trim() !== (e[c.k] ?? ''));

  async function salvar() {
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      const nova = await putCompany(Object.fromEntries(mudados.map((c) => [c.k, valores[c.k].trim()])));
      setValores(Object.fromEntries(CAMPOS.map((c) => [c.k, nova[c.k] ?? ''])) as Record<CampoDaEmpresa, string>);
      aoMudar(nova);
      setOk(true);
    } catch (err) {
      setErro(mensagem(err, 'Não consegui gravar os dados da empresa.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cartao p-6">
      {e.complete ? (
        <p className="text-sm text-ok">Todos os campos obrigatórios estão preenchidos.</p>
      ) : (
        <p className="text-sm text-warn">Faltam {e.missing.length} campos obrigatórios (marcados abaixo). Eles aparecem nos e-mails e nos documentos para o cliente.</p>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {CAMPOS.map((c) => {
          const falta = e.missing.includes(c.k);
          return (
            <label key={c.k} className={`block ${c.largo ? 'sm:col-span-2' : ''}`}>
              <span className="rotulo flex items-center gap-2">
                {c.rotulo}
                {falta && <span className="text-warn normal-case tracking-normal">· falta</span>}
              </span>
              <input
                value={valores[c.k]}
                onChange={(ev) => setValores({ ...valores, [c.k]: ev.target.value })}
                placeholder={c.dica}
                className={`campo mt-2 w-full ${falta && !valores[c.k].trim() ? 'border-warn/60' : ''}`}
              />
              {c.ajuda && <span className="mt-1.5 block text-sm leading-relaxed text-paper-500">{c.ajuda}</span>}
            </label>
          );
        })}
      </div>
      {erro && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {erro}
        </p>
      )}
      {ok && mudados.length === 0 && (
        <p role="status" className="mt-4 text-sm text-ok">
          Dados gravados.
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="button" onClick={() => void salvar()} disabled={enviando || mudados.length === 0} className="botao-primario">
          {enviando ? 'Gravando…' : mudados.length > 0 ? `Gravar (${mudados.length} ${mudados.length === 1 ? 'campo' : 'campos'})` : 'Gravar'}
        </button>
        {e.updated_by && <span className="text-sm text-paper-500">Última mudança por {e.updated_by} em {dataHora(e.updated_at)}</span>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ tela */

export default function Settings() {
  useTitulo('Configurações');
  const base = useAsync(async (signal) => {
    const [parcelamento, configuracoes, empresa] = await Promise.all([getInstallmentRules(signal), listSettings(signal), getCompany(signal)]);
    return { parcelamento, configuracoes, empresa };
  }, 'configuracoes');
  const [parcelamento, setParcelamento] = useState<Parcelamento | null>(null);
  const [configuracoes, setConfiguracoes] = useState<Configuracao[] | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const p = parcelamento ?? base.data?.parcelamento;
  const cs = configuracoes ?? base.data?.configuracoes;
  const emp = empresa ?? base.data?.empresa;
  // aberta por link com #secao (ex.: "Cadastrar em Configurações → Parcelamento"): vai até a seção quando ela aparece
  const { hash } = useLocation();
  const carregou = base.data != null;
  useEffect(() => {
    if (!carregou || !hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }, [carregou, hash]);

  return (
    <>
      <header>
        <p className="rotulo">Sistema</p>
        <h1 className="mt-3 text-[34px] leading-tight">Configurações</h1>
        <p className="mt-2 max-w-2xl text-paper-300">As regras da cobrança que se ajustam sem programar. Cada mudança fica registrada na auditoria.</p>
        <nav aria-label="Nesta página" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a href="#parcelamento" className="text-tramo-300 underline-offset-4 hover:underline">
            Parcelamento
          </a>
          <a href="#regras" className="text-tramo-300 underline-offset-4 hover:underline">
            Regras de cobrança
          </a>
          <a href="#empresa" className="text-tramo-300 underline-offset-4 hover:underline">
            Dados da empresa
          </a>
        </nav>
      </header>

      {base.error ? (
        <div className="mt-8">
          <ErroTela erro={base.error} aoTentar={base.recarregar} />
        </div>
      ) : !p || !cs || !emp ? (
        <div aria-busy="true" aria-label="Carregando as configurações" className="mt-8 space-y-4">
          <Esqueleto className="h-40 w-full" />
          <Esqueleto className="h-64 w-full" />
        </div>
      ) : (
        <>
          <Secao id="parcelamento" titulo="Parcelamento do plano anual" texto="Quantas vezes o anual pode ser dividido no cartão. O número oferecido é o menor entre o máximo e o total dividido pela parcela mínima. Uma regra nova não muda quem já contratou.">
            <ParcelamentoBloco p={p} aoMudar={setParcelamento} />
          </Secao>
          <Secao id="regras" titulo="Regras de cobrança" texto="Multa, juros, prazos e avisos. Grave uma de cada vez; o valor entra em vigor na hora.">
            <ul className="cartao divide-y divide-ink-700">
              {cs.map((c) => (
                <LinhaDeConfiguracao key={`${c.key}:${JSON.stringify(c.value)}`} c={c} aoMudar={setConfiguracoes} />
              ))}
            </ul>
          </Secao>
          <Secao id="empresa" titulo="Dados da empresa" texto="Quem cobra: aparece nos e-mails e nos documentos enviados ao cliente.">
            <EmpresaBloco e={emp} aoMudar={setEmpresa} />
          </Secao>
        </>
      )}
    </>
  );
}
