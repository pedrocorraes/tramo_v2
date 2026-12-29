import { useState } from 'react';
import { ApiError, putCompany, type CampoDaEmpresa, type Empresa } from '../lib/api';
import { dataHora } from '../lib/format';

const mensagem = (e: unknown, padrao: string) => {
  const base = e instanceof Error ? e.message : padrao;
  return e instanceof ApiError && e.requestId ? `${base} (código ${e.requestId})` : base;
};

const CAMPOS: Array<{ k: CampoDaEmpresa; rotulo: string; dica?: string; ajuda?: string; largo?: boolean }> = [
  { k: 'legal_name', rotulo: 'Razão social', largo: true },
  { k: 'trade_name', rotulo: 'Nome fantasia' },
  { k: 'cnpj', rotulo: 'CNPJ' },
  { k: 'email_contact', rotulo: 'E-mail de contato' },
  { k: 'email_support', rotulo: 'E-mail de suporte' },
  {
    k: 'email_privacy',
    rotulo: 'E-mail de privacidade (LGPD)',
    ajuda: 'O canal para quem tem dados no Tramo pedir acesso, correção ou exclusão. Pode ser um e-mail só para isso, como privacidade@suaempresa.com.br.',
  },
  {
    k: 'dpo_name',
    rotulo: 'Encarregado de dados (DPO)',
    ajuda:
      'Quem responde pelos dados pessoais (LGPD, art. 41). Não precisa ser técnico, advogado nem ter registro ou certificação: pode ser um sócio, um funcionário ou uma empresa contratada, desde que conheça a lei. O que é obrigatório é indicar a pessoa e divulgar nome e contato (por isso este campo e o e-mail de privacidade ao lado). Pequena empresa pode ser dispensada de indicar, mas ainda precisa de um canal para os titulares: confirme com um advogado.',
  },
  { k: 'phone', rotulo: 'Telefone' },
  { k: 'address_street', rotulo: 'Endereço', dica: 'Rua, número e complemento', largo: true },
  { k: 'address_city', rotulo: 'Cidade' },
  { k: 'address_state', rotulo: 'UF' },
  { k: 'address_zip', rotulo: 'CEP' },
];

/** Os dados de quem cobra, com o que ainda falta marcado. */
export function EmpresaBloco({ e, aoMudar }: { e: Empresa; aoMudar: (n: Empresa) => void }) {
  const [valores, setValores] = useState<Record<CampoDaEmpresa, string>>(() => Object.fromEntries(CAMPOS.map((c) => [c.k, e[c.k] ?? ''])) as Record<CampoDaEmpresa, string>);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const mudados = CAMPOS.filter((c) => valores[c.k].trim() !== (e[c.k] ?? ''));

  async function salvar() {
    setEnviando(true);
    setErro(null);
    setOk(false);
    try {
      const nova = await putCompany(Object.fromEntries(mudados.map((c) => [c.k, valores[c.k].trim()])));
      setValores(Object.fromEntries(CAMPOS.map((c) => [c.k, nova[c.k] ?? ''])) as Record<CampoDaEmpresa, string>);
      aoMudar(nova);
      setOk(true);
    } catch (err) {
      setErro(mensagem(err, 'Não consegui gravar os dados da empresa.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cartao p-5">
      {e.complete ? (
        <p className="text-sm text-ok">Todos os campos obrigatórios estão preenchidos.</p>
      ) : (
        <p className="text-sm text-warn">Faltam {e.missing.length} campos obrigatórios (marcados abaixo). Eles aparecem nos e-mails e nos documentos para o cliente.</p>
      )}
      <div className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {CAMPOS.map((c) => {
          const falta = e.missing.includes(c.k);
          return (
            <label key={c.k} className={`block ${c.largo ? 'sm:col-span-2' : ''}`}>
              <span className="rotulo flex items-center gap-2">
                {c.rotulo}
                {falta && <span className="text-warn normal-case tracking-normal">· falta</span>}
              </span>
              <input
                value={valores[c.k]}
                onChange={(ev) => setValores({ ...valores, [c.k]: ev.target.value })}
                placeholder={c.dica}
                className={`campo mt-2 w-full ${falta && !valores[c.k].trim() ? 'border-warn/60' : ''}`}
              />
              {c.ajuda && (
                <details className="mt-1 text-sm text-paper-500">
                  <summary className="cursor-pointer text-tramo-300">Para que serve</summary>
                  <span className="mt-1 block leading-relaxed">{c.ajuda}</span>
                </details>
              )}
            </label>
          );
        })}
      </div>
      {erro && (
        <p role="alert" className="mt-4 text-sm text-bad">
          {erro}
        </p>
      )}
      {ok && mudados.length === 0 && (
        <p role="status" className="mt-4 text-sm text-ok">
          Dados gravados.
        </p>
      )}
      <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex flex-wrap items-center gap-4 rounded-b-xl border-t border-ink-700 bg-ink-850 px-5 py-3">
        <button type="button" onClick={() => void salvar()} disabled={enviando || mudados.length === 0} className="botao-primario">
          {enviando ? 'Gravando…' : mudados.length > 0 ? `Gravar (${mudados.length} ${mudados.length === 1 ? 'campo' : 'campos'})` : 'Gravar'}
        </button>
        {e.updated_by && <span className="text-sm text-paper-500">Última mudança por {e.updated_by} em {dataHora(e.updated_at)}</span>}
      </div>
    </div>
  );
}
