import { useEffect, useState } from 'react';
import { ArrowRightLeft, TriangleAlert } from 'lucide-react';
import { ApiError, gerarCodigoDeRecebimento, getAmbienteDoServidor, transferirCatalogo, type AmbienteDoServidor, type PlanoTransferido, type TransferenciaDoCatalogo } from '../lib/api';
import { dataHora, reais } from '../lib/format';
import { BotaoCopiar } from './BotaoCopiar';
import { Chip } from './Chip';
import { Dialogo } from './Dialogo';

const ACAO: Record<PlanoTransferido['action'], { texto: string; tom: 'ok' | 'marca' | 'mudo' | 'aviso' }> = {
  create: { texto: 'Novo', tom: 'ok' },
  update: { texto: 'Muda', tom: 'marca' },
  same: { texto: 'Igual', tom: 'mudo' },
  skip: { texto: 'Não vai', tom: 'aviso' },
};
const MUDOU: Record<string, string> = {
  name: 'nome',
  sort: 'ordem',
  sku_monthly: 'SKU mensal',
  sku_annual: 'SKU anual',
  version: 'preço, funções ou limites',
  targets: 'planos em que o pacote se compra',
};

const mensagem = (e: unknown) => {
  const base = e instanceof Error ? e.message : 'Não consegui concluir.';
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

function precos(p: PlanoTransferido): string {
  return (['monthly', 'annual'] as const)
    .filter((c) => p.prices?.[c] !== undefined)
    .map((c) => {
      const antes = p.prices_before?.[c];
      const agora = p.prices![c]!;
      return `${c === 'monthly' ? 'mensal' : 'anual'} ${antes !== undefined && antes !== agora ? `${reais(antes)} → ` : ''}${reais(agora)}`;
    })
    .join(' · ');
}

/** Na produção: gera o código que a homologação vai usar. */
function Receber() {
  const [codigo, setCodigo] = useState<{ codigo: string; venceEm: string } | null>(null);
  const [erro, setErro] = useState('');
  const [gerando, setGerando] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro('');
    try {
      setCodigo(await gerarCodigoDeRecebimento());
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-paper-300">Gere o código aqui e cole no painel da homologação, em Planos e pacotes, “Transferir para a produção”. O que chegar entra como rascunho: nada é publicado sozinho.</p>
      {codigo && (
        <div className="rounded-lg border border-ink-700 bg-ink-950/40 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="rotulo">Código</p>
            <BotaoCopiar texto={codigo.codigo} rotulo="o código" />
          </div>
          <p className="num mt-2 select-all break-all text-[13px] text-paper-100">{codigo.codigo}</p>
          <p className="mt-2 text-sm text-paper-500">Serve para um envio só e vale até {dataHora(codigo.venceEm)}.</p>
        </div>
      )}
      {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
      <button type="button" onClick={() => void gerar()} disabled={gerando} className={codigo ? 'botao-discreto' : 'botao-primario'}>
        {gerando ? 'Gerando…' : codigo ? 'Gerar outro código' : 'Gerar código'}
      </button>
    </div>
  );
}

/** Na homologação: cola o código, vê o que muda na produção, escolhe e envia. */
function Enviar({ aoOcupar, aoFechar }: { aoOcupar: (v: boolean) => void; aoFechar: () => void }) {
  const [codigo, setCodigo] = useState('');
  const [previa, setPrevia] = useState<TransferenciaDoCatalogo | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [textos, setTextos] = useState(true);
  const [feito, setFeito] = useState<TransferenciaDoCatalogo | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function executar(fazer: () => Promise<void>) {
    setOcupado(true);
    aoOcupar(true);
    setErro('');
    try {
      await fazer();
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado(false);
      aoOcupar(false);
    }
  }
  const comparar = () =>
    executar(async () => {
      const r = await transferirCatalogo({ code: codigo.trim(), texts: true, apply: false });
      setPrevia(r);
      setMarcados(r.plans.filter((p) => p.action === 'create' || p.action === 'update').map((p) => p.code));
    });
  const enviar = () => executar(async () => setFeito(await transferirCatalogo({ code: codigo.trim(), plans: marcados, texts: textos, apply: true })));

  if (feito) {
    const avisos = feito.plans.flatMap((p) => p.warnings.map((w) => ({ nome: p.name, w })));
    const foram = feito.plans.filter((p) => p.action === 'create' || p.action === 'update');
    return (
      <div className="space-y-4">
        <p role="status" className="text-ok">
          {foram.length === 0 ? 'A produção já estava igual.' : `Transferido: ${foram.map((p) => p.name).join(', ')}.`}
          {feito.texts > 0 ? ` Textos das funções atualizados: ${feito.texts}.` : ''}
        </p>
        {avisos.map((a) => (
          <p key={a.nome + a.w} className="text-sm text-warn">
            {a.nome}: {a.w}
          </p>
        ))}
        {foram.some((p) => p.changed.includes('version')) && <p className="text-paper-300">Falta publicar: abra o painel da produção, confira o rascunho de cada plano e publique.</p>}
        <button type="button" onClick={aoFechar} className="botao-primario">
          Concluir
        </button>
      </div>
    );
  }

  if (!previa) {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void comparar();
        }}
      >
        <p className="text-paper-300">No painel da produção, em Planos e pacotes, toque em “Receber da homologação” e copie o código. Cole aqui para ver o que muda; nada é gravado nesta etapa.</p>
        <label className="block">
          <span className="rotulo">Código da produção</span>
          <textarea value={codigo} onChange={(e) => setCodigo(e.target.value)} rows={3} required spellCheck={false} autoComplete="off" className="campo num mt-2 w-full text-[13px]" />
        </label>
        {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
        <button type="submit" disabled={ocupado || !codigo.trim()} className="botao-primario">
          {ocupado ? 'Comparando…' : 'Ver o que muda'}
        </button>
      </form>
    );
  }

  const alternar = (code: string) => setMarcados((m) => (m.includes(code) ? m.filter((x) => x !== code) : [...m, code]));
  return (
    <div className="space-y-4">
      <p className="text-paper-300">Desmarque o que for só de teste. Preço, funções e limites chegam como rascunho; nome, ordem e SKU valem na hora.</p>
      <ul className="max-h-[340px] divide-y divide-ink-700 overflow-y-auto rounded-lg border border-ink-700">
        {previa.plans.map((p) => {
          const vai = p.action === 'create' || p.action === 'update';
          return (
            <li key={p.code}>
              <label className={`flex items-start gap-3 px-4 py-2.5 ${vai ? 'cursor-pointer' : ''}`}>
                <input type="checkbox" checked={marcados.includes(p.code)} disabled={!vai || ocupado} onChange={() => alternar(p.code)} className="mt-1 h-4 w-4 accent-tramo-400" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="flex items-center justify-between gap-3">
                    <span className="font-medium text-paper-50">
                      {p.name} <span className="font-normal text-paper-500">{p.kind === 'pack' ? 'pacote' : 'plano'}</span>
                    </span>
                    <Chip tom={ACAO[p.action].tom}>{ACAO[p.action].texto}</Chip>
                  </span>
                  {vai && precos(p) && <span className="num mt-0.5 block text-[13px] text-paper-300">{precos(p)}</span>}
                  {p.action === 'update' && <span className="block text-[13px] text-paper-500">Muda: {p.changed.map((c) => MUDOU[c] ?? c).join(', ')}</span>}
                  {p.warnings.map((w) => (
                    <span key={w} className="mt-1 flex items-start gap-1.5 text-[13px] text-warn">
                      <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
                    </span>
                  ))}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {previa.texts > 0 && (
        <label className="flex items-center gap-3 text-sm text-paper-100">
          <input type="checkbox" checked={textos} disabled={ocupado} onChange={(e) => setTextos(e.target.checked)} className="h-4 w-4 accent-tramo-400" />
          Levar também os textos das funções ({previa.texts} diferentes)
        </label>
      )}
      <p className="text-sm text-paper-500">Não vão: cupons, parcelamento, configurações, integrações e a escolha do plano do teste grátis.</p>
      {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void enviar()} disabled={ocupado || (marcados.length === 0 && !(textos && previa.texts > 0))} className="botao-primario">
          {ocupado ? 'Transferindo…' : `Transferir para a produção (${marcados.length})`}
        </button>
        <button type="button" onClick={() => setPrevia(null)} disabled={ocupado} className="botao-discreto">
          Voltar
        </button>
      </div>
    </div>
  );
}

/** Homologação envia, produção recebe. No desenvolvimento aparecem os dois, para ensaiar. */
export function TransferirCatalogo({ aoMudar }: { aoMudar: () => void }) {
  const [ambiente, setAmbiente] = useState<AmbienteDoServidor | null>(null);
  const [aberto, setAberto] = useState<'enviar' | 'receber' | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    getAmbienteDoServidor(ctl.signal)
      .then(setAmbiente)
      .catch(() => undefined); // sem saber o ambiente, os botões não aparecem
    return () => ctl.abort();
  }, []);

  // quem recebeu fica com a lista velha na tela: relê ao fechar
  const fechar = () => {
    if (aberto === 'receber') aoMudar();
    setAberto(null);
  };
  return (
    <>
      {(ambiente === 'hml' || ambiente === 'dev') && (
        <button type="button" onClick={() => setAberto('enviar')} className="botao-discreto">
          <ArrowRightLeft aria-hidden className="h-4 w-4" /> Transferir para a produção
        </button>
      )}
      {(ambiente === 'prd' || ambiente === 'dev') && (
        <button type="button" onClick={() => setAberto('receber')} className="botao-discreto">
          <ArrowRightLeft aria-hidden className="h-4 w-4" /> Receber da homologação
        </button>
      )}
      <Dialogo aberto={aberto === 'enviar'} aoFechar={fechar} titulo="Transferir planos e pacotes para a produção" ocupado={ocupado}>
        <Enviar aoOcupar={setOcupado} aoFechar={fechar} />
      </Dialogo>
      <Dialogo aberto={aberto === 'receber'} aoFechar={fechar} titulo="Receber planos e pacotes da homologação">
        <Receber />
      </Dialogo>
    </>
  );
}
