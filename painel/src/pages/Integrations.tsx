import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { listIntegrations, type AmbienteDeIntegracao } from '../lib/api';
import { NOME_DO_AMBIENTE } from '../lib/integracoes';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto } from '../components/Estados';

const TOM: Record<AmbienteDeIntegracao, 'mudo' | 'aviso' | 'ok'> = { simulado: 'mudo', homologacao: 'aviso', producao: 'ok' };

export default function Integrations() {
  useTitulo('Integrações');
  const { data, error, loading, recarregar } = useAsync((s) => listIntegrations(s), 'integracoes');

  return (
    <>
      <header>
        <p className="rotulo">Sistema</p>
        <h1 className="mt-2 text-[26px] leading-tight">Integrações</h1>
        <p className="mt-1 max-w-3xl text-paper-300">
          Cada integração tem um <strong className="font-medium text-paper-100">ambiente em uso</strong> (simulado, homologação ou produção) e as credenciais de cada ambiente, guardadas separadas. Trocar o ambiente muda na hora o que o Tramo usa, sem mexer no servidor. O e-mail é a exceção: o próprio servidor decide o ambiente.
        </p>
      </header>

      <div className="mt-5">
        {loading && !data ? (
          <div aria-busy="true" aria-label="Carregando as integrações" className="space-y-3">
            {[0, 1, 2, 3].map((n) => (
              <Esqueleto key={n} className="h-24 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : (
          data && (
            <ul className="cartao divide-y divide-ink-700">
              {data.map((i) => (
                <li key={i.provider}>
                  <Link to={`/integracoes/${i.provider}`} className="group grid gap-x-6 gap-y-2 p-5 transition-colors hover:bg-ink-800 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                    <div className="min-w-0">
                      <p className="font-medium text-paper-50">{i.label}</p>
                      <p className="mt-0.5 text-sm text-paper-300">{i.description}</p>
                      {i.missing.length > 0 && <p className="mt-1.5 text-sm text-warn">Falta preencher para o ambiente em uso: {i.missing.length === 1 ? 'um campo obrigatório' : `${i.missing.length} campos obrigatórios`}.</p>}
                      {i.legacy && i.environment !== 'simulado' && <p className="mt-1.5 text-sm text-paper-500">Usando as variáveis do servidor (.env). Salve aqui para o painel passar a guardar.</p>}
                    </div>
                    <div className="flex items-center gap-3 md:justify-end">
                      <Chip tom={TOM[i.environment]}>{i.email_mode === 'mailpit' ? 'Caixa de testes' : NOME_DO_AMBIENTE[i.environment]}</Chip>
                      <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-ink-600 transition-colors group-hover:text-tramo-400" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </>
  );
}
