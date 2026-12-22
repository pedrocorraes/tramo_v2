import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { listEmailTemplates } from '../lib/api';
import { dataHora } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useTitulo } from '../lib/titulo';
import { Chip } from '../components/Chip';
import { ErroTela, Esqueleto } from '../components/Estados';

export default function EmailTemplates() {
  useTitulo('E-mails');
  const { data, error, loading, recarregar } = useAsync((s) => listEmailTemplates(s), 'modelos-de-email');

  return (
    <>
      <header>
        <p className="rotulo">Sistema</p>
        <h1 className="mt-3 text-[34px] leading-tight">E-mails da cobrança</h1>
        <p className="mt-2 max-w-2xl text-paper-300">
          O texto de cada e-mail que o Tramo envia ao cliente. Cada tipo tem um modelo em HTML, que você edita e confere na prévia antes de gravar. Os valores (nome do escritório, valor, datas) entram sozinhos nos marcadores.
        </p>
      </header>

      <div className="mt-8">
        {loading && !data ? (
          <div aria-busy="true" aria-label="Carregando os modelos" className="space-y-3">
            {[0, 1, 2, 3].map((n) => (
              <Esqueleto key={n} className="h-20 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErroTela erro={error} aoTentar={recarregar} />
        ) : (
          data && (
            <ul className="cartao divide-y divide-ink-700">
              {data.map((m) => (
                <li key={m.kind}>
                  <Link to={`/emails/${m.kind}`} className="group grid gap-x-6 gap-y-2 p-5 transition-colors hover:bg-ink-800 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center">
                    <div className="min-w-0">
                      <p className="font-medium text-paper-50">{m.label}</p>
                      <p className="mt-0.5 text-sm text-paper-300">{m.sent_when}</p>
                    </div>
                    <p className="truncate text-paper-100" title={m.subject}>
                      <span className="text-paper-500">Assunto: </span>
                      {m.subject}
                    </p>
                    <div className="flex items-center gap-3 md:justify-end">
                      {m.is_default ? <Chip>De fábrica</Chip> : <Chip tom="marca">Editado</Chip>}
                      {!m.is_default && m.updated_by && <span className="hidden text-sm text-paper-500 xl:inline">{m.updated_by}, {dataHora(m.updated_at)}</span>}
                      <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-ink-600 transition-colors group-hover:text-tramo-400" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
      <p className="mt-6 max-w-2xl text-sm text-paper-500">
        Hoje o envio dos e-mails é simulado (nenhum cliente recebe de verdade até o servidor de e-mail ser ligado), mas o texto que sai já é o destes modelos.
      </p>
    </>
  );
}
