import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { LinhaFuncao } from './Campos';
import { BotaoEditarFuncao, EditarFuncao, type TextoDaFuncao } from './EditarFuncao';
import { listResources, type VersionResource } from '../../lib/api';
import { acha, EFEITO, EM_BREVE, porModulo, ROTINAS, semTrava, textoDeBusca } from '../../lib/modulos';
import { useAsync } from '../../lib/useAsync';

/**
 * As funções do plano separadas por módulo, com localizador. O que está em todos os planos fica recolhido em cada módulo:
 * não há o que marcar, mas os textos se editam e a busca acha.
 */
export function FuncoesPorModulo({ funcoes: doPlano, ligadas, aoMudar }: { funcoes: VersionResource[]; ligadas: Record<string, boolean>; aoMudar: (novo: Record<string, boolean>) => void }) {
  const [busca, setBusca] = useState('');
  const buscando = busca.trim() !== '';

  // os textos salvos aqui valem na hora, sem recarregar o plano (recarregar perderia o que ainda não foi salvo nele)
  const [textos, setTextos] = useState<Record<string, TextoDaFuncao>>({});
  const [editando, setEditando] = useState<TextoDaFuncao | null>(null);

  const { data: catalogo } = useAsync(listResources, 'recursos');
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});

  const modulos = porModulo(doPlano.map((f) => ({ ...f, ...textos[f.key] })));
  const fixas = porModulo((catalogo ?? []).filter((r) => r.kind === 'fixed').map((f) => ({ ...f, ...textos[f.key] })));
  const editar = (f: TextoDaFuncao) => setEditando({ key: f.key, label: f.label, description: f.description });

  const visiveis = modulos
    .map((m) => ({
      nome: m.nome,
      todas: m.funcoes,
      linhas: m.funcoes.filter((f) => !buscando || acha(textoDeBusca(f, m.nome), busca)),
      fixas: (fixas.find((x) => x.nome === m.nome)?.funcoes ?? []).filter((f) => !buscando || acha(textoDeBusca(f, m.nome), busca)),
    }))
    .filter((m) => m.linhas.length || m.fixas.length);
  const emBreve = EM_BREVE.filter((n) => !buscando || acha(`${n} em breve`, busca));
  const chavesVisiveis = visiveis.flatMap((m) => m.linhas.map((f) => f.key));

  const marcar = (chaves: string[], valor: boolean) => aoMudar({ ...ligadas, ...Object.fromEntries(chaves.map((k) => [k, valor])) });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-paper-500" />
          <input
            type="text"
            role="searchbox"
            aria-label="Localizar função"
            placeholder="Localizar função: digite o nome"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setBusca('');
              if (e.key === 'Enter') e.preventDefault();
            }}
            className="campo w-full py-1.5 pl-9 pr-9"
          />
          {busca && (
            <button type="button" onClick={() => setBusca('')} aria-label="Limpar a busca" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-paper-500 hover:text-paper-100">
              <X aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
        <button type="button" disabled={!chavesVisiveis.length} onClick={() => marcar(chavesVisiveis, true)} className="botao-discreto px-3 py-1.5 text-sm">
          {buscando ? 'Ligar as achadas' : 'Ligar todas'}
        </button>
        <button type="button" disabled={!chavesVisiveis.length} onClick={() => marcar(chavesVisiveis, false)} className="botao-discreto px-3 py-1.5 text-sm">
          {buscando ? 'Desligar as achadas' : 'Desligar todas'}
        </button>
      </div>

      {!visiveis.length && !emBreve.length && (
        <p role="status" className="cartao px-5 py-4 text-paper-300">
          Nenhuma função com “{busca.trim()}”.
        </p>
      )}

      <div className="gap-3 xl:columns-2">
        {visiveis.map((m) => {
          const marcadas = m.todas.filter((f) => ligadas[f.key]).length;
          const mostraFixas = buscando || !!abertos[m.nome];
          return (
            <section key={m.nome} aria-label={m.nome} className="mb-2 break-inside-avoid rounded-lg border border-ink-700 bg-ink-850">
              <h3 className="flex items-baseline justify-between gap-3 border-b border-ink-700 px-3 py-1">
                <span className="rotulo whitespace-nowrap">{m.nome}</span>
                <span className="num ml-auto whitespace-nowrap text-[13px] text-paper-500">
                  {!buscando && m.fixas.length > 0 && (
                    <>
                      <button
                        type="button"
                        aria-expanded={mostraFixas}
                        title={'Em todos os planos: ' + m.fixas.map((f) => f.label).join(' · ')}
                        onClick={() => setAbertos((a) => ({ ...a, [m.nome]: !a[m.nome] }))}
                        className="underline decoration-ink-600 underline-offset-4 hover:text-paper-100"
                      >
                        {mostraFixas ? 'recolher ' : '+'}{m.fixas.length} em todos
                      </button>
                      {' · '}
                    </>
                  )}
                  {marcadas} de {m.todas.length}
                </span>
              </h3>
              {m.linhas.length > 0 && (
                <ul className="py-0.5">
                  {m.linhas.map((f) => (
                    <LinhaFuncao
                      key={f.key}
                      recurso={f}
                      ligada={!!ligadas[f.key]}
                      aoMudar={(v) => marcar([f.key], v)}
                      aoEditar={() => editar(f)}
                      nota={semTrava(f.key) ? { texto: 'sem trava', ajuda: EFEITO.nenhuma, alerta: !ligadas[f.key] } : undefined}
                    />
                  ))}
                </ul>
              )}
              {mostraFixas && m.fixas.length > 0 && (
                <ul className="border-t border-ink-700 py-0.5">
                  {m.fixas.map((f) => (
                    <li key={f.key} title={[f.description, ROTINAS[f.key]?.rotina].filter(Boolean).join(' ')} className="flex items-center gap-2 px-3 py-[3px]">
                      <span className="min-w-0 flex-1 truncate text-paper-300">
                        {f.label}
                        {f.description && <span className="ml-2 text-[13px] text-paper-500">{f.description}</span>}
                      </span>
                      <span className="shrink-0 text-[13px] text-paper-500">em todos</span>
                      <BotaoEditarFuncao nome={f.label} aoEditar={() => editar(f)} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {emBreve.length > 0 && (
        <p className="text-[13px] text-paper-500" title={emBreve.join(' · ')}>
          <span className="text-paper-300">Em breve (ainda não existem no Tramo):</span> {buscando ? emBreve.join(' · ') : `${emBreve.length} funções. Busque “em breve” para ver.`}
        </p>
      )}

      <EditarFuncao
        funcao={editando}
        aoFechar={() => setEditando(null)}
        aoSalvar={(novo) => {
          setTextos((t) => ({ ...t, [novo.key]: novo }));
          setEditando(null);
        }}
      />
    </div>
  );
}
