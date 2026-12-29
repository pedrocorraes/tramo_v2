import { PrecoDoBling, type VindoDoBling } from './PrecoDoBling';
import { Interruptor } from '../Interruptor';
import { BotaoEditarFuncao } from './EditarFuncao';
import type { VersionResource } from '../../lib/api';
import type { LimiteForm } from '../../lib/rascunho';

/** Preço em reais. Vazio = não vende neste ciclo. A conta em centavos fica em lib/rascunho.ts. */
export function CampoPreco({
  id,
  rotulo,
  valor,
  aoMudar,
  erro,
  ajuda,
  doBling,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  erro?: string;
  ajuda?: string;
  doBling?: VindoDoBling;
}) {
  const idNota = `${id}-nota`;
  return (
    <div className="p-6">
      <label htmlFor={id} className="rotulo">
        {rotulo}
      </label>
      <div className="relative mt-3">
        <span aria-hidden className="num pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-paper-500">
          R$
        </span>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="sem preço"
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro || ajuda ? idNota : undefined}
          className={`campo num pl-11 text-[20px] ${erro ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
        />
      </div>
      {(erro || ajuda) && (
        <p id={idNota} className={`mt-2 text-sm ${erro ? 'text-bad' : 'text-paper-500'}`}>
          {erro ?? ajuda}
        </p>
      )}
      {doBling && <PrecoDoBling {...doBling} valor={valor} aoUsar={aoMudar} />}
    </div>
  );
}

/** Um limite: um número, ou "sem limite" (só plano). Vazio e sem "sem limite" = indefinido. */
export function LinhaLimite({
  recurso,
  valor,
  aoMudar,
  ehPacote,
  erro,
}: {
  recurso: VersionResource;
  valor: LimiteForm;
  aoMudar: (v: LimiteForm) => void;
  ehPacote: boolean;
  erro?: string;
}) {
  const id = `limite-${recurso.key}`;
  const indefinido = !valor.semLimite && valor.texto.trim() === '';
  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-48">
          <label htmlFor={id} className="text-paper-100">
            {recurso.label}
          </label>
          {indefinido && !ehPacote && <p className="text-sm text-warn">Indefinido: escolha um número ou “sem limite” para poder publicar.</p>}
          {indefinido && ehPacote && <p className="text-sm text-paper-500">Vazio: este pacote não soma nada neste item.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {!ehPacote && (
            <Interruptor marcado={valor.semLimite} aoMudar={(v) => aoMudar({ texto: v ? '' : valor.texto, semLimite: v })}>
              Sem limite
            </Interruptor>
          )}
          <div className="flex items-center gap-2">
            <input
              id={id}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              disabled={valor.semLimite}
              placeholder={valor.semLimite ? 'sem limite' : ehPacote ? '0' : 'indefinido'}
              value={valor.texto}
              onChange={(e) => aoMudar({ texto: e.target.value, semLimite: false })}
              aria-invalid={erro ? true : undefined}
              aria-describedby={erro ? `${id}-erro` : undefined}
              className={`campo num w-32 text-right ${erro ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
            />
            <span className="min-w-[5.5rem] whitespace-nowrap text-sm text-paper-500">{ehPacote ? `+ ${recurso.unit}` : recurso.unit}</span>
          </div>
        </div>
      </div>
      {erro && (
        <p id={`${id}-erro`} className="mt-2 text-sm text-bad">
          {erro}
        </p>
      )}
    </div>
  );
}

/** Uma função do plano: liga ou desliga. O que ela é vai em cinza, na mesma linha, e inteiro ao passar o mouse. */
export function LinhaFuncao({
  recurso,
  ligada,
  aoMudar,
  aoEditar,
  nota,
}: {
  recurso: VersionResource;
  ligada: boolean;
  aoMudar: (v: boolean) => void;
  aoEditar: () => void;
  /** Aviso curto no fim da linha; em `alerta` fica na cor de atenção. */
  nota?: { texto: string; ajuda: string; alerta: boolean };
}) {
  return (
    <li className="flex min-w-0 items-center gap-2 px-3 py-[3px]" title={[recurso.description, nota?.ajuda].filter(Boolean).join(' ') || undefined}>
      <div className="min-w-0 flex-1">
        <Interruptor marcado={ligada} aoMudar={aoMudar}>
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate">
              {recurso.label}
              {recurso.description && <span className="ml-2 text-[13px] text-paper-500">{recurso.description}</span>}
            </span>
            {nota && <span className={`shrink-0 text-[13px] ${nota.alerta ? 'text-warn' : 'text-paper-500'}`}>{nota.texto}</span>}
          </span>
        </Interruptor>
      </div>
      <BotaoEditarFuncao nome={recurso.label} aoEditar={aoEditar} />
    </li>
  );
}
