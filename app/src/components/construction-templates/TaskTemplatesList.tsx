import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { projectTemplateService } from "../../services/projectTemplateService";
import { sessionService } from "../../services/sessionService.ts";
import { Plus, Edit, Trash2, Loader2, Copy, Lock, EyeOff, Eye, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { useUserRole } from "../../hooks/useUserRole.ts";
import TemplateModal from "../projects/modals/TemplateModal";
import { useSystemDialog } from "../../hooks/useSystemDialog.tsx";
import { systemDialogs } from '../../utils/systemDialogs.ts';

interface TemplateWithColumns {
  id: string;
  name: string;
  description: string;
  is_system: boolean;
  real_columns?: string[];
}

interface HiddenTemplate {
  template_id: string;
  name: string;
  hidden_at: string;
}

// Normaliza timestamp do banco ('2026-04-15 12:00:00+00', com espaço)
// antes de parsear — mesma técnica documentada no CLAUDE.md (parseDateSafe),
// aqui só pra exibir a data de ocultação, sem depender do util completo.
const formatHiddenDate = (raw: string) => {
  try {
    return format(parseISO(raw.replace(" ", "T")), "dd/MM/yyyy");
  } catch {
    return raw;
  }
};

const TaskTemplatesList: React.FC = () => {
  const navigate = useNavigate();
  const role = useUserRole();
  // Feature de ocultar template de sistema (botão Ocultar, tela Modelos
  // Ocultos, Restaurar) é manager+ — mesmo gate já usado em todo o resto do
  // app pra essa faixa de permissão (Sidebar.tsx canAccessManagement/
  // canAccessProjectsMenu, GlobalCalendar.tsx canManageSchedule, etc.).
  // Este componente em si não tinha NENHUM gate de permissão antes desta
  // feature — não existia nada pra "reaproveitar" localmente, então segue
  // o mesmo padrão já estabelecido no resto do projeto.
  const canManageTemplates = ["owner", "admin", "manager"].includes(role || "");
  const [templates, setTemplates] = useState<TemplateWithColumns[]>([]);
  const [loading, setLoading] = useState(true);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Ocultar/Restaurar template de sistema (office_hidden_templates)
  const [hiddenTemplates, setHiddenTemplates] = useState<HiddenTemplate[]>([]);
  const [showHiddenModal, setShowHiddenModal] = useState(false);
  const [hidingId, setHidingId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  // Item 274.8: confirmações e avisos pela janela do sistema
  const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();

  useEffect(() => {
    loadTemplates();
  }, []);

  // Mesmo padrão de indicador transitório já usado em ProposalBudgetCard.tsx
  // (some sozinho, sem precisar de lib de toast).
  useEffect(() => {
    if (!feedbackMessage) return;
    const t = setTimeout(() => setFeedbackMessage(null), 4000);
    return () => clearTimeout(t);
  }, [feedbackMessage]);

  const loadTemplates = async () => {
    setLoading(true);
    const [templatesWithCols, hiddenResult] = await Promise.all([
      projectTemplateService.getTemplatesWithColumns(), // com os títulos das fases, para as tags
      projectTemplateService.getHiddenTemplates(),
    ]);

    setTemplates(templatesWithCols);
    if (hiddenResult.success) setHiddenTemplates(hiddenResult.data || []);
    setLoading(false);
  };

  const handleHideSystemTemplate = async (templateId: string) => {
    setHidingId(templateId);
    try {
      const result = await projectTemplateService.hideTemplate(templateId);
      if (!result.success) throw new Error(result.error || "Erro ao ocultar template");
      await loadTemplates();
      setFeedbackMessage(
        'Modelo removido da sua lista — pode ser restaurado a qualquer momento em "Modelos ocultos".',
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Erro inesperado ao ocultar o template";
      await systemAlert(message); // Item 274.8
    } finally {
      setHidingId(null);
    }
  };

  const handleUnhide = async (templateId: string) => {
    setRestoringId(templateId);
    try {
      const result = await projectTemplateService.unhideTemplate(templateId);
      if (!result.success) throw new Error(result.error || "Erro ao restaurar template");
      await loadTemplates();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Erro inesperado ao restaurar o template";
      await systemAlert(message); // Item 274.8
    } finally {
      setRestoringId(null);
    }
  };

  const handleDuplicate = async (template: TemplateWithColumns) => {
    const newName = await systemDialogs.prompt("Nome do novo template:", {
      title: "Duplicar template",
      confirmLabel: "Duplicar",
      defaultValue: `Cópia de ${template.name}`,
    });
    if (!newName) return;

    setDuplicatingId(template.id);
    try {
      const result = await projectTemplateService.duplicateTemplate(
        template.id,
        newName,
      );
      if (!result.success) {
        throw new Error(result.error || "Erro ao duplicar template");
      }
      await loadTemplates();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Erro inesperado ao duplicar o template";
      await systemAlert(message); // Item 274.8
    } finally {
      setDuplicatingId(null);
    }
  };

  // Item 274.8: só sai da lista se o banco confirmou; recusa → janela do sistema (A10 / achado nº 7 da varredura)
  const handleDelete = async (id: string) => {
    if (!(await systemConfirm("Excluir este modelo? As etapas e tarefas dele também serão apagadas.", { danger: true, confirmLabel: "Excluir" }))) return;
    const result = await projectTemplateService.deleteTemplate(id);
    if (!result.success) {
      await systemAlert(result.error || "Não foi possível excluir o modelo.");
      return;
    }
    setFeedbackMessage("Modelo excluído.");
    loadTemplates();
  };

  if (loading)
    return (
      <div className="flex justify-center h-64 items-center">
        <Loader2 className="animate-spin text-primary-600" />
      </div>
    );

  return (
    <div className="space-y-6">
      {systemDialog}
      {feedbackMessage && (
        <div className="inline-flex items-center gap-2 px-3 py-2 bg-green-50 text-green-700 rounded-lg text-sm font-medium border border-green-200">
          {feedbackMessage}
        </div>
      )}

      {/* Item 284.7: no celular o texto em cima e o botão embaixo, na largura toda */}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-sm text-gray-500">
            Padronize seus fluxos de trabalho internos.
          </p>
          {canManageTemplates && hiddenTemplates.length > 0 && (
            <button
              onClick={() => setShowHiddenModal(true)}
              className="text-xs font-semibold text-gray-400 hover:text-primary-600 underline decoration-dotted underline-offset-2 transition-colors"
            >
              Ver modelos ocultos ({hiddenTemplates.length})
            </button>
          )}
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 shadow-sm transition-colors"
        >
          <Plus size={20} /> Novo Template
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {templates.map((template) => (
          <div
            key={template.id}
            className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col hover:shadow-md transition-all relative overflow-hidden group"
          >
            {template.is_system && (
              <div
                className="absolute top-0 right-0 bg-gray-100 px-2 py-1 rounded-bl-lg border-b border-l border-gray-200"
                title="Template Padrão"
              >
                <Lock size={12} className="text-gray-400" />
              </div>
            )}
            <div className="flex-1">
              <h3
                className="font-bold text-gray-900 mb-2 truncate"
                title={template.name}
              >
                {template.name}
              </h3>
              <p className="text-sm text-gray-500 mb-4 h-10 line-clamp-2">
                {template.description || "Sem descrição."}
              </p>

              {/* TAGS EM CINZA */}
              <div className="flex flex-wrap gap-2 mb-4">
                {template.real_columns?.map((col, i) => (
                  <span
                    key={i}
                    className="text-[10px] bg-gray-100 text-gray-600 px-2 py-1 rounded border border-gray-200 font-semibold uppercase tracking-wide"
                  >
                    {col}
                  </span>
                ))}
                {(!template.real_columns ||
                  template.real_columns.length === 0) && (
                  <span className="text-[10px] text-gray-400 italic">
                    Sem etapas
                  </span>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-4 border-t border-gray-50 mt-auto">
              <button
                onClick={() => navigate(`/projects/templates/${template.id}`)}
                className="flex-1 flex justify-center items-center gap-2 px-3 py-2 text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors"
              >
                <Edit size={14} />{" "}
                {template.is_system ? "Visualizar" : "Editar"}
              </button>
              <button
                onClick={() => handleDuplicate(template)}
                disabled={!!duplicatingId}
                className="p-2 text-primary-400 hover:bg-primary-50 rounded-lg transition-colors border border-transparent hover:border-primary-100"
                title="Duplicar"
              >
                {duplicatingId === template.id ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <Copy size={18} />
                )}
              </button>
              {!template.is_system && (
                <button
                  onClick={() => handleDelete(template.id)}
                  className="p-2 text-red-400 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                  title="Excluir"
                >
                  <Trash2 size={18} />
                </button>
              )}
              {canManageTemplates && template.is_system && (
                <button
                  onClick={() => handleHideSystemTemplate(template.id)}
                  disabled={hidingId === template.id}
                  className="p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 rounded-lg transition-colors border border-transparent hover:border-gray-200 disabled:opacity-50"
                  title="Ocultar da minha lista"
                >
                  {hidingId === template.id ? (
                    <Loader2 className="animate-spin" size={18} />
                  ) : (
                    <EyeOff size={18} />
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Modal Simples de Criação */}
      <TemplateModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        mode="create"
        onSave={async (data) => {
          try {
            const userId = await sessionService.getUserId();
            if (!userId) throw new Error("Usuário não autenticado");

            // 1. Busca Office ID
            const officeId = await sessionService.getOfficeId(userId);
            if (!officeId) throw new Error("Usuário sem escritório vinculado");

            // 2. Cria Template vinculado ao escritório
            const { data: newT, error } = await projectTemplateService.createTemplateRaw({
                name: data.name,
                description: data.description,
                user_id: userId,
                office_id: officeId,
                is_system: false,
              });

            if (error) throw error;
            if (newT) navigate(`/projects/templates/${newT.id}`);
          } catch (error: unknown) {
            console.error(error);
            const message =
              error instanceof Error
                ? error.message
                : "Erro inesperado ao criar template";
            await systemAlert("Erro ao criar template: " + message); // Item 274.8
          }
        }}
      />

      {/* MODAL: Modelos Ocultos — manager+, mesma trava da aba Ocultar acima */}
      {canManageTemplates && showHiddenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">Modelos Ocultos</h2>
                <button
                  onClick={() => setShowHiddenModal(false)}
                  className="p-1 text-gray-400 hover:text-gray-600 rounded hover:bg-gray-100 transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {hiddenTemplates.length === 0 ? (
                <p className="text-sm text-gray-400 italic py-6 text-center">
                  Nenhum modelo oculto.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {hiddenTemplates.map((h) => (
                    <div
                      key={h.template_id}
                      className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate" title={h.name}>
                          {h.name}
                        </p>
                        <p className="text-xs text-gray-400">
                          Ocultado em {formatHiddenDate(h.hidden_at)}
                        </p>
                      </div>
                      <button
                        onClick={() => handleUnhide(h.template_id)}
                        disabled={restoringId === h.template_id}
                        className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors disabled:opacity-50"
                      >
                        {restoringId === h.template_id ? (
                          <Loader2 className="animate-spin" size={14} />
                        ) : (
                          <Eye size={14} />
                        )}
                        Restaurar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskTemplatesList;
