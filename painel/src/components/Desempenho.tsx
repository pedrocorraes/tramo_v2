import { useState } from 'react';
import { numero } from '../lib/format';
import { bytes, mega, ms, porcento, quantos, tempoLigado, useMedidor, type Desempenho as Dados, type NomeDoPrograma, type Periodo, type ProgramaMedido } from '../lib/medidor';
import { BarraDoMedidor } from './BarraDoMedidor';
import { ErroTela, Esqueleto } from './Estados';
import { Linhas } from './Linhas';

/** Os mesmos nomes da aba Situação. */
const NOME: Record<NomeDoPrograma, string> = {
  api: 'API do Tramo',
  admin: 'API do painel',
  web: 'FrontEnd VPS',
  postgres: 'Banco de dados',
  redis: 'Redis',
  sendmail: 'Servidor SMTP',
  audit: 'Registros para Auditoria',
  mailpit: 'MailPit',
  medidor: 'Medidor de Desempenho',
};
const ESTADO = { ok: ['No ar', 'bg-ok'], lento: ['Lento', 'bg-warn'], fora: ['Fora do ar', 'bg-bad'] } as const;

const COLUNAS = 'grid grid-cols-[minmax(0,1fr)_88px_52px_68px] items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_86px_48px_70px_72px]';

