import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { gravarPrazosDeUso, type Feriado, type PrazosDeUso } from '../lib/api';
import { Dialogo } from './Dialogo';

type Numeros = Exclude<keyof PrazosDeUso, 'holidays'>;

const CAMPOS: { k: Numeros; rotulo: string; ajuda: string; min: number; max: number }[] = [
  { k: 'inactive_days', rotulo: 'Inativo depois de (dias)', ajuda: 'Sem ninguém do escritório usar por este tempo.', min: 1, max: 90 },
  { k: 'risk_days', rotulo: 'Assinante em risco depois de (dias)', ajuda: 'Assinante sem acesso por este tempo.', min: 1, max: 180 },
  { k: 'offday_weight_percent', rotulo: 'Peso de fim de semana e feriado (%)', ajuda: '0: esses dias não contam como parado. 100: contam como dia útil.', min: 0, max: 100 },
  { k: 'trial_storage_gb', rotulo: 'Espaço no teste grátis (GB)', ajuda: 'Quanto quem está em teste pode guardar. 0: sem limite.', min: 0, max: 1000 },
  { k: 'storage_margin_percent', rotulo: 'Margem do armazenamento (%)', ajuda: 'O envio só é recusado acima do limite mais esta margem.', min: 0, max: 100 },
  { k: 'glance_seconds', rotulo: '"Só olhou": até (segundos)', ajuda: 'Tempo na tela da assinatura. Acima disso, sem escolher nada, é "analisou".', min: 1, max: 120 },
];

/** Os números que mudam o que as telas de uso e consumo mostram. */
export function DialogoDePrazos({ aberto, atual, aoFechar, aoGravar }: { aberto: boolean; atual: PrazosDeUso; aoFechar: () => void; aoGravar: () => void }) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Prazos, peso dos dias e espaço">
      <FormularioDePrazos atual={atual} aoGravar={aoGravar} />
    </Dialogo>
  );
}

/** Com `comFeriados`, edita também a lista de feriados e recessos (tela de Configurações). */
export function FormularioDePrazos({ atual, aoGravar, comFeriados = false }: { atual: PrazosDeUso; aoGravar: () => void; comFeriados?: boolean }) {
  const [v, setV] = useState(() => ({
    inactive_days: atual.inactive_days,
    risk_days: atual.risk_days,
    offday_weight_percent: atual.offday_weight_percent,
    trial_storage_gb: atual.trial_storage_gb,
    storage_margin_percent: atual.storage_margin_percent,
    glance_seconds: atual.glance_seconds,
  }));
  const [feriados, setFeriados] = useState<Feriado[]>(atual.holidays ?? []);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const mudarFeriado = (i: number, campo: keyof Feriado, valor: string) => {
    setAviso(null);
    setFeriados(feriados.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));
  };

  async function gravar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setAviso(null);
    try {
      // sem a lista no envio, o servidor mantém os feriados como estão
      const r = await gravarPrazosDeUso(comFeriados ? { ...v, holidays: feriados.map((f) => ({ ...f, last_day: f.last_day || f.first_day })) } : v);
      setAviso(
        r.synced
          ? { ok: true, texto: 'Gravado.' }
          : { ok: false, texto: 'Gravado aqui, mas a API do app não respondeu: o espaço e a margem vão para lá na próxima atualização.' },
      );
      aoGravar();
    } catch (err) {
      setAviso({ ok: false, texto: err instanceof Error ? err.message : 'Não foi possível gravar.' });
    }
    setOcupado(false);
  }

  const numeros = (
    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      {CAMPOS.map((c) => (
        <label key={c.k} className="block">
          <span className="rotulo block">{c.rotulo}</span>
          <input
            type="number"
            required
            min={c.min}
            max={c.max}
            value={Number.isNaN(v[c.k]) ? '' : v[c.k]}
            onChange={(e) => {
              setAviso(null);
              setV({ ...v, [c.k]: e.target.value === '' ? Number.NaN : Number(e.target.value) });
            }}
            className="campo mt-2 w-32"
          />
          <span className="mt-1 block text-[13px] text-paper-500">{c.ajuda}</span>
        </label>
      ))}
    </div>
  );

  const rodape = (
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={ocupado} className="botao-primario">
        {ocupado ? 'Gravando…' : 'Gravar'}
      </button>
      {aviso && (
        <p role={aviso.ok ? 'status' : 'alert'} className={`text-sm ${aviso.ok ? 'text-ok' : 'text-warn'}`}>
          {aviso.texto}
        </p>
      )}
    </div>
  );

  if (!comFeriados)
    return (
      <form onSubmit={(e) => void gravar(e)} className="space-y-4">
        {numeros}
        <p className="text-sm text-paper-500">
          Feriados municipais e recessos se cadastram em{' '}
          <Link to="/configuracoes#uso" className="text-tramo-300 underline underline-offset-2">
            Configurações
          </Link>
          .
        </p>
        {rodape}
      </form>
    );

  return (
    <form onSubmit={(e) => void gravar(e)} className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
        <section className="cartao p-5">{numeros}</section>
        <section className="cartao p-5" aria-labelledby="feriados">
          <h2 id="feriados" className="text-lg text-paper-50">
            Feriados e recessos
          </h2>
          <p className="mt-1 text-sm text-paper-300">
            Os feriados nacionais, o Carnaval e o Corpus Christi já entram sozinhos. Cadastre aqui os municipais, os estaduais e o recesso de fim de ano.
          </p>
          <ul className="mt-3 space-y-2">
            {feriados.map((f, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_150px_150px_auto]">
                <input aria-label="Nome" required maxLength={60} placeholder="Nome" value={f.name} onChange={(e) => mudarFeriado(i, 'name', e.target.value)} className="campo col-span-2 !py-2 sm:col-span-1" />
                <input aria-label="Primeiro dia" type="date" required value={f.first_day} onChange={(e) => mudarFeriado(i, 'first_day', e.target.value)} className="campo num col-span-2 !py-2 !text-sm sm:col-span-1" />
                <input aria-label="Último dia (vazio se for um dia só)" type="date" min={f.first_day} value={f.last_day} onChange={(e) => mudarFeriado(i, 'last_day', e.target.value)} className="campo num col-span-2 !py-2 !text-sm sm:col-span-1" />
                <button
                  type="button"
                  aria-label={`Remover ${f.name || 'o período'}`}
                  onClick={() => {
                    setAviso(null);
                    setFeriados(feriados.filter((_, j) => j !== i));
                  }}
                  className="rounded-lg p-2 text-paper-500 hover:bg-ink-800 hover:text-bad"
                >
                  <Trash2 aria-hidden className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setFeriados([...feriados, { name: '', first_day: '', last_day: '' }])} className="botao-discreto mt-3 !px-4 !py-2">
            <Plus aria-hidden className="h-4 w-4" /> Adicionar
          </button>
        </section>
      </div>
      {rodape}
    </form>
  );
}
