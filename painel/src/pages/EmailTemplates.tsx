import { Link } from 'react-router-dom';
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
        <h1 className="mt-2 text-[26px] leading-tight">E-mails da cobrança</h1>
        <p className="mt-1 max-w-4xl text-paper-300">
          O texto de cada e-mail que o Tramo envia ao cliente. Cada tipo tem um modelo em HTML, que você edita e confere na prévia antes de gravar. Os valores (nome do escritório, valor, datas) entram sozinhos nos marcadores.
        </p>
      </header>

      <div className="mt-5">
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
            <ul className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
              {data.map((m) => (
                <li key={m.kind} className="min-w-0">
                  <Link to={`/emails/${m.kind}`} className="cartao group flex h-full flex-col gap-1 px-4 py-3 transition-colors hover:bg-ink-800">
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-medium text-paper-50" title={m.label}>{m.label}</p>
                        {m.is_default ? <Chip>De fábrica</Chip> : <Chip tom="marca">Editado</Chip>}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[13px] text-paper-300" title={m.sent_when}>{m.sent_when}</p>
                    </div>
                    <p className="truncate text-sm text-paper-100" title={m.subject}>
                      <span className="text-paper-500">Assunto: </span>
                      {m.subject}
                    </p>
                    {!m.is_default && m.updated_by && <p className="truncate text-[13px] text-paper-500">Editado por {m.updated_by}, {dataHora(m.updated_at)}</p>}
                  </Link>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
      <p className="mt-3 text-sm text-paper-500">
        Hoje o envio dos e-mails é simulado (nenhum cliente recebe de verdade até o servidor de e-mail ser ligado), mas o texto que sai já é o destes modelos.
      </p>
    </>
  );
}