function LinhaDaLista({ nome, estado, cpu, memoria, resposta, escolhida, aoEscolher }: { nome: string; estado: ProgramaMedido['estado']; cpu: string; memoria: string; resposta: string; escolhida: boolean; aoEscolher: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={escolhida}
        onClick={aoEscolher}
        className={`${COLUNAS} w-full px-3 py-[7px] text-left text-sm transition-colors ${escolhida ? 'bg-ink-700 text-paper-50' : 'text-paper-100 hover:bg-ink-800'}`}
      >
        <span className="font-medium sm:truncate">{nome}</span>
        <span className="flex items-center gap-2 whitespace-nowrap text-paper-300">
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${ESTADO[estado][1]}`} />
          {ESTADO[estado][0]}
        </span>
        <span className="num text-right text-[13px]">{cpu}</span>
        <span className="num whitespace-nowrap text-right text-[13px]">{memoria}</span>
        <span className="num hidden whitespace-nowrap text-right text-[13px] sm:block">{resposta}</span>
      </button>
    </li>
  );
}

/** O que dizer do programa escolhido, acima dos gráficos. */
function resumoDoPrograma(p: ProgramaMedido, lidoEm: string): string {
  const partes: string[] = [];
  if (p.estado === 'fora') partes.push('não responde às duas últimas conferências');
  else if (p.desde) partes.push(`ligado há ${tempoLigado((Date.parse(lidoEm) - Date.parse(p.desde)) / 1000)}`);
  if (p.reinicios) partes.push(p.reinicios === 1 ? 'caiu e voltou sozinho 1 vez desde a publicação' : `caiu e voltou sozinho ${p.reinicios} vezes desde a publicação`);
  if (p.limite) partes.push(`pode usar até ${bytes(p.limite)} de memória`);
  if (p.nome === 'medidor') partes.push('é quem mede: veja aqui quanto ele mesmo pesa');
  return partes.join(' · ');
}

export function Desempenho({ ativo }: { ativo: boolean }) {
  const [periodo, setPeriodo] = useState<Periodo>('1h');
  const [de, setDe] = useState<'servidor' | NomeDoPrograma>('servidor');
  const [sobre, setSobre] = useState<number | null>(null);
  const { dados, trocando, erro, recarregar } = useMedidor<Dados>(`/desempenho?periodo=${periodo}&de=${de}`, ativo);

  if (!dados) return erro ? <ErroTela erro={erro} aoTentar={recarregar} /> : <Esqueleto className="h-96" />;

  const { servidor: s, programas, api, historico } = dados;
  const p = programas.find((x) => x.nome === de);
  const g = { historico, sobre, aoPassar: setSobre };
  const semUso = 'O servidor ainda não informou';

  return (
    <div>
      <BarraDoMedidor periodo={periodo} aoMudar={setPeriodo} em={dados.em} erro={erro} assunto="desempenho" />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)]">
        <section aria-label="Programas" className="cartao overflow-hidden">
          <div className={`${COLUNAS} rotulo border-b border-ink-700 px-3 py-2.5 !text-[12px] !tracking-[0.08em]`}>
            <span>Programa</span>
            <span>Situação</span>
            <span className="text-right" title="Processador: parte do servidor inteiro que o programa usa">
              Proc.
            </span>
            <span className="text-right">Memória</span>
            <span className="hidden text-right sm:block">Resposta</span>
          </div>
          <ul className="divide-y divide-ink-700/60">
            <LinhaDaLista nome="Servidor VPS" estado="ok" cpu={porcento(s.cpu)} memoria={porcento(s.memoria)} resposta="—" escolhida={de === 'servidor'} aoEscolher={() => setDe('servidor')} />
            {programas.map((x) => (
              <LinhaDaLista key={x.nome} nome={NOME[x.nome]} estado={x.estado} cpu={porcento(x.cpu)} memoria={bytes(x.memoria)} resposta={ms(x.resposta)} escolhida={de === x.nome} aoEscolher={() => setDe(x.nome)} />
            ))}
          </ul>
        </section>

        <section aria-label="Gráficos" className={`min-w-0 transition-opacity ${trocando ? 'opacity-60' : ''}`} aria-busy={trocando}>
          <h2 className="text-[17px] font-semibold">{p ? NOME[p.nome] : 'Servidor VPS'}</h2>
          <p className="mb-2 mt-0.5 min-h-5 text-sm text-paper-300">
            {p
              ? resumoDoPrograma(p, dados.em)
              : [s.nucleos && `${s.nucleos} ${s.nucleos === 1 ? 'núcleo' : 'núcleos'} de processador`, s.memoria_total && `${bytes(s.memoria_total)} de memória`, s.disco_livre && `${bytes(s.disco_livre)} livres no disco`, s.ligado_ha && `ligado há ${tempoLigado(s.ligado_ha)}`]
                  .filter(Boolean)
                  .join(' · ')}
          </p>
          {/* troca de assunto com a resposta anterior ainda na tela: os gráficos esperam as séries certas */}
          {trocando && !(historico.series.cpu && (de === 'servidor') === 'disco' in historico.series) ? (
            <Esqueleto className="h-72" />
          ) : !p ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Linhas titulo="Processador" agora={porcento(s.cpu)} linhas={[{ serie: 'cpu', nome: 'Processador' }]} formato={porcento} maximo={100} nota="Acima de 80% por muito tempo, falta servidor" {...g} />
              <Linhas titulo="Memória" agora={porcento(s.memoria)} linhas={[{ serie: 'memoria', nome: 'Memória' }]} formato={porcento} maximo={100} nota={`${bytes(s.memoria_usada)} em uso`} {...g} />
              <Linhas titulo="Espaço em disco" agora={porcento(s.disco)} linhas={[{ serie: 'disco', nome: 'Disco' }]} formato={porcento} maximo={100} nota={`${bytes(s.disco_livre)} livres`} {...g} />
              <Linhas titulo="Movimento do disco" agora={`${quantos((s.leitura ?? 0) + (s.gravacao ?? 0))} MB/s`} linhas={[{ serie: 'leitura', nome: 'Leitura' }, { serie: 'gravacao', nome: 'Gravação', segunda: true }]} formato={(n) => `${quantos(n)} MB/s`} {...g} />
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Linhas titulo="Processador" agora={porcento(p.cpu)} linhas={[{ serie: 'cpu', nome: 'Processador' }]} formato={porcento} minimo={5} nota={p.cpu === null ? semUso : 'Parte do servidor inteiro'} {...g} />
              <Linhas titulo="Memória" agora={bytes(p.memoria)} linhas={[{ serie: 'memoria', nome: 'Memória' }]} formato={mega} minimo={10} nota={p.memoria === null ? semUso : p.limite ? `${porcento((100 * p.memoria) / p.limite)} do que ele pode usar` : 'Sem limite próprio'} {...g} />
              {p.nome === 'api' && 'por_minuto' in historico.series ? (
                <>
                  <Linhas titulo="Pedidos por minuto" agora={api ? numero(api.por_minuto) : '—'} linhas={[{ serie: 'por_minuto', nome: 'Pedidos' }]} formato={(n) => quantos(n)} minimo={10} nota={api ? `${numero(api.pedidos_hora)} na última hora, ${api.erros_hora === 0 ? 'nenhum com erro' : `${numero(api.erros_hora)} com erro`}` : 'O registro da API não pôde ser lido'} {...g} />
                  <Linhas titulo="Tempo dos pedidos" agora={ms(api?.media ?? null)} linhas={[{ serie: 'media', nome: 'Média' }, { serie: 'p95', nome: '95% ficam abaixo de', segunda: true }]} formato={ms} minimo={50} {...g} />
                </>
              ) : (
                p.nome !== 'medidor' && (
                  <>
                    <Linhas titulo="Tempo de resposta" agora={ms(p.resposta)} linhas={[{ serie: 'resposta', nome: 'Resposta' }]} formato={ms} minimo={5} nota="Uma pergunta simples, a cada 10 segundos" {...g} />
                    <Linhas titulo="No ar" agora={p.estado === 'fora' ? 'não' : 'sim'} linhas={[{ serie: 'no_ar', nome: 'No ar' }]} formato={porcento} maximo={100} nota="Quantas perguntas ele respondeu" {...g} />
                  </>
                )
              )}
            </div>
          )}
          {p?.nome === 'api' && api && api.rotas.length > 0 && (
            <details className="cartao mt-3 px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-paper-100">Os pedidos mais demorados da última hora</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-paper-500">
                      <th className="py-1 pr-3 font-medium">Pedido</th>
                      <th className="py-1 pl-3 text-right font-medium">Vezes</th>
                      <th className="py-1 pl-3 text-right font-medium">Média</th>
                      <th className="py-1 pl-3 text-right font-medium">No banco</th>
                      <th className="py-1 pl-3 text-right font-medium">Maior</th>
                    </tr>
                  </thead>
                  <tbody>
                    {api.rotas.map((r) => (
                      <tr key={r.rota} className="border-t border-ink-700">
                        <td className="num break-all py-1.5 pr-3 text-[13px]">{r.rota}</td>
                        <td className="num whitespace-nowrap py-1.5 pl-3 text-right">{numero(r.pedidos)}</td>
                        <td className="num whitespace-nowrap py-1.5 pl-3 text-right">{ms(r.media)}</td>
                        <td className="num whitespace-nowrap py-1.5 pl-3 text-right">{ms(r.banco)}</td>
                        <td className="num whitespace-nowrap py-1.5 pl-3 text-right">{ms(r.maior)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </section>
      </div>
    </div>
  );
}
