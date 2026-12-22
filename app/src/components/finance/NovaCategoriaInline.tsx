import React, { useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { categoryService, type Categoria } from '../../services/categoryService.ts';
import { categoryNameSimilarKey } from '../../utils/financeCategories.ts';
import { systemDialogs } from '../../utils/systemDialogs.ts';
import { humanizeDbMessage } from '../../utils/dbRoleMessage.ts';

// R1 (ajustes do Ralph, 09/11/2026): a caixinha do "+ Nova categoria" dentro do Novo Projeto e da Proposta Rápida — o
// mesmo desenho do "Novo cliente" do Novo Projeto (Item 274.16). Só o nome; o resto são os padrões da janela "Nova
// Categoria" de Financeiro › Categorias: categoria PRINCIPAL de receita, linha "Receita bruta" da DRE, cor e ícone padrão
// (categoryService.createCategory). Quem mostra a caixinha decide quem a vê: só quem o banco deixa gravar categoria
// (owner e admin — regra "Management manage categories"). Nome igual ou parecido com uma categoria que já existe
// (maiúsculas, acentos, pontuação, plural simples — a regra do Item 272.29) oferece usar a existente; nunca cria em dobro.

interface NovaCategoriaInlineProps {
  /** as categorias principais de receita que já existem — para a conferência do nome */
  existentes: Categoria[];
  /** a categoria criada (ou a existente escolhida) — quem chama a seleciona no campo e relê a lista */
  onCreated: (categoria: Categoria) => void;
  onCancel: () => void;
}

// os padrões da janela "Nova Categoria" de Financeiro › Categorias (corPadrao da receita, ícone e dreGroupPadrao)
const COR_RECEITA = '#10B981';
const ICONE_PADRAO = 'Circle';
const DRE_RECEITA = 'receita_bruta';

const NovaCategoriaInline: React.FC<NovaCategoriaInlineProps> = ({ existentes, onCreated, onCancel }) => {
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [parecida, setParecida] = useState<Categoria | null>(null);

  const salvar = async () => {
    const n = nome.trim();
    if (!n) { setErro('Informe o nome da categoria.'); return; }
    const chave = categoryNameSimilarKey(n);
    const igual = chave ? existentes.find(c => categoryNameSimilarKey(c.name) === chave) : undefined;
    if (igual) { setParecida(igual); return; }

    setSalvando(true);
    setErro(null);
    try {
      const res = await categoryService.createCategory(n, 'receita', ICONE_PADRAO, COR_RECEITA, null, false, false, DRE_RECEITA);
      if (!res.success || !res.data) {
        // o texto do banco fala em "owner/admin": passa pelos nomes dos papéis em vigor
        await systemDialogs.alert(`Não foi possível criar a categoria. ${humanizeDbMessage(res.error) || 'Tente de novo.'}`);
        return;
      }
      onCreated(res.data); // alreadyExisted (nome igual já gravado) só seleciona a existente
    } finally {
      setSalvando(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); if (!parecida && !salvando) void salvar(); }
    if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
  };

  return (
    <div className="mt-2 p-4 border border-primary-200 bg-primary-50/40 rounded-lg space-y-3">
      <p className="text-sm font-semibold text-gray-800">Nova categoria de receita</p>
      <div>
        <label className="block text-xs font-semibold text-gray-600 mb-1">Nome *</label>
        <input
          type="text"
          autoFocus
          value={nome}
          onChange={(e) => { setNome(e.target.value); setParecida(null); setErro(null); }}
          onKeyDown={onKeyDown}
          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-sm"
          placeholder="Ex: Projeto de Paisagismo"
        />
        <p className="text-xs text-gray-500 mt-1">Entra em Financeiro › Categorias como categoria principal, na linha Receita bruta da DRE.</p>
      </div>
      {erro && <p className="text-xs text-red-600 font-medium">{erro}</p>}
      {parecida ? (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
          <p className="text-sm text-amber-800">
            Já existe a categoria <strong>{parecida.name}</strong>. Usar essa?
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onCreated(parecida)}
              className="px-3 py-1.5 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700"
            >
              Usar a existente
            </button>
            <button
              type="button"
              onClick={() => setParecida(null)}
              className="px-3 py-1.5 text-sm font-medium text-gray-500 hover:text-gray-700"
            >
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={salvando}
            onClick={onCancel}
            className="px-3 py-1.5 text-sm font-medium border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={salvando || !nome.trim()}
            onClick={() => void salvar()}
            className="px-3 py-1.5 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 flex items-center gap-2"
          >
            {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Salvar categoria
          </button>
        </div>
      )}
    </div>
  );
};

export default NovaCategoriaInline;
