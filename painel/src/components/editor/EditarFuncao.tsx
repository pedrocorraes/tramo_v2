import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Pencil } from 'lucide-react';
import { ApiError, updateResource } from '../../lib/api';
import { EFEITO, porModulo, ROTINAS } from '../../lib/modulos';
import { Dialogo } from '../Dialogo';

export interface TextoDaFuncao {
  key: string;
  label: string;
  description: string;
}

function Formulario({ funcao, aoSalvar, aoFechar, setOcupado, ocupado }: { funcao: TextoDaFuncao; aoSalvar: (novo: TextoDaFuncao) => void; aoFechar: () => void; ocupado: boolean; setOcupado: (v: boolean) => void }) {
  const [nome, setNome] = useState(funcao.label);
  const [oQueE, setOQueE] = useState(funcao.description);
  const [erro, setErro] = useState('');
  const rotina = ROTINAS[funcao.key];
  const modulo = porModulo([funcao]).find((m) => m.funcoes.length)?.nome;
  const igual = nome.trim() === funcao.label && oQueE.trim() === funcao.description;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    // no React o evento ainda sobe até o formulário do plano: salvar o texto não pode salvar o plano
    e.stopPropagation();
    if (!nome.trim()) return setErro('Informe o nome da função.');
    setOcupado(true);
    setErro('');
    try {
      const novo = await updateResource(funcao.key, { label: nome.trim(), description: oQueE.trim() });
      setOcupado(false);
      aoSalvar({ key: funcao.key, label: novo.label, description: novo.description });
    } catch (falha) {
      setOcupado(false);
      setErro(falha instanceof ApiError ? falha.message : 'Não foi possível salvar. Tente de novo.');
    }
  };

  return (
    <form onSubmit={salvar} className="space-y-4">
      <div>
        <label htmlFor="funcao-nome" className="rotulo">Descrição</label>
        <input id="funcao-nome" value={nome} maxLength={80} autoComplete="off" disabled={ocupado} onChange={(e) => setNome(e.target.value)} className="campo mt-2 w-full" />
      </div>
      <div>
        <label htmlFor="funcao-texto" className="rotulo">Funcionalidade</label>
        <textarea id="funcao-texto" value={oQueE} maxLength={240} rows={3} disabled={ocupado} onChange={(e) => setOQueE(e.target.value)} className="campo mt-2 w-full" />
      </div>
      <div>
        <label htmlFor="funcao-rotina" className="rotulo">Rotina (operação no front)</label>
        <textarea id="funcao-rotina" value={rotina?.rotina ?? 'Ainda não informada'} disabled rows={(rotina?.rotina.length ?? 0) > 46 ? 2 : 1} aria-describedby="funcao-onde funcao-efeito" className="campo num mt-2 w-full cursor-not-allowed resize-none text-sm opacity-60" />
        {rotina && <p id="funcao-onde" className="mt-2 text-sm text-paper-300">Na tela: {rotina.onde}</p>}
        <p id="funcao-efeito" className={`mt-1 text-sm ${rotina?.trava === 'nenhuma' ? 'text-warn' : 'text-paper-500'}`}>
          {rotina ? EFEITO[rotina.trava] : 'Esta chave é nova no catálogo.'}
        </p>
        <p className="mt-1 text-sm text-paper-500">
          Módulo {modulo} · chave <span className="num">{funcao.key}</span>
        </p>
      </div>
      <p className="border-t border-ink-700 pt-4 text-sm text-paper-300">Os textos valem para todos os planos e seguem para o app sem publicar de novo.</p>
      {erro && <p role="alert" className="text-sm text-bad">{erro}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={aoFechar} disabled={ocupado} className="botao-discreto">Cancelar</button>
        <button type="submit" disabled={ocupado || igual} className="botao-primario">{ocupado ? 'Salvando…' : 'Salvar textos'}</button>
      </div>
    </form>
  );
}

/** Edita o nome e o "o que é" de uma função. A rotina afetada é programada no Tramo: aparece só para consulta. */
export function EditarFuncao({ funcao, aoSalvar, aoFechar }: { funcao: TextoDaFuncao | null; aoSalvar: (novo: TextoDaFuncao) => void; aoFechar: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  // fora do formulário do plano: um formulário não pode ficar dentro de outro
  return createPortal(
    <Dialogo aberto={!!funcao} aoFechar={aoFechar} titulo="Editar função" ocupado={ocupado}>
      {funcao && <Formulario key={funcao.key} funcao={funcao} aoSalvar={aoSalvar} aoFechar={aoFechar} ocupado={ocupado} setOcupado={setOcupado} />}
    </Dialogo>,
    document.body,
  );
}

export function BotaoEditarFuncao({ nome, aoEditar }: { nome: string; aoEditar: () => void }) {
  return (
    <button type="button" onClick={aoEditar} aria-label={`Editar os textos de ${nome}`} title="Editar os textos" className="shrink-0 rounded p-1 text-paper-500 transition-colors hover:bg-ink-800 hover:text-tramo-300">
      <Pencil aria-hidden className="h-3.5 w-3.5" />
    </button>
  );
}
