import { Check, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import type { EstadoSku } from '../../lib/useSku';
import { ConectarBling } from '../ConectarBling';

const CICLO = { monthly: 'mensal', annual: 'anual' } as const;

/** O que a conferência no Bling diz, em palavras (e não só em cor). */
function Resultado({ estado, aoTentar }: { estado: EstadoSku; aoTentar: () => void }) {
  switch (estado.tipo) {
    case 'consultando':
      return (
        <p role="status" className="mt-2 flex items-center gap-2 text-sm text-paper-300">
          <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> Consultando o Bling…
        </p>
      );
    case 'ok':
      return (
        <p role="status" className="mt-2 flex items-start gap-2 text-sm text-ok">
          <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Encontrado no Bling: {estado.nome}
            {estado.lista ? `, lista de serviços ${estado.lista}` : ''}.
          </span>
        </p>
      );
    case 'salvo':
      return (
        <p className="mt-2 flex items-start gap-2 text-sm text-paper-300">
          <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
          <span>Vinculado{estado.nome ? ` ao serviço ${estado.nome}` : ''}.</span>
        </p>
      );
    case 'nao-existe':
      return (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-bad">
          <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Este SKU não existe no Bling. Cadastre o serviço lá primeiro, com este código.
        </p>
      );
    case 'nao-servico':
      return (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-bad">
          <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Existe no Bling ({estado.nome}), mas não é um serviço. A nota de serviço precisa de um cadastro do tipo Serviço.
        </p>
      );
    case 'inativo':
      return (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-bad">
          <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Existe no Bling ({estado.nome}), mas está inativo lá. Reative o serviço no Bling ou use outro código.
        </p>
      );
    case 'nao-conectado':
      return (
        <div role="alert" className="mt-2 space-y-2 text-sm text-warn">
          <p className="flex items-start gap-2">
            <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {estado.texto}
          </p>
          <ConectarBling aoConectar={aoTentar} />
        </div>
      );
    case 'ocupado':
      return (
        <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-bad">
          <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> Já é usado por <span className="num">{estado.por}</span> ({CICLO[estado.ciclo]}). Cada ciclo tem o seu SKU.
        </p>
      );
    case 'indisponivel':
      return (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-warn">
          <span className="flex items-start gap-2">
            <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {estado.texto}
          </span>
          <button type="button" onClick={aoTentar} className="underline underline-offset-2 hover:text-paper-50">
            Consultar de novo
          </button>
        </p>
      );
    default:
      return null;
  }
}

/** O SKU de um ciclo: o campo e o resultado da conferência no Bling. */
export function CampoSku({
  id,
  rotulo,
  valor,
  aoMudar,
  estado,
  aoTentar,
  erro,
  apoio,
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  estado: EstadoSku;
  aoTentar: () => void;
  /** Um erro que a tela já sabe (por exemplo, o mesmo SKU nos dois ciclos). */
  erro?: string;
  apoio?: string;
}) {
  const ruim = !!erro || estado.tipo === 'invalido' || estado.tipo === 'nao-existe' || estado.tipo === 'nao-servico' || estado.tipo === 'inativo' || estado.tipo === 'ocupado';
  return (
    <div>
      <label htmlFor={id} className="rotulo block">
        {rotulo}
      </label>
      <input
        id={id}
        type="text"
        maxLength={60}
        autoComplete="off"
        spellCheck={false}
        placeholder="código do serviço no Bling"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={ruim ? true : undefined}
        aria-describedby={`${id}-nota`}
        className={`campo num mt-3 max-w-md ${ruim ? 'border-bad hover:border-bad focus:border-bad' : ''}`}
      />
      <div id={`${id}-nota`}>
        {erro ? (
          <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-bad">
            <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {erro}
          </p>
        ) : estado.tipo === 'invalido' ? (
          <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-bad">
            <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {estado.texto}
          </p>
        ) : (
          <Resultado estado={estado} aoTentar={aoTentar} />
        )}
        {apoio && estado.tipo === 'vazio' && !erro && <p className="mt-2 max-w-xl text-sm text-paper-500">{apoio}</p>}
      </div>
    </div>
  );
}
