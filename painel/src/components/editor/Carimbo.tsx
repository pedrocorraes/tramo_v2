import { Check, FilePlus2, TriangleAlert } from 'lucide-react';
import type { Impact, Plan } from '../../lib/api';
import { data, horaDe } from '../../lib/format';
import { Chip } from '../Chip';
import { Esqueleto } from '../Estados';

// Para onde cada impedimento leva: o campo que resolve.
const ONDE_RESOLVER: Record<string, string> = {
  NO_PRICE: '#preco',
  LIMIT_UNDEFINED: '#limites',
  PACK_EMPTY: '#limites',
  PACK_NO_TARGETS: '#ajustes',
};

// A API escreve alguns impedimentos para quem programa (cita rota). Para quem usa o painel, o texto é este.
const TEXTO_NO_PAINEL: Record<string, string> = {
  PACK_NO_TARGETS: 'Escolha em quais planos o pacote pode ser comprado, em “Ajustes do plano”.',
};

interface Props {
  plano: Plan;
  rascunhoNumero: number | null;
  impacto: Impact | null;
  impactoFalhou: boolean;
  /** O rascunho tem alterações que ainda não foram salvas. */
  sujo: boolean;
  /** Algum campo do rascunho está com valor inválido. */
  invalido: boolean;
  salvando: boolean;
  salvoEm: Date | null;
  abrindo: boolean;
  aoSalvar: () => void;
  aoPublicar: () => void;
  aoDescartar: () => void;
  aoAbrir: () => void;
}

/**
 * O carimbo de prancha: o quadro no canto da folha que diz que desenho é este, em que revisão está e se foi aprovado.
 * Aqui diz a mesma coisa do plano: qual versão está em edição, qual está publicada, o que falta e os botões que
 * decidem. Fica à vista enquanto se rola o formulário.
 */
export function Carimbo(p: Props) {
  const temRascunho = p.rascunhoNumero !== null;
  const pode = temRascunho && !p.sujo && !p.invalido && !!p.impacto?.can_publish;

  return (
    <aside aria-label="Situação e publicação" className="lg:sticky lg:top-[calc(2rem+var(--faixa))]">
      <div className="cartao overflow-hidden">
        <p className="rotulo border-b border-ink-700 px-5 py-3.5">Carimbo de publicação</p>

        <dl className="divide-y divide-ink-700 text-[15px]">
          <Linha rotulo="Plano">
            <span className="text-paper-50">{p.plano.name}</span>
          </Linha>
          <Linha rotulo="Publicada">
            {p.plano.published ? (
              <span>
                Versão <span className="num">{p.plano.published.number}</span>
                <span className="block text-sm text-paper-500">{data(p.plano.published.published_at)}</span>
              </span>
            ) : (
              <span className="text-paper-500">nenhuma ainda</span>
            )}
          </Linha>
          <Linha rotulo="Rascunho">
            {temRascunho ? (
              <span>
                Versão <span className="num">{p.rascunhoNumero}</span>
              </span>
            ) : (
              <span className="text-paper-500">nenhum aberto</span>
            )}
          </Linha>
          {temRascunho && (
            <Linha rotulo="Situação">
              {p.salvando ? (
                <Chip tom="mudo">Salvando…</Chip>
              ) : p.sujo ? (
                <Chip tom="aviso">Não salvo</Chip>
              ) : (
                <span className="flex flex-col items-end gap-1">
                  <Chip tom="ok">Salvo</Chip>
                  {p.salvoEm && <span className="text-sm text-paper-500">às {horaDe(p.salvoEm)}</span>}
                </span>
              )}
            </Linha>
          )}
        </dl>

        <div className="border-t border-ink-700 px-5 py-5">
          {!temRascunho ? (
            <>
              <p className="text-paper-300">
                {p.plano.published
                  ? 'Para mudar preço, limites ou funções, abra um rascunho. Ele começa como cópia da versão publicada e só vale depois de publicado.'
                  : 'Este plano ainda não tem versão nenhuma. Abra um rascunho para preencher preço, limites e funções.'}
              </p>
              <button type="button" onClick={p.aoAbrir} disabled={p.abrindo} className="botao-primario mt-4 w-full">
                <FilePlus2 aria-hidden className="h-4 w-4" />
                {p.abrindo ? 'Abrindo…' : 'Abrir rascunho'}
              </button>
            </>
          ) : (
            <>
              <h2 className="rotulo">Para publicar</h2>
              <div className="mt-3" aria-live="polite">
                {p.sujo ? (
                  <p className="text-sm text-warn">Há alterações sem salvar. Salve o rascunho para atualizar esta lista.</p>
                ) : p.impactoFalhou ? (
                  <p className="text-sm text-bad">Não consegui conferir o que falta. Salve de novo ou recarregue a página.</p>
                ) : !p.impacto ? (
                  <Esqueleto className="h-16 w-full" />
                ) : p.impacto.blocking.length > 0 ? (
                  <ul className="space-y-2.5">
                    {p.impacto.blocking.map((b) => (
                      <li key={b.code} className="flex items-start gap-2.5 text-[14px] text-paper-100">
                        <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                        <span>
                          {TEXTO_NO_PAINEL[b.code] ?? b.message}
                          {ONDE_RESOLVER[b.code] && (
                            <>
                              {' '}
                              <a href={ONDE_RESOLVER[b.code]} className="whitespace-nowrap text-tramo-300 underline underline-offset-2 hover:text-tramo-400">
                                Ir para o campo
                              </a>
                            </>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="flex items-start gap-2.5 text-[14px] text-paper-100">
                    <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                    Nada impede a publicação. Veja “O que muda se publicar” e confirme.
                  </p>
                )}
              </div>

              <div className="mt-5 grid gap-2.5">
                <button type="button" onClick={p.aoSalvar} disabled={!p.sujo || p.invalido || p.salvando} className={p.sujo ? 'botao-primario' : 'botao-discreto'}>
                  {p.salvando ? 'Salvando…' : 'Salvar rascunho'}
                </button>
                <button type="button" onClick={p.aoPublicar} disabled={!pode || p.salvando} className={pode ? 'botao-primario' : 'botao-discreto'}>
                  Revisar e publicar
                </button>
                {p.invalido && <p className="text-sm text-bad">Corrija os campos marcados em vermelho para salvar.</p>}
                <button
                  type="button"
                  onClick={p.aoDescartar}
                  disabled={p.salvando}
                  className="mt-1 rounded-lg px-2 py-2 text-sm text-paper-500 transition-colors hover:text-bad disabled:opacity-50"
                >
                  Descartar este rascunho
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3">
      <dt className="rotulo shrink-0">{rotulo}</dt>
      <dd className="min-w-0 text-right text-paper-100">{children}</dd>
    </div>
  );
}
