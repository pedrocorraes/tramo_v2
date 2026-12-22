import React, { useState } from 'react';
import { Search, Plus, Edit, Trash2, Archive, RefreshCcw, Mail, Phone, Receipt } from 'lucide-react';
import { Supplier } from '../../services/supplierService';
import CopyContactsButton from '../ui/CopyContactsButton.tsx';
import CopyValueButton from '../ui/CopyValueButton.tsx';
import { formatPhoneBR } from '../../utils/copyContacts.ts';
import Notification, { NotificationType } from '../ui/Notification.tsx';
import { semTiposEscolhidos, tiposDoFornecedor } from '../../utils/cotacoesTipos.ts';
import type { CotacaoSetor } from '../../types/cotacoes.ts';

interface SuppliersListProps {
  suppliers: Supplier[];
  canManage: boolean;
  showArchived: boolean;
  onToggleArchived: () => void;
  onNew: () => void;
  onEdit: (supplier: Supplier) => void;
  onArchive: (supplier: Supplier) => void;
  onUnarchive: (supplier: Supplier) => void;
  onDelete: (supplier: Supplier) => void;
  /** F-1 (V1-30): excluir fornecedor é da gestão, o Gerente incluído */
  canDelete?: boolean;
  /** Item 305, Bloco 43: a lista de setores das Cotações (os nomes dos tipos, pelo id) */
  setores?: CotacaoSetor[];
  /** Item 305 (o fornecedor único, f): a ficha financeira do fornecedor — só para quem lê o Financeiro (sem = sem o botão) */
  onResumo?: (supplier: Supplier) => void;
}

