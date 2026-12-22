import React, { useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';

// Cotações do projeto (Item 305, Bloco 43; decisão 4 do Pedro, 12/11/2026): "+ Novo setor" dentro do projeto — o setor
// entra na LISTA DO ESCRITÓRIO (fica fixo e aparece nos outros projetos, também nos antigos, que podem ocultá-lo). Quem
// grava é a aba (onCriar), que confere antes se o nome já está na lista (e, se estiver oculto neste projeto, oferece
// mostrar).

interface Props {
  /** devolve true quando criou (o campo é limpo) */
  onCriar: (nome: string) => Promise<boolean>;
}

const NovoSetorForm: React.FC<Props> = ({ onCriar }) => {
  const [nome, setNome] = useState('');
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || salvando) return;
    setSalvando(true);
    try {
      const ok = await onCriar(nome.trim());
      if (ok) setNome('');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="flex flex-col sm:flex-row gap-2">
      <input
        type="text"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        placeholder="Novo setor — ex.: Serralheria, Paisagismo, Automação…"
        className="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:ring-2 focus:ring-primary-500 outline-none"
        maxLength={60}
        aria-label="Nome do novo setor"
      />
      <button
        type="submit"
        disabled={!nome.trim() || salvando}
        className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
      >
        {salvando ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Novo setor
      </button>
    </form>
  );
};

export default NovoSetorForm;
