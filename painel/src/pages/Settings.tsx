import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  ApiError,
  getCompany,
  getInstallmentRules,
  getPrazosDeUso,
  listSettings,
  patchSettings,
  type Configuracao,
  type Empresa,
  type Parcelamento,
  type PrazosDeUso,
} from '../lib/api';
import { dataHora, lerReais, paraCampo, reais } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Aba, Abas, useAbas } from '../components/Abas';
import { EmpresaBloco } from '../components/EmpresaBloco';
import { Interruptor } from '../components/Interruptor';
import { ErroTela, Esqueleto } from '../components/Estados';
import { ParcelamentoBloco } from '../components/ParcelamentoBloco';
import { FormularioDePrazos } from '../components/PrazosDeUso';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

const ABAS = [
  { id: 'parcelamento', nome: 'Condições de pagamento', texto: 'Como o cliente pode pagar. Parcelamento: quantas vezes o anual pode ser dividido no cartão. O número oferecido é o menor entre o máximo e o total dividido pela parcela mínima. Uma regra nova não muda quem já contratou.' },
  { id: 'regras', nome: 'Regras de cobrança', texto: 'Multa, juros, prazos e avisos. Grave uma de cada vez; o valor entra em vigor na hora.' },
  { id: 'empresa', nome: 'Dados da empresa', texto: 'Quem cobra: aparece nos e-mails e nos documentos enviados ao cliente.' },
  { id: 'uso', nome: 'Uso e espaço', texto: 'Como o uso dos escritórios é avaliado e quanto espaço há no teste grátis.' },
];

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
  if (c.unit === 'horas') return `${n} ${n === 1 ? 'hora' : 'horas'}`;
  return String(n);
}

/** "De 15 a 365 dias", "De 0% a 10%", "Cada um de 1 a 365 dias, até 6". */
function faixa(c: Configuracao): string {
  const um = (n: number) => (c.unit === 'bps' ? `${(n / 100).toString().replace('.', ',')}%` : c.unit === 'centavos' ? reais(n) : String(n));
  const fim = c.unit === 'dias' || c.unit === 'horas' ? ` ${c.unit}` : '';
  if (c.type === 'integer_list') return `Separe por vírgula. Cada um de ${um(c.min ?? 0)} a ${um(c.max ?? 0)}${fim}, até 6.`;
  return `De ${um(c.min ?? 0)} a ${um(c.max ?? 0)}${fim}.`;
}

const sufixo = (c: Configuracao) => (c.unit === 'bps' ? '%' : c.unit === 'centavos' ? 'R$' : c.unit === 'dias' || c.unit === 'horas' ? c.unit : '');

/** pay_card, pay_pix, pay_boleto: ficam em Condições de pagamento, não na lista de regras. */
const ehForma = (c: Configuracao) => c.key.startsWith('pay_');

/** As formas de pagamento oferecidas a quem contrata. A API não deixa desligar a última. */
function FormasDePagamento({ formas, aoMudar }: { formas: Configuracao[]; aoMudar: (lista: Configuracao[]) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function mudar(c: Configuracao, ligada: boolean) {
    setEnviando(true);
    setErro(null);
    try {
      aoMudar(await patchSettings({ [c.key]: ligada }));
    } catch (e) {
      setErro(mensagem(e, 'Não consegui gravar.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-labelledby="formas" className="cartao p-6">
      <h2 id="formas" className="text-lg text-paper-50">Formas de pagamento</h2>
      <p className="mt-1 text-sm text-paper-300">O que o cliente pode escolher ao contratar e a cada renovação.</p>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {formas.map((c) => (
          <li key={c.key}>
            <Interruptor marcado={c.value as boolean} aoMudar={(v) => void mudar(c, v)} desligado={enviando}>
              {c.label}
            </Interruptor>
            <p className="mt-1 text-[13px] text-paper-500">{c.description}</p>
          </li>
        ))}
      </ul>
      {erro && (
        <p role="alert" className="mt-3 text-sm text-bad">
          {erro}
        </p>
      )}
    </section>
  );
}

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
    <li className="cartao flex flex-col justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="font-medium text-paper-50">{c.label}</p>
        <p className="mt-0.5 text-sm text-paper-300">{c.description}</p>
        <p className="mt-1 text-[13px] text-paper-500">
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

/* ------------------------------------------------------------------ tela */

export default function Settings() {
  useTitulo('Configurações');
  const base = useAsync(async (signal) => {
    const [parcelamento, configuracoes, empresa, uso] = await Promise.all([getInstallmentRules(signal), listSettings(signal), getCompany(signal), getPrazosDeUso(signal)]);
    return { parcelamento, configuracoes, empresa, uso };
  }, 'configuracoes');
  const [parcelamento, setParcelamento] = useState<Parcelamento | null>(null);
  const [configuracoes, setConfiguracoes] = useState<Configuracao[] | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const p = parcelamento ?? base.data?.parcelamento;
  const cs = configuracoes ?? base.data?.configuracoes;
  const emp = empresa ?? base.data?.empresa;
  // relido depois de gravar, para a aba não voltar com os valores de antes
  const [uso, setUso] = useState<PrazosDeUso | null>(null);
  const u = uso ?? base.data?.uso;
  // a aba vai no endereço: /configuracoes#parcelamento abre direto nela
  const [aba, setAba] = useAbas(ABAS.map((a) => a.id));

  return (
    <>
      <header>
        <p className="rotulo">Sistema</p>
        <h1 className="mt-2 text-[26px] leading-tight">Configurações</h1>
        <p className="mt-1 max-w-3xl text-paper-300">As regras da cobrança e do acompanhamento de uso que se ajustam sem programar. Cada mudança fica registrada na auditoria.</p>
      </header>

      <Abas rotulo="Assuntos" className="mt-3" itens={ABAS} atual={aba} aoEscolher={setAba} />
      <p className="mt-3 max-w-4xl text-sm text-paper-300">{ABAS.find((a) => a.id === aba)?.texto}</p>

      {base.error ? (
        <div className="mt-5">
          <ErroTela erro={base.error} aoTentar={base.recarregar} />
        </div>
      ) : !p || !cs || !emp || !u ? (
        <div aria-busy="true" aria-label="Carregando as configurações" className="mt-5 space-y-4">
          <Esqueleto className="h-40 w-full" />
          <Esqueleto className="h-64 w-full" />
        </div>
      ) : (
        <div className="mt-3">
          <Aba ativa={aba === 'parcelamento'}>
            <div className="space-y-3">
              <FormasDePagamento formas={cs.filter(ehForma)} aoMudar={setConfiguracoes} />
              <ParcelamentoBloco p={p} aoMudar={setParcelamento} />
            </div>
          </Aba>
          <Aba ativa={aba === 'regras'}>
            <ul className="grid gap-3 lg:grid-cols-2">
              {cs.filter((c) => !ehForma(c)).map((c) => (
                <LinhaDeConfiguracao key={`${c.key}:${JSON.stringify(c.value)}`} c={c} aoMudar={setConfiguracoes} />
              ))}
            </ul>
          </Aba>
          <Aba ativa={aba === 'empresa'}>
            <EmpresaBloco e={emp} aoMudar={setEmpresa} />
          </Aba>
          <Aba ativa={aba === 'uso'}>
            <FormularioDePrazos atual={u} comFeriados aoGravar={() => void getPrazosDeUso().then(setUso)} />
          </Aba>
        </div>
      )}
    </>
  );
}
