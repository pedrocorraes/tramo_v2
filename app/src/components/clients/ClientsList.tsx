import React, { useState } from "react";
import CopyContactsButton from "../ui/CopyContactsButton.tsx";
import CopyValueButton from "../ui/CopyValueButton.tsx";
import Notification, { NotificationType } from "../ui/Notification.tsx";
import { formatPhoneBR } from "../../utils/copyContacts.ts";
import { useViewMemory } from "../../hooks/useViewMemory.ts";
import {
  Plus,
  Search,
  Phone,
  Mail,
  Edit,
  Trash2,
  Eye,
  Archive,
  RefreshCcw,
} from "lucide-react";

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  projects: number;
  status: string;
  fullData?: unknown;
  archived?: boolean;
  /** Item 266 (R7): "Ativo", "Lead" ou "Antigo", pelos projetos do cliente (a coluna status do banco é sempre 'Ativo') */
  phaseLabel?: string;
}

interface ClientsListProps {
  clients: Client[];
  onNewClient: () => void;
  /** Item 299 (D2): a página confere projetos e financeiro e abre as janelas do Tramo */
  onDeleteClient: (client: Client) => Promise<void>;
  /** F-1 (V1-30): excluir cliente é da gestão, o Gerente incluído */
  canDeleteClients?: boolean;
  onViewClient: (clientId: string) => void;
  onEditClient: (clientId: string) => void;
  onArchiveClient: (client: Client) => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  title?: string;
  subtitle?: string;
  hideHeader?: boolean;
  /** Item 300 (R4-16): o texto da lista vazia da aba ("Nenhum lead em negociação.") */
  emptyText?: string;
}