const SuppliersList: React.FC<SuppliersListProps> = ({
  suppliers,
  canManage,
  showArchived,
  onToggleArchived,
  onNew,
  onEdit,
  onArchive,
  onUnarchive,
  onDelete,
  canDelete = false,
  setores = [],
  onResumo,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  // Item 280 (Fase 2): aviso do "Copiar contatos"
  const [copyNotice, setCopyNotice] = useState<{ type: NotificationType; message: string } | null>(null);

  // os tipos de cada fornecedor: os setores escolhidos (com o nome de hoje da lista); sem eles, o texto de antes
  const tiposDe = (s: Supplier) => tiposDoFornecedor({ setor_ids: s.quote_sector_ids, tipo_produto: s.tipo_produto }, setores);
  const filtered = suppliers.filter(s =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    [s.tipo_produto || '', ...tiposDe(s)].join(' ').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-4">
      {/* Item 283.5: no celular o título e os botões ficam um embaixo do outro (antes a página rolava de lado) */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-secondary-500 flex items-center gap-2">
            {showArchived ? (
              <>
                <Archive size={24} className="text-gray-400" /> Fornecedores Arquivados
              </>
            ) : (
              'Fornecedores'
            )}
          </h1>
          <p className="text-gray-400 mt-1">{filtered.length} {showArchived ? (filtered.length === 1 ? 'arquivado' : 'arquivados') : (filtered.length === 1 ? 'cadastrado' : 'cadastrados')}</p>
        </div>

        <div className="flex gap-2 md:gap-3">
          <button
            onClick={onToggleArchived}
            className={`flex-1 md:flex-none justify-center px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border ${showArchived ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}
          >
            <Archive size={18} />
            {showArchived ? 'Voltar aos Ativos' : 'Ver Arquivados'}
          </button>

          {canManage && !showArchived && (
            <button
              onClick={onNew}
              className="flex-1 md:flex-none justify-center bg-primary-500 text-white px-4 py-2 rounded-lg hover:bg-primary-600 transition-colors flex items-center space-x-2 shadow-sm"
            >
              <Plus size={20} /> <span>Novo Fornecedor</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <div className="flex-1 relative">
          <Search size={20} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar fornecedores..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        {/* Item 280 (Fase 2): copia a lista como está na tela (busca aplicada) — contato do fornecedor */}
        <CopyContactsButton
          rows={filtered.map((s) => ({ name: s.contato_nome ? `${s.name} (${s.contato_nome})` : s.name, email: s.contato_email, phone: s.contato_telefone }))}
          onDone={(message, ok) => setCopyNotice({ type: ok ? 'success' : 'warning', message })}
        />
      </div>
      {copyNotice && <Notification type={copyNotice.type} message={copyNotice.message} onClose={() => setCopyNotice(null)} />}

      <div className={`rounded-xl shadow-sm border overflow-hidden ${showArchived ? 'bg-gray-50 border-gray-200 opacity-90' : 'bg-white border-gray-200'}`}>
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            {showArchived ? <Archive size={24} className="mx-auto mb-2 opacity-50" /> : <Search size={24} className="mx-auto mb-2 opacity-50" />}
            <p>
              {suppliers.length === 0
                ? showArchived ? 'Nenhum fornecedor arquivado.' : 'Nenhum fornecedor cadastrado.'
                : 'Nenhum fornecedor encontrado com esse termo.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">Nome</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">Contato</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">Tipos</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-600 text-sm">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-gray-50 transition-colors group">
                    <td className="py-4 px-4">
                      <div className="flex items-center space-x-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center border ${showArchived ? 'bg-gray-200 border-gray-300 text-gray-500' : 'bg-primary-100 border-primary-200 text-primary-700'}`}>
                          <span className="font-bold text-sm">{(supplier.name || '?').charAt(0)}</span>
                        </div>
                        <span className="font-medium text-gray-900">{supplier.name}</span>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-600">
                      {supplier.contato_nome && <div>{supplier.contato_nome}</div>}
                      {supplier.contato_email && (
                        <div className="flex items-center gap-2"><Mail size={14} /> <span className="break-all">{supplier.contato_email}</span><CopyValueButton value={supplier.contato_email} what="e-mail" /></div>
                      )}
                      {supplier.contato_telefone && (
                        <div className="flex items-center gap-2 mt-0.5"><Phone size={14} /> {formatPhoneBR(supplier.contato_telefone)}<CopyValueButton value={formatPhoneBR(supplier.contato_telefone)} what="telefone" /></div>
                      )}
                      {!supplier.contato_nome && !supplier.contato_email && !supplier.contato_telefone && '-'}
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-600">
                      {semTiposEscolhidos({ setor_ids: supplier.quote_sector_ids }) ? (
                        // o fornecedor de antes: o texto dele, até alguém escolher os tipos na lista de setores
                        supplier.tipo_produto ? <span className="text-gray-500" title="Anotado antes — escolha os tipos na lista de setores ao editar">{supplier.tipo_produto}</span> : '-'
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {tiposDe(supplier).map((t) => <span key={t} className="px-1.5 py-0.5 text-xs rounded bg-gray-100 text-gray-700">{t}</span>)}
                        </div>
                      )}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                      {/* Item 305 (f): o que o escritório pagou e recebeu de comissão, por projeto */}
                      {onResumo && (
                        <button
                          onClick={() => onResumo(supplier)}
                          className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Pago e recebido, por projeto"
                        >
                          <Receipt size={18} />
                        </button>
                      )}
                      {canManage && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => (supplier.archived ? onUnarchive(supplier) : onArchive(supplier))}
                            className={`p-2 rounded-lg transition-colors ${supplier.archived ? 'text-primary-500 hover:bg-primary-50' : 'text-orange-400 hover:text-orange-600 hover:bg-orange-50'}`}
                            title={supplier.archived ? 'Desarquivar' : 'Arquivar'}
                          >
                            {supplier.archived ? <RefreshCcw size={18} /> : <Archive size={18} />}
                          </button>
                          {!showArchived && (
                            <button
                              onClick={() => onEdit(supplier)}
                              className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                              title="Editar"
                            >
                              <Edit size={18} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => onDelete(supplier)}
                              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Excluir"
                            >
                              <Trash2 size={18} />
                            </button>
                          )}
                        </div>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SuppliersList;
