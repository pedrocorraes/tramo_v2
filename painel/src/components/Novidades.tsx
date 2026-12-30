import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Download } from 'lucide-react';
import { pararNovidades, type EscritorioEmUso } from '../lib/api';
import { data as dia } from '../lib/format';
import { FASE, plural } from '../lib/uso';
import { Chip } from './Chip';
import { Vazio } from './Estados';
import { Paginador, usePaginas } from './Paginas';

const GRADE = 'md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_120px_150px_130px]';

/** Célula de planilha: entre aspas, e sem deixar um nome digitado no cadastro virar fórmula no Excel. */
const celula = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

function baixarPlanilha(lista: EscritorioEmUso[]) {
  const linhas = [['E-mail', 'Nome', 'Escritório', 'Situação', 'Aceitou em']].concat(
    lista.map((e) => [e.owner_email, e.owner_name, e.name, FASE[e.phase].texto, e.contact_consent_at ? dia(e.contact_consent_at) : '']),
  );
  // o BOM faz o Excel ler os acentos; o ponto e vírgula é o separador que ele espera em português
  const blob = new Blob(['\uFEFF' + linhas.map((l) => l.map(celula).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `novidades-${new Date().toLocaleDateString('sv-SE')}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const porNome = (a: EscritorioEmUso, b: EscritorioEmUso) => (a.owner_name || a.name).localeCompare(b.owner_name || b.name, 'pt-BR');

/** Quem pode receber novidades: marcou a caixinha, confirmou o e-mail e não pediu para parar. */
// eslint-disable-next-line react-refresh/only-export-components
export const recebeNovidades = (e: EscritorioEmUso) => e.news_consent === true && !e.news_stopped && !e.no_contact && e.email_confirmed && !!e.owner_email;

export function Novidades({ escritorios, aoMudar }: { escritorios: EscritorioEmUso[]; aoMudar: () => void }) {
  const [saidas, setSaidas] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const marcaram = escritorios.filter((e) => e.news_consent === true);
  const lista = marcaram.filter(recebeNovidades).sort(porNome);
  const sairam = marcaram.filter((e) => e.news_stopped).sort(porNome);
  const semConfirmar = marcaram.filter((e) => !e.news_stopped && !e.no_contact && !e.email_confirmed).length;
  const bloqueados = marcaram.filter((e) => !e.news_stopped && e.no_contact).length;
  const pag = usePaginas(saidas ? 'uso-novidades-sairam' : 'uso-novidades', saidas ? sairam : lista, 6);

  async function mudar(id: string, parar: boolean) {
    setOcupado(id);
    setErro(null);
    setCopiado(null); // a lista vai mudar: o aviso de "copiados" deixa de valer
    try {
      await pararNovidades(id, parar);
      aoMudar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível gravar.');
    }
    setOcupado(null);
  }

  function copiar() {
    const enderecos = lista.map((e) => e.owner_email).join('; ');
    const feito = () => setCopiado(`${plural(lista.length, 'endereço copiado', 'endereços copiados')}.`);
    const falhou = () => setCopiado('O navegador não deixou copiar. Use Baixar planilha.');
    if (navigator.clipboard) navigator.clipboard.writeText(enderecos).then(feito, falhou);
    else falhou();
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={copiar} disabled={!lista.length} className="botao-primario">
          {copiado ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />} Copiar e-mails
        </button>
        <button type="button" onClick={() => baixarPlanilha(lista)} disabled={!lista.length} className="botao-discreto">
          <Download aria-hidden className="h-4 w-4" /> Baixar planilha
        </button>
        <p className="min-w-0 flex-1 basis-64 text-sm text-paper-500" role="status">
          {copiado ?? 'Ao enviar pelo seu e-mail, cole em Cco (cópia oculta) e diga no texto como pedir para parar.'}
        </p>
        {(sairam.length > 0 || saidas) && (
          <button type="button" aria-pressed={saidas} onClick={() => {
              setSaidas(!saidas);
              setCopiado(null);
            }} className="botao-discreto !py-1.5 !text-sm">
            {saidas ? 'Ver quem recebe' : `Saíram da lista (${sairam.length})`}
          </button>
        )}
      </div>
      {erro && (
        <p role="alert" className="mb-2 text-sm text-bad">
          {erro}
        </p>
      )}

      {!(saidas ? sairam : lista).length ? (
        <Vazio titulo={saidas ? 'Ninguém saiu da lista.' : 'Ninguém na lista ainda.'}>
          {saidas ? undefined : 'Quem marcar "Quero receber novidades" no cadastro e confirmar o e-mail aparece aqui.'}
        </Vazio>
      ) : (
        <div className="cartao">
          <div aria-hidden className={`hidden gap-x-4 border-b border-ink-700 px-4 py-2 md:grid ${GRADE}`}>
            {['Pessoa', 'E-mail', 'Situação', 'Aceitou em', ''].map((c) => (
              <span key={c} className="rotulo">
                {c}
              </span>
            ))}
          </div>
          <ul className="divide-y divide-ink-700">
            {pag.visiveis.map((e) => (
              <li key={e.office_id} className={`grid gap-x-4 gap-y-1 px-4 py-2 md:items-center ${GRADE}`}>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-paper-50">{e.owner_name || 'Titular'}</span>
                  <Link to={`/escritorios/${e.office_id}`} className="block truncate text-[13px] text-paper-500 underline-offset-4 hover:underline">
                    {e.name || 'Sem nome'}
                  </Link>
                </span>
                <span className="truncate text-sm text-paper-300" title={e.owner_email}>
                  {e.owner_email}
                </span>
                <span>
                  <Chip tom={FASE[e.phase].tom}>{FASE[e.phase].texto}</Chip>
                </span>
                <span className="num whitespace-nowrap text-sm text-paper-300">
                  <span className="font-sans text-paper-500 md:hidden">Aceitou em: </span>
                  {e.contact_consent_at ? dia(e.contact_consent_at) : '—'}
                </span>
                <span className="md:text-right">
                  <button type="button" onClick={() => void mudar(e.office_id, !saidas)} disabled={ocupado !== null} aria-label={`${saidas ? 'Devolver à lista' : 'Tirar da lista'}: ${e.owner_name}`} className="botao-discreto !px-3 !py-1.5 !text-sm">
                    {saidas ? 'Devolver à lista' : 'Tirar da lista'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Paginador p={pag} />
      <p className="mt-2 text-sm text-paper-500">
        {saidas ? (
          'Devolva só quem pedir para voltar.'
        ) : (
          <>
            Tirar da lista para só as novidades; os e-mails sobre a conta continuam.
            {semConfirmar > 0 && ` Fora da lista por não ter confirmado o e-mail: ${semConfirmar}.`}
            {bloqueados > 0 && ` Fora por não querer ser procurado: ${bloqueados}.`}
          </>
        )}
      </p>
    </>
  );
}