const ClientsList: React.FC<ClientsListProps> = ({
  clients = [],
  onNewClient,
  onDeleteClient,
  onViewClient,
  onEditClient,
  onArchiveClient,
  showArchived,
  onToggleArchived,
  title,
  subtitle,
  hideHeader = false,
  canDeleteClients = false,
  emptyText,
}) => {
  const [searchTerm, setSearchTerm] = useViewMemory("clientes:busca", ""); // Item 304: volta com a busca feita
  // Item 280 (Fase 2): aviso do "Copiar contatos"
  const [copyNotice, setCopyNotice] = useState<{ type: NotificationType; message: string } | null>(null);


  const safeClients = Array.isArray(clients) ? clients : [];

  const normalizeText = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  const normalizedSearchTerm = normalizeText(searchTerm);

  const filteredClients = safeClients.filter(
    (client) =>
      normalizeText(client.name || "").includes(normalizedSearchTerm) ||
      normalizeText(client.email || "").includes(normalizedSearchTerm) ||
      (client.phone || "").includes(searchTerm),
  );


  return (
    <div className="space-y-6">
      {/* Header e Busca — opcional, controlado pelo pai */}
      {!hideHeader && (
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-secondary-500 flex items-center gap-2">
              {showArchived ? (
                <>
                  <Archive size={24} className="text-gray-400" /> Clientes
                  Arquivados
                </>
              ) : (
                title || "Clientes Ativos"
              )}
            </h1>
            <p className="text-gray-400 mt-1">
              {subtitle || `${safeClients.length} ${safeClients.length === 1 ? 'cadastrado' : 'cadastrados'}`}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onToggleArchived}
              className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 font-medium border ${showArchived ? "bg-gray-800 text-white border-gray-800" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}
            >
              <Archive size={18} />
              {showArchived ? "Voltar aos Ativos" : "Ver Arquivados"}
            </button>

            {!showArchived && (
              <button
                onClick={onNewClient}
                className="bg-primary-500 text-white px-4 py-2 rounded-lg hover:bg-primary-600 transition-colors flex items-center space-x-2 shadow-sm"
              >
                <Plus size={20} /> <span>Novo Cliente</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <div className="flex-1 relative">
          <Search
            size={20}
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
          />
          <input
            type="text"
            placeholder="Buscar clientes..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        {/* Item 300 (R4-16): saiu o botão "Filtros", que não fazia nada (as abas e a busca já filtram) */}
        {/* Item 280 (Fase 2): copia a lista como está na tela (busca aplicada) */}
        <CopyContactsButton
          rows={filteredClients.map((c) => ({ name: c.name, email: c.email, phone: c.phone }))}
          onDone={(message, ok) => setCopyNotice({ type: ok ? "success" : "warning", message })}
        />
      </div>
      {copyNotice && <Notification type={copyNotice.type} message={copyNotice.message} onClose={() => setCopyNotice(null)} />}

      {/* Tabela */}
      <div
        className={`rounded-xl shadow-sm border overflow-hidden ${showArchived ? "bg-gray-50 border-gray-200 opacity-90" : "bg-white border-gray-200"}`}
      >
        {filteredClients.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            {showArchived ? (
              <Archive size={24} className="mx-auto mb-2 opacity-50" />
            ) : (
              <Search size={24} className="mx-auto mb-2 opacity-50" />
            )}
            <p>
              {safeClients.length === 0
                ? showArchived
                  ? "Nenhum cliente arquivado."
                  : emptyText || "Nenhum cliente ativo."
                : "Nenhum cliente encontrado com esse termo."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px]">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">
                    Nome
                  </th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">
                    Contato
                  </th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">
                    Projetos
                  </th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-600 text-sm">
                    Status
                  </th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-600 text-sm">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredClients.map((client) => (
                  <tr
                    key={client.id}
                    className="hover:bg-gray-50 transition-colors group"
                  >
                    <td className="py-4 px-4">
                      <div className="flex items-center space-x-3">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center border ${showArchived ? "bg-gray-200 border-gray-300 text-gray-500" : "bg-primary-100 border-primary-200 text-primary-700"}`}
                        >
                          <span className="font-bold text-sm">
                            {(client.name || "?").charAt(0)}
                          </span>
                        </div>
                        <button
                          onClick={() => onViewClient(client.id)}
                          className="font-medium text-gray-900 hover:text-primary-600 text-left block"
                        >
                          {client.name}
                        </button>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-600">
                      <div className="flex items-center gap-2">
                        <Mail size={14} /> <span className="break-all">{client.email || "-"}</span>
                        <CopyValueButton value={client.email} what="e-mail" />
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        {/* Item 300 (R4-16): telefone com máscara (antes só os dígitos) */}
                        <Phone size={14} /> {client.phone ? formatPhoneBR(client.phone) : "-"}
                        <CopyValueButton value={formatPhoneBR(client.phone)} what="telefone" />
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                        {client.projects}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${client.archived || client.phaseLabel === "Antigo" ? "bg-gray-100 text-gray-600 border-gray-300" : client.phaseLabel === "Lead" ? "bg-amber-50 text-amber-700 border-amber-200" : "bg-green-100 text-green-800 border-green-200"}`}
                      >
                        {client.archived
                          ? "Arquivado"
                          : client.phaseLabel || client.status || "Ativo"}
                      </span>
                    </td>

                    <td className="py-4 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => onArchiveClient(client)}
                          className={`p-2 rounded-lg transition-colors ${client.archived ? "text-primary-500 hover:bg-primary-50" : "text-orange-400 hover:text-orange-600 hover:bg-orange-50"}`}
                          title={client.archived ? "Desarquivar" : "Arquivar"}
                        >
                          {client.archived ? (
                            <RefreshCcw size={18} />
                          ) : (
                            <Archive size={18} />
                          )}
                        </button>

                        <button
                          onClick={() => onViewClient(client.id)}
                          className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Ver Detalhes"
                        >
                          <Eye size={18} />
                        </button>
                        <button
                          onClick={() => onEditClient(client.id)}
                          className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                          title="Editar"
                        >
                          <Edit size={18} />
                        </button>
                        {canDeleteClients && (
                          <button
                            onClick={() => void onDeleteClient(client)}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Excluir"
                          >
                            <Trash2 size={18} />
                          </button>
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

export default ClientsList;
