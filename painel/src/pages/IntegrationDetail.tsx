import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ApiError, getIntegration, type Integracao } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { ErroTela, Esqueleto } from '../components/Estados';
import { PainelDaIntegracao } from '../components/PainelDaIntegracao';

/** A página é recriada quando a integração muda (o que foi gravado numa não pode aparecer na outra). */
export default function IntegrationDetail() {
  const { provider = '' } = useParams();
  return <Detalhe key={provider} provider={provider} />;
}

function Detalhe({ provider }: { provider: string }) {
  const { data, error, recarregar } = useAsync((s) => getIntegration(provider, s), `integracao:${provider}`);
  const [local, setLocal] = useState<Integracao | null>(null);
  const integ = local ?? data;
  useTitulo(integ?.label ?? 'Integração');

  const voltar = (
    <Link to="/integracoes" className="mb-8 inline-flex items-center gap-2 text-paper-300 hover:text-paper-50">
      <ArrowLeft aria-hidden className="h-4 w-4" /> Integrações
    </Link>
  );
  if (error) {
    return (
      <>
        {voltar}
        {error instanceof ApiError && error.code === 'INTEGRATION-NOT-FOUND' ? <h1 className="text-[34px] leading-tight">Essa integração não existe.</h1> : <ErroTela erro={error} aoTentar={recarregar} />}
      </>
    );
  }
  if (!integ) {
    return (
      <>
        {voltar}
        <div aria-busy="true" aria-label="Carregando a integração" className="space-y-4">
          <Esqueleto className="h-9 w-72" />
          <Esqueleto className="h-40 w-full" />
        </div>
      </>
    );
  }

  return (
    <>
      {voltar}
      <header>
        <p className="rotulo">Integração</p>
        <h1 className="mt-3 text-[34px] leading-tight">{integ.label}</h1>
        <p className="mt-2 max-w-2xl text-paper-300">{integ.description}</p>
      </header>
      <div className="mt-8">
        <PainelDaIntegracao integ={integ} aoMudar={setLocal} />
      </div>
    </>
  );
}
