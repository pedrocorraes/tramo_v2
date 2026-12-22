import { useState } from 'react';
import type { Efeito, Impact, Plan, PoliticaDePublicacao, PublishBody } from '../../lib/api';
import { Dialogo } from '../Dialogo';
import { Avisos } from './Impacto';

interface Props {
  aberto: boolean;
  aoFechar: () => void;
  plano: Plan;
  impacto: Impact;
  /** A anotação do rascunho: vai junto, para ficar também no registro da publicação. */
  nota: string;
  publicando: boolean;
  erro: string | null;
  aoConfirmar: (corpo: PublishBody) => void;
}

const QUANDO: { efeito: Efeito; texto: (n: number) => string }[] = [
  { efeito: 'immediately', texto: (n) => `${n} ${n === 1 ? 'mudança vale' : 'mudanças valem'} já para quem assina` },
  { efeito: 'next_renewal', texto: (n) => `${n} ${n === 1 ? 'vale' : 'valem'} na próxima renovação` },
  { efeito: 'renewal_after_notice', texto: (n) => `${n} ${n === 1 ? 'vale' : 'valem'} na renovação, depois do aviso` },
  { efeito: 'new_sales_only', texto: (n) => `${n} ${n === 1 ? 'vale' : 'valem'} só para quem contratar agora` },
];

/** A confirmação da publicação: o que muda, o que se escolhe para quem já assina e o aviso de que não tem volta. */
export function PublicarDialogo(p: Props) {
  const nome = p.plano.kind === 'pack' ? 'pacote' : 'plano';
  return (
    <Dialogo aberto={p.aberto} aoFechar={p.aoFechar} titulo={`Publicar a versão ${p.impacto.draft_number} de ${p.plano.name}`} ocupado={p.publicando}>
      <Conteudo {...p} nome={nome} />
    </Dialogo>
  );
}

function Conteudo({ impacto, nota, publicando, erro, aoConfirmar, aoFechar, nome }: Props & { nome: string }) {
  const primeira = impacto.first_publication;
  const [politica, setPolitica] = useState<PoliticaDePublicacao>(impacto.notice_days.keep_existing_default ? 'keep_existing' : 'renewal');
  const [dias, setDias] = useState(String(impacto.notice_days.default));

  const minimo = impacto.notice_days.minimum;
  const nDias = /^\d+$/.test(dias.trim()) ? Number(dias.trim()) : NaN;
  const diasOk = Number.isInteger(nDias) && nDias >= minimo && nDias <= 365;
  const precisaDias = !primeira && politica === 'renewal';
  const podeConfirmar = !publicando && (!precisaDias || diasOk);

  function confirmar() {
    const corpo: PublishBody = {};
    if (nota.trim()) corpo.note = nota.trim();
    if (!primeira) {
      corpo.policy = politica;
      if (politica === 'renewal') corpo.notice_days = nDias;
    }
    aoConfirmar(corpo);
  }

  return (
    <div className="space-y-5">
      {primeira ? (
        <p className="text-paper-300">
          É a primeira publicação deste {nome}. Ninguém assina ainda, então ele passa a valer para quem contratar a partir de agora.
        </p>
      ) : (
        <div>
          <p className="text-paper-300">
            Esta versão substitui a <span className="num text-paper-100">{impacto.published_number}</span>, que vira “retirada” e continua valendo só para quem já assinou nela.
          </p>
          <ul className="mt-3 space-y-1 text-paper-100">
            {QUANDO.filter((q) => impacto.summary[q.efeito] > 0).map((q) => (
              <li key={q.efeito}>• {q.texto(impacto.summary[q.efeito])}</li>
            ))}
          </ul>
          {impacto.subscriptions_tracked && (
            <p className="mt-3 text-sm text-paper-500">
              {impacto.affected_subscriptions > 0
                ? `${impacto.affected_subscriptions} ${impacto.affected_subscriptions === 1 ? 'assinatura ativa será alcançada' : 'assinaturas ativas serão alcançadas'}.`
                : 'Nenhuma assinatura ativa será alcançada agora.'}
            </p>
          )}
        </div>
      )}

      <Avisos avisos={impacto.warnings} />

      {!primeira && (
        <fieldset className="space-y-3">
          <legend className="rotulo mb-3">Para quem já assina</legend>
          <Opcao
            marcado={politica === 'renewal'}
            aoMarcar={() => setPolitica('renewal')}
            titulo="Muda na renovação, depois do aviso"
            texto="Quem assina é avisado e passa para a versão nova na próxima renovação."
          />
          <Opcao
            marcado={politica === 'keep_existing'}
            aoMarcar={() => setPolitica('keep_existing')}
            titulo="Continua na versão antiga"
            texto="Quem já assina fica como está. A versão nova vale só para quem contratar agora."
          />
          {precisaDias && (
            <div className="pt-1">
              <label htmlFor="dias-aviso" className="text-paper-100">
                Aviso com quantos dias de antecedência?
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="dias-aviso"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={dias}
                  onChange={(e) => setDias(e.target.value)}
                  aria-invalid={diasOk ? undefined : true}
                  aria-describedby="dias-aviso-nota"
                  className={`campo num w-24 text-right ${diasOk ? '' : 'border-bad hover:border-bad focus:border-bad'}`}
                />
                <span className="text-paper-500">dias</span>
              </div>
              <p id="dias-aviso-nota" className={`mt-2 text-sm ${diasOk ? 'text-paper-500' : 'text-bad'}`}>
                {diasOk
                  ? `O mínimo é ${minimo} dias, pelos Termos de Uso.`
                  : Number.isInteger(nDias) && nDias < minimo
                    ? `O aviso mínimo é de ${minimo} dias, pelos Termos de Uso.`
                    : Number.isInteger(nDias)
                      ? 'O aviso máximo é de 365 dias.'
                      : `Use um número inteiro de dias, de ${minimo} a 365.`}
              </p>
            </div>
          )}
        </fieldset>
      )}

      <p className="rounded-lg border border-ink-600 bg-ink-900 px-4 py-3 text-[14px] text-paper-300">
        Depois de publicada, esta versão <strong className="font-semibold text-paper-100">não pode mais ser editada</strong>. Para mudar de novo, abra um rascunho novo.
      </p>

      {erro && (
        <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-[14px] text-bad">
          {erro}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={aoFechar} disabled={publicando} className="botao-discreto">
          Voltar e revisar
        </button>
        <button type="button" onClick={confirmar} disabled={!podeConfirmar} className="botao-primario">
          {publicando ? 'Publicando…' : `Publicar versão ${impacto.draft_number}`}
        </button>
      </div>
    </div>
  );
}

function Opcao({ marcado, aoMarcar, titulo, texto }: { marcado: boolean; aoMarcar: () => void; titulo: string; texto: string }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
        marcado ? 'border-tramo-400/60 bg-ink-800' : 'border-ink-700 hover:border-ink-600'
      }`}
    >
      <input type="radio" name="politica" checked={marcado} onChange={aoMarcar} className="mt-1 h-4 w-4 accent-tramo-400" />
      <span>
        <span className="block font-semibold text-paper-50">{titulo}</span>
        <span className="mt-0.5 block text-sm text-paper-300">{texto}</span>
      </span>
    </label>
  );
}
