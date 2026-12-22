import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import BlockedReasonPrompt from "./BlockedReasonPrompt.tsx";
import { useSystemDialog } from "../../../hooks/useSystemDialog.tsx";
import { taskCommentService } from "../../../services/taskCommentService.ts";
import { taskTimeBlockService } from "../../../services/taskTimeBlockService.ts";
import { changedFields } from "../../../utils/changedFields.ts";

/** Item 274.4: o resultado de salvar/apagar devolvido pela tela que abriu a janela */
export type TaskSaveResult = { success: boolean; error?: string };
import {X, Calendar, Clock, User, Flag, Trash2, Plus, Save, Layout, ListTodo, ChevronDown, ChevronLeft, ChevronRight, CalendarX, MessageSquare, CheckCircle2,
  CheckSquare, Users, Play, Square, History, Lock, ExternalLink, Sun, Check, Send, Search, GripVertical, AlertCircle, Repeat, Copy, Pencil, Activity,
} from "lucide-react";
import {
  DragDropContext,
  Droppable,
  Draggable,
  DropResult,
} from "@hello-pangea/dnd";
import { sessionService } from "../../../services/sessionService.ts";
import { taskOverviewService } from "../../../services/taskOverviewService.ts";
import { projectService } from "../../../services/projectService.ts";
import { usePermission } from "../../../hooks/usePermission";
import { teamService, ProfileRecord } from "../../../services/teamService";
import {
  taskChecklistService,
  ChecklistItem,
} from "../../../services/taskChecklistService";
import {
  projectTaskService,
  ProjectTask,
} from "../../../services/projectTaskService";
import { timeLogService, TimeLog, TimerNeedsReviewError } from "../../../services/timeLogService.ts";
import { decidePlayStatus } from "../../../utils/timerStatusRules.ts";
import { isLongTimer } from "../../../utils/dayGuard.ts";
import { DAY_STATE_EVENT } from "../../../utils/dayStateEvents.ts";
import PauseStatusChoice from "../PauseStatusChoice.tsx";
import EstimateHoursInput from "../EstimateHoursInput.tsx";
import { useHiddenProposals } from "../../../hooks/useHiddenProposalIds.ts";
import { useProjectAccess } from "../../../hooks/useProjectAccess.ts";
import { useOpenFromHere } from "../../../hooks/useBackNavigation.ts";
import { useMyAuthorizedProjectIds } from "../../../hooks/useMyAuthorizedProjectIds.ts";
import { useAuth } from "../../../contexts/AuthContext.tsx";
import { taskCollaboratorService, TaskCollaborator } from "../../../services/taskCollaboratorService";
import { recalculateTaskEstimate } from "../../../services/taskEstimateService";
import { REMOVER_RESPONSAVEL_MSG } from "../../../utils/taskSchedule.ts";
import { sectorService, OfficeSector, SectorColumn } from "../../../services/sectorService";
import {
  taskRecurrenceService,
  RecurrenceFrequency,
  RecurrenceEndType,
  RecurrenceTaskPreview,
} from "../../../services/taskRecurrenceService";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { taskHoursService, type TaskHours } from "../../../services/taskHoursService.ts";
import { diaMes, formatHoras, juntarComE, textoHoras } from "../../../utils/horasLancadas.ts";
import { humanizeDbMessage } from "../../../utils/dbRoleMessage.ts";
import { managementLabels, roleLabel } from "../../../utils/roleLabels.ts";
import { ptBR } from "date-fns/locale";
import TaskActivityFeed from "./TaskActivityFeed";
import { priorityBadgeClass, normalizePriority, PRIORITY_LABELS } from '../../../utils/priorityColors.ts';
import { useDraft } from '../../../hooks/useDraft.ts';
import { draftKey } from '../../../utils/drafts.ts';
import { TEXT_KEPT_MESSAGE, isNetworkError } from '../../../services/readFailure.ts';
import DraftRecoveredBanner from '../../ui/DraftRecoveredBanner.tsx';
import UnsavedChangesModal from '../../ui/UnsavedChangesModal.tsx';
import SectorDot from '../../ui/SectorDot.tsx';
import FloatingLayer from '../../ui/FloatingLayer.tsx';
import { isProjectHidden, isProjectUnavailable, PROJECT_UNAVAILABLE, type TaskWithProject } from '../../../utils/projectLabel.ts'; // Bloco 37: projeto que não se lê; B2: o nome pela função
import { taskProjectTitleService, type TaskProjectTitle } from '../../../services/taskProjectTitleService.ts';
import { canSeeProposals } from '../../../utils/proposalAccess.ts';
import { authorName, isAuthorRemoved, isStoredAuthor } from '../../../utils/authorLabel.ts'; // Blocos 39 e 40: comentário sem autor / com o nome guardado

// Etiqueta (card_color) — indicador no header do modal, popover com esta paleta.
// Exclusiva de tarefa de setor; vira faixa no topo do card em SectorBoard.tsx.
// Paleta fixa, mesmos 6 valores do CHECK constraint de project_tasks.card_color
// no banco — não é um color picker livre. "Sem cor" = null.
const CARD_COLOR_PALETTE = ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#6B7280'];

// C1 (10/11/2026): a altura da área das abas, em px — FIXA em TABS_AREA_MAX_PX (a mesma nas quatro abas e em qualquer
// tarefa); numa janela mais baixa, a altura visível do corpo (o que cabe entre o cabeçalho e o rodapé), para a área caber
// inteira à vista; numa janela muito baixa, nunca menos que TABS_AREA_MIN_PX (e o corpo rola o resto).
const TABS_AREA_MAX_PX = 440;
const TABS_AREA_MIN_PX = 280;

// Normaliza timestamps do Supabase antes de formatar (mesmo padrão de parseDateSafe
// já usado em GlobalCalendar.tsx/taskRecurrenceService.ts) — devido ao formato
// '2026-04-15 12:00:00+00' documentado no CLAUDE.md.
const formatDueDatePreview = (dueDate: string | null): string => {
  if (!dueDate) return "Sem data";
  const normalized = dueDate.replace(" ", "T").replace(/\+00$/, "+00:00");
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return "Data inválida";
  // Item 299: a tarefa de dia inteiro é gravada à meia-noite UTC — mostra só o dia (antes saía "02/11/2026 21:00" para 03/11)
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return format(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), "dd/MM/yyyy");
  return format(d, "dd/MM/yyyy HH:mm");
};

// Mesma normalização acima, mas reutilizável — corrige o parse de task.start_date/
// task.due_date ao carregar a tarefa no formulário (bug de "-1 dia" em tarefas Dia
// Todo: new Date(textoBruto) sem normalizar é inconsistente entre navegadores).
const parseDateSafe = (raw: string): Date => {
  const normalized = raw.replace(" ", "T").replace(/\+00$/, "+00:00");
  return new Date(normalized);
};

// Distingue tarefa "Dia Todo" (start/due gravados à meia-noite UTC) de tarefa com
// hora real — decide se a data deve ser extraída via componentes UTC (Dia Todo) ou
// locais (hora real, mesmo referencial da hora) ao carregar a tarefa no formulário.
const isAllDayTimestamp = (startRaw: string, dueRaw: string): boolean => {
  const start = parseDateSafe(startRaw);
  const due = parseDateSafe(dueRaw);
  return start.getUTCHours() === 0 && start.getUTCMinutes() === 0 && due.getUTCHours() === 0 && due.getUTCMinutes() === 0;
};

// Parse YYYY-MM-DD em dia UTC puro — completamente independente de fuso. Usado pra
// comparar datas (ex: Fim < Início) sem interferência do horário do navegador. Extraído
// pra escopo de módulo porque é usado em mais de um lugar (commitStartChange, onChange
// de #date-end, handleSave) — antes só existia aninhado dentro de commitStartChange.
const parseDateUTC = (s: string): number | null => {
  if (!s) return null;
  const p = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!p) return null;
  const ms = Date.UTC(+p[1], +p[2] - 1, +p[3]);
  return isNaN(ms) ? null : ms;
};

// Estimativa automática ao marcar "Dia Todo": soma a jornada diária do responsável
// (work_capacity ÷ dias_trabalho.length) só nos dias do período [dateStart, dateEnd]
// que forem dia de trabalho dele (dias_trabalho, convenção 0=Domingo...6=Sábado, igual
// Date.getDay()). Retorna null sempre que faltar dado suficiente pra calcular — nesse
// caso o campo estimatedHours não deve ser tocado.
// Itera em UTC puro (Date.UTC + getUTCDay) em vez de new Date(str).getDay() local —
// dateStartStr/dateEndStr são datas puras ("YYYY-MM-DD"), sem hora real associada, e já
// corrigimos duas vezes nesta sessão os bugs de deslocamento que nascem de misturar
// iteração de dia-calendário com getters locais.
const calculateAllDayEstimate = (
  assigneeId: string | null,
  dateStartStr: string,
  dateEndStr: string,
  teamMembers: ProfileRecord[]
): number | null => {
  if (!assigneeId || !dateStartStr || !dateEndStr) return null;

  const member = teamMembers.find((m) => m.id === assigneeId);
  if (!member || !member.work_capacity || !member.dias_trabalho || member.dias_trabalho.length === 0) return null;

  const dailyHours = member.work_capacity / member.dias_trabalho.length;
  const workDays = new Set(member.dias_trabalho);

  const [sy, sm, sd] = dateStartStr.split("-").map(Number);
  const [ey, em, ed] = dateEndStr.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (isNaN(startMs) || isNaN(endMs) || startMs > endMs) return null;

  let total = 0;
  const DAY_MS = 86400000;
  for (let cursor = startMs; cursor <= endMs; cursor += DAY_MS) {
    if (workDays.has(new Date(cursor).getUTCDay())) total += dailyHours;
  }

  return Math.round(total * 100) / 100;
};

interface MemberSelectProps {
  members: ProfileRecord[];
  selectedId?: string | null;
  onSelect: (id: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  showRemove?: boolean;
  removeLabel?: string;
  // "chips" (10/11/2026, teste do Pedro): a caixa do campo Colaboradores — as etiquetas (children) e o "+ Adicionar" dentro
  // de uma caixa com a largura do campo, no visual do botão "standard"; a lista abre ancorada na caixa inteira, com a mesma
  // largura e o mesmo estilo da lista do Responsável (antes, o "Adicionar" era um botãozinho "icon" com a lista estreita
  // alinhada pela direita dele — ela saía para fora da janela, pela esquerda)
  variant?: "standard" | "icon" | "chips";
  // Tooltip do botão no variant="icon" quando nada está selecionado — aditivo,
  // default preserva o texto usado nos demais usos (seletor de responsável).
  iconEmptyTitle?: string;
  // Rótulo visível ao lado do ícone quando variant="icon" e nada está
  // selecionado — aditivo, só muda a aparência onde for passado
  // (Colaboradores, Item 193). Sem este prop, comportamento idêntico ao atual.
  // No variant="chips" é o texto do "+ Adicionar" (padrão "Adicionar").
  emptyLabel?: string;
  // id do botão (variant="standard") ou da caixa (variant="chips") — aditivo: a janela leva o foco ao Responsável quando o
  // salvar pede um (Bloco 25)
  buttonId?: string;
  // variant="chips": as etiquetas que ficam dentro da caixa (e, sem permissão e sem ninguém, o texto "Nenhum colaborador…")
  children?: React.ReactNode;
  // R8 (ajustes do Ralph, 09/11/2026): onde a lista é montada (a camada da janela) — ver FloatingLayer.container
  menuContainer?: HTMLElement | null;
  // 10/11/2026: a área que rola da janela — a lista fica dentro dela, nunca sobre o rodapé nem o cabeçalho (FloatingLayer.bounds)
  menuBounds?: HTMLElement | null;
}

const MemberSelect: React.FC<MemberSelectProps> = ({
  members,
  selectedId,
  onSelect,
  placeholder = "Selecione...",
  disabled = false,
  showRemove = false,
  removeLabel = "Remover",
  variant = "standard",
  iconEmptyTitle = "Atribuir responsável",
  emptyLabel,
  buttonId,
  menuContainer,
  menuBounds,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  // R8 (ajustes do Ralph, 09/11/2026): a lista abre numa camada por cima de tudo (FloatingLayer), presa a este botão —
  // dentro das colunas com rolagem da janela da tarefa, um menu `absolute` seria cortado (anti-padrão do Item 295)
  const buttonRef = useRef<HTMLButtonElement>(null);
  // variant="chips": a âncora da lista é a caixa inteira (a lista fica com a largura do campo, como a do Responsável)
  const boxRef = useRef<HTMLDivElement>(null);
  const selectedMember = members.find((m) => m.id === selectedId);

  useEffect(() => {
    // o clique dentro da lista (no portal) não chega aqui: o FloatingLayer segura o mousedown (onMouseDown abaixo)
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredMembers = members.filter(
    (m) =>
      m.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      m.email?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="relative w-full" ref={wrapperRef}>
      {variant === "standard" ? (
        <button
          id={buttonId}
          ref={buttonRef}
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-sm bg-white outline-none transition-colors ${disabled ? "bg-gray-100 border-gray-200 cursor-not-allowed text-gray-400" : "border-gray-200 hover:border-gray-300 focus:border-primary-500 cursor-pointer"}`}
        >
          <div className="flex items-center gap-2 truncate">
            {selectedMember ? (
              <>
                <div className="w-5 h-5 rounded-full bg-primary-100 flex items-center justify-center text-[9px] font-bold text-primary-700 overflow-hidden flex-shrink-0">
                  {selectedMember.avatar_url ? (
                    <img src={selectedMember.avatar_url} className="w-full h-full object-cover" alt="" />
                  ) : (
                    selectedMember.full_name?.substring(0, 1)
                  )}
                </div>
                <span className="truncate text-gray-700">{selectedMember.full_name}</span>
              </>
            ) : (
              <span className="text-gray-400">{placeholder}</span>
            )}
          </div>
          <ChevronDown size={14} className="text-gray-400 flex-shrink-0" />
        </button>
      ) : variant === "chips" ? (
        // a caixa do campo: as mesmas classes do botão "standard" (borda, cantos, cores claro/escuro); as etiquetas quebram
        // linha (celular); clicar na caixa ou no "+ Adicionar" abre a lista — o x de uma etiqueta segura o clique (stopPropagation)
        <div
          id={buttonId}
          ref={boxRef}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          className={`w-full flex flex-wrap items-center gap-1.5 px-2 py-1.5 min-h-[42px] rounded-xl border text-sm transition-colors ${
            disabled
              ? "bg-gray-100 border-gray-200 cursor-not-allowed"
              : isOpen
                ? "bg-white border-primary-500 cursor-pointer"
                : "bg-white border-gray-200 hover:border-gray-300 cursor-pointer"
          }`}
        >
          {children}
          {!disabled && (
            // o alvo do teclado (Tab + Enter): sem onClick próprio — o clique sobe para a caixa, que abre e fecha
            <button
              type="button"
              title={iconEmptyTitle}
              className="inline-flex items-center gap-1 pl-1.5 pr-2.5 py-1 rounded-full text-xs font-semibold text-primary-600 hover:bg-primary-50 outline-none focus-visible:ring-2 focus-visible:ring-primary-200 transition-colors"
            >
              <Plus size={12} /> {emptyLabel ?? "Adicionar"}
            </button>
          )}
        </div>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className={
            !selectedMember && emptyLabel
              ? `flex items-center gap-1.5 pl-2 pr-3 py-1.5 rounded-full border-2 border-dashed transition-colors ${disabled ? "cursor-default opacity-50 border-gray-200 text-gray-300" : "cursor-pointer border-primary-300 text-primary-500 hover:border-primary-400 hover:text-primary-600 hover:bg-primary-50"}`
              : `p-1.5 rounded-full transition-colors flex items-center justify-center ${selectedMember ? "bg-primary-100 text-primary-600 ring-1 ring-primary-200" : "text-gray-300 hover:bg-gray-100 hover:text-gray-500"} ${disabled ? "cursor-default opacity-50" : "cursor-pointer"}`
          }
          title={selectedMember?.full_name || iconEmptyTitle}
        >
          {selectedMember ? (
            <div className="w-5 h-5 rounded-full bg-primary-600 text-white text-[9px] flex items-center justify-center font-bold overflow-hidden border border-white">
              {selectedMember.avatar_url ? (
                <img src={selectedMember.avatar_url} className="w-full h-full object-cover" alt="" />
              ) : (
                selectedMember.full_name?.substring(0, 1) || "U"
              )}
            </div>
          ) : (
            <>
              <Users size={14} />
              {emptyLabel && <span className="text-xs font-semibold whitespace-nowrap">{emptyLabel}</span>}
            </>
          )}
        </button>
      )}

      {isOpen && (
        <FloatingLayer
          anchor={variant === "chips" ? boxRef.current : buttonRef.current}
          align={variant === "icon" ? "end" : "stretch"}
          gap={4}
          container={menuContainer}
          bounds={menuBounds}
          onMouseDown={(e) => e.stopPropagation()}
          className={`bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 ${variant === "icon" ? "w-56" : ""}`}
        >
          <div className="p-2 border-b border-gray-50">
            <div className="flex items-center gap-2 bg-gray-50 px-2 py-1.5 rounded-lg">
              <Search size={14} className="text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="bg-transparent text-xs w-full outline-none text-gray-700 placeholder-gray-400"
                autoFocus
              />
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto custom-scrollbar p-1">
            {showRemove && selectedId && (
              <button
                onClick={() => { onSelect(null); setIsOpen(false); }}
                className="w-full text-left px-2 py-1.5 text-xs text-red-500 hover:bg-red-50 rounded mb-1 font-medium flex items-center gap-2"
              >
                <X size={12} /> {removeLabel}
              </button>
            )}
            {filteredMembers.map((m) => (
              <button
                key={m.id}
                onClick={() => { onSelect(m.id); setIsOpen(false); setSearch(""); }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left transition-colors ${m.id === selectedId ? "bg-primary-50 text-primary-700" : "hover:bg-gray-50 text-gray-700"}`}
              >
                <div className="w-5 h-5 rounded-full bg-gray-200 flex items-center justify-center text-[9px] font-bold text-gray-500 overflow-hidden flex-shrink-0">
                  {m.avatar_url ? (
                    <img src={m.avatar_url} className="w-full h-full object-cover" alt="" />
                  ) : (
                    m.full_name?.substring(0, 1)
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{m.full_name}</div>
                </div>
                {m.id === selectedId && <Check size={12} className="text-primary-600" />}
              </button>
            ))}
            {filteredMembers.length === 0 && (
              <div className="text-center py-2 text-xs text-gray-400">Ninguém encontrado</div>
            )}
          </div>
        </FloatingLayer>
      )}
    </div>
  );
};

// Item 228 — formulário inline de lançamento de hora (criar/editar). Fica no nível do
// módulo (não dentro do modal) pra não remontar a cada render. Pessoa/revisão só
// aparecem quando o pai passa `people`/`revisionMax` (owner/admin/manager).
interface TimeLogFormValues {
  personId: string;
  date: string;
  hours: string;
  minutes: string;
  description: string;
  revision: number;
}

const TimeLogForm: React.FC<{
  initial: TimeLogFormValues;
  people: { id: string; full_name: string }[] | null;
  revisionMax: number | null;
  saving: boolean;
  submitLabel: string;
  onSubmit: (values: TimeLogFormValues) => void;
  onCancel: () => void;
}> = ({ initial, people, revisionMax, saving, submitLabel, onSubmit, onCancel }) => {
  const [values, setValues] = useState<TimeLogFormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<TimeLogFormValues>) => setValues(prev => ({ ...prev, ...patch }));

  const submit = () => {
    const h = parseInt(values.hours || "0", 10);
    const m = parseInt(values.minutes || "0", 10);
    if (isNaN(h) || isNaN(m) || h < 0 || m < 0 || m > 59) { setError("Informe horas e minutos válidos (minutos de 0 a 59)."); return; }
    if (h * 60 + m <= 0) { setError("O tempo precisa ser maior que zero."); return; }
    if (h * 60 + m > 24 * 60) { setError("O tempo não pode passar de 24h."); return; }
    if (!values.date) { setError("Informe a data do trabalho."); return; }
    setError(null);
    onSubmit(values);
  };

  const inputCls = "px-2 py-1 border border-gray-200 rounded text-xs outline-none focus:ring-1 focus:ring-primary-500 bg-white";

  return (
    <div className="p-3 bg-white border border-primary-100 rounded-lg space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        {people && (
          <label className="flex flex-col text-[10px] font-bold text-gray-500 uppercase gap-0.5">
            Pessoa
            <select value={values.personId} onChange={(e) => set({ personId: e.target.value })} className={inputCls}>
              {people.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col text-[10px] font-bold text-gray-500 uppercase gap-0.5">
          Data
          <input type="date" value={values.date} onChange={(e) => set({ date: e.target.value })} className={inputCls} />
        </label>
        <label className="flex flex-col text-[10px] font-bold text-gray-500 uppercase gap-0.5">
          Horas
          <input type="number" min={0} max={24} value={values.hours} onChange={(e) => set({ hours: e.target.value })} className={`${inputCls} w-14`} />
        </label>
        <label className="flex flex-col text-[10px] font-bold text-gray-500 uppercase gap-0.5">
          Min
          <input type="number" min={0} max={59} value={values.minutes} onChange={(e) => set({ minutes: e.target.value })} className={`${inputCls} w-14`} />
        </label>
        {revisionMax !== null && (
          <label className="flex flex-col text-[10px] font-bold text-gray-500 uppercase gap-0.5">
            Revisão
            <select value={values.revision} onChange={(e) => set({ revision: parseInt(e.target.value, 10) })} className={inputCls}>
              {Array.from({ length: revisionMax + 1 }, (_, i) => (
                <option key={i} value={i}>{i === 0 ? "Original" : `Revisão ${String(i).padStart(2, "0")}`}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <input
        type="text"
        value={values.description}
        onChange={(e) => set({ description: e.target.value })}
        placeholder="Descrição (opcional)"
        className={`${inputCls} w-full`}
      />
      {error && <p className="text-[11px] text-red-600 font-medium">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className="px-3 py-1 text-xs text-gray-500 hover:bg-gray-100 rounded">Cancelar</button>
        <button type="button" onClick={submit} disabled={saving} className="px-3 py-1 text-xs bg-primary-600 text-white rounded font-bold hover:bg-primary-700 disabled:opacity-50">
          {saving ? "Salvando..." : submitLabel}
        </button>
      </div>
    </div>
  );
};

const TimeTrackerCard: React.FC<{
  estimated: string;
  setEstimated: (v: string) => void;
  programmed: string;
  activeTime: number;
  isRunning: boolean;
  onToggleTimer: () => void;
  elapsedDisplay: string;
  canEdit: boolean;
  // Item 111: dono só de item de checklist não pode parar um cronômetro já
  // iniciado por outra pessoa — não afeta o comportamento antigo de mais
  // ninguém (default false preserva !canEdit && !isRunning como sempre foi).
  disallowStopWhenNotOwner?: boolean;
  // Item 132: Meta/Estimativa é campo de nível-tarefa, perdido em silêncio ao
  // salvar numa página secundária do carrossel (ver comentário em isSecondaryBlock,
  // mais acima no componente pai). Só trava os dois inputs de h/min — não o
  // play/pause do cronômetro, que grava direto em task_time_logs e não depende
  // de qual página do carrossel está aberta.
  estimateLocked?: boolean;
  // Item 234/C: motivo pelo qual o Play está bloqueado (ex.: tarefa concluída) — desabilita o Play e vira tooltip.
  // Não bloqueia o Pausar de um cronômetro que já está rodando.
  playBlockedReason?: string;
  // Item 271.19 (#11, D-18): quem edita a Meta/Estimativa (owner/admin/manager) — separado do canEdit do Play,
  // que continua sendo do responsável (Item 228). Sem a prop, segue o canEdit (comportamento antigo).
  canEditEstimate?: boolean;
}> = ({ estimated, setEstimated, programmed, activeTime, isRunning, onToggleTimer, elapsedDisplay, canEdit, disallowStopWhenNotOwner = false, estimateLocked = false, playBlockedReason, canEditEstimate }) => {
  const estimateEditable = (canEditEstimate ?? canEdit) && !estimateLocked;
  const estimatedFloat = parseFloat(estimated) || 0;
  const estimatedMin = estimatedFloat * 60;
  const percentage = estimatedMin > 0 ? Math.min((activeTime / estimatedMin) * 100, 100) : activeTime > 0 ? 100 : 0;
  const isOverBudget = estimatedMin > 0 && activeTime > estimatedMin;

  const formatMinutesToHoursLocal = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  // Meta/Estimativa em horas+minutos: o valor continua guardado como decimal (estimated/setEstimated), só a UI muda.
  // A conversão e o campo vivem em utils/estimateHours.ts + EstimateHoursInput (Item 240, compartilhados com o editor
  // de templates); só as classes (estilo) ficam aqui.
  const estimateInputBase = "w-10 text-right text-sm font-bold text-gray-700 border-b outline-none bg-transparent transition-colors";
  const estimateInputState = !estimateEditable ? "border-transparent text-gray-500" : "border-gray-300 focus:border-primary-500 hover:border-gray-400";

  // Tempo Programado — somente leitura, mesma conversão decimal→h/min, alimentado
  // automaticamente por recalculateTaskEstimate (nunca digitado pelo usuário aqui).
  const programmedFloat = parseFloat(programmed) || 0;
  const totalProgrammedMinutes = Math.round(programmedFloat * 60);
  const programmedDisplayHours = Math.floor(totalProgrammedMinutes / 60);
  const programmedDisplayMinutes = totalProgrammedMinutes % 60;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 mb-4 shadow-sm flex items-center justify-between gap-3 sm:gap-6">
      <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
        <button
          type="button"
          onClick={onToggleTimer}
          disabled={(!canEdit && !isRunning) || (disallowStopWhenNotOwner && isRunning) || (!!playBlockedReason && !isRunning)}
          className={`flex items-center justify-center w-12 h-12 rounded-full transition-all shadow-sm ${disallowStopWhenNotOwner && isRunning ? "bg-gray-100 text-gray-400 cursor-not-allowed" : isRunning ? "bg-red-50 text-red-600 hover:bg-red-100 ring-2 ring-red-100 animate-pulse" : canEdit ? "bg-green-50 text-green-600 hover:bg-green-100 ring-2 ring-green-100" : "bg-gray-100 text-gray-400 cursor-not-allowed"}`}
          title={isRunning ? "Pausar tarefa (o dia continua contando)" : playBlockedReason ? playBlockedReason : canEdit ? "Iniciar o cronômetro da tarefa" : "Só o responsável principal liga o cronômetro"}
        >
          {isRunning ? <Square size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-1" />}
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap justify-between items-end mb-1 gap-x-4 gap-y-2">
            <div>
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Tempo Decorrido</p>
              <p className={`text-xl font-bold tabular-nums leading-none ${isRunning ? "text-red-600" : "text-gray-700"}`}>
                {isRunning ? elapsedDisplay : formatMinutesToHoursLocal(activeTime)}
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              <div className="text-right">
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">Tempo Programado</p>
                <p className="text-sm font-bold text-gray-500 tabular-nums">
                  {programmedDisplayHours}h {programmedDisplayMinutes}min
                </p>
              </div>
              <div className="text-right" title={estimateLocked ? 'Meta/Estimativa pertence à tarefa inteira, não a este agendamento — volte para o "Agendamento 1" no carrossel ao lado (seta ◀) para editar.' : undefined}>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">Meta / Estimativa</p>
                <EstimateHoursInput
                  value={estimatedFloat}
                  onChange={(decimal) => setEstimated(decimal.toString())}
                  disabled={!estimateEditable}
                  idPrefix="estimated"
                  className="flex items-center justify-end gap-1"
                  hoursInputClassName={`${estimateInputBase} ${estimateInputState}`}
                  minutesInputClassName={`${estimateInputBase} ml-1 ${estimateInputState}`}
                  labelClassName="text-xs font-medium text-gray-500"
                />
              </div>
            </div>
          </div>
          <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden relative">
            <div
              className={`h-full transition-all duration-500 ${isOverBudget ? "bg-red-500" : "bg-green-500"}`}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

interface SearchableSelectOption {
  id: string;
  label: string;
  /** Item 311: a cor do setor (hex ou atalho do tema) — uma bolinha ao lado do nome */
  color?: string | null;
}

// Extraído do miolo de busca do MemberSelect (mesmo padrão visual/interativo:
// botão + painel com busca no topo + lista rolável, fecha ao clicar fora) — versão
// genérica, sem avatar, pra qualquer lista simples de opções (id + label). Busca
// ignora acento/maiúscula (MemberSelect não fazia isso — adicionado aqui a pedido
// do Pedro). Esc fecha o painel, além do clique fora. Sem navegação por
// setas/Enter — não existe nenhum padrão disso em nenhum dropdown do app hoje
// (confirmado por busca em todo o `src/`), não construído aqui de propósito.
const normalizeForSearch = (s: string): string =>
  (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const SearchableSelect: React.FC<{
  id?: string;
  options: SearchableSelectOption[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  disabled?: boolean;
}> = ({ id, options, value, onChange, placeholder = 'Selecione...', disabled = false }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.id === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizedSearch = normalizeForSearch(search);
  const filteredOptions = normalizedSearch
    ? options.filter((o) => normalizeForSearch(o.label).includes(normalizedSearch))
    : options;

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <button
        type="button"
        id={id}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        onKeyDown={(e) => { if (e.key === 'Escape') setIsOpen(false); }}
        disabled={disabled}
        className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg border text-sm bg-white outline-none transition-colors ${disabled ? 'bg-gray-100 border-gray-200 cursor-not-allowed text-gray-400' : 'border-gray-300 hover:border-gray-400 focus:ring-2 focus:ring-primary-500 cursor-pointer'}`}
      >
        <span className={`flex min-w-0 items-center gap-1.5 truncate text-left ${selected ? 'text-gray-700' : 'text-gray-400'}`}>{selected && <SectorDot color={selected.color} />}<span className="truncate">{selected ? selected.label : placeholder}</span></span>
        <ChevronDown size={14} className="text-gray-400 flex-shrink-0" />
      </button>

      {isOpen && (
        <div
          onKeyDown={(e) => { if (e.key === 'Escape') setIsOpen(false); }}
          className="absolute left-0 top-full mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95"
        >
          <div className="p-2 border-b border-gray-50">
            <div className="flex items-center gap-2 bg-gray-50 px-2 py-1.5 rounded-lg">
              <Search size={14} className="text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar..."
                className="bg-transparent text-xs w-full outline-none text-gray-700 placeholder-gray-400"
                autoFocus
              />
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto custom-scrollbar p-1">
            {value && (
              <button
                type="button"
                onClick={() => { onChange(''); setIsOpen(false); setSearch(''); }}
                className="w-full text-left px-2 py-1.5 text-xs text-red-500 hover:bg-red-50 rounded mb-1 font-medium flex items-center gap-2"
              >
                <X size={12} /> Limpar seleção
              </button>
            )}
            {filteredOptions.map((o) => (
              <button
                type="button"
                key={o.id}
                onClick={() => { onChange(o.id); setIsOpen(false); setSearch(''); }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-left text-xs font-medium transition-colors ${o.id === value ? 'bg-primary-50 text-primary-700' : 'hover:bg-gray-50 text-gray-700'}`}
              >
                <span className="flex min-w-0 items-center gap-1.5"><SectorDot color={o.color} /><span className="truncate">{o.label}</span></span>
                {o.id === value && <Check size={12} className="text-primary-600 flex-shrink-0" />}
              </button>
            ))}
            {filteredOptions.length === 0 && (
              <div className="text-center py-2 text-xs text-gray-400">Nada encontrado</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface Comment {
  id: string;
  content: string;
  created_at: string;
  /** Bloco 39: nulo quando a conta do autor saiu (ON DELETE SET NULL) — a tela escreve "autor removido" */
  user_id: string | null;
  /** Bloco 40: o nome guardado pelo banco ao comentar — mostrado quando o perfil saiu (undefined antes do bloco) */
  author_name?: string | null;
  user?: { full_name: string; avatar_url?: string; } | null;
}

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task?: ProjectTask | null;
  fixedProjectId?: string;
  fixedColumnId?: string;
  fixedSectorId?: string;
  initialDate?: Date;
  initialEndDate?: Date;
  initialAssigneeId?: string;
  initialBlockId?: string;
  hideDelete?: boolean;
  // Item 274.4: quem chama pode devolver o resultado do banco — recusa → a janela avisa e não fecha
  onUpdate: (taskId: string, updates: any) => Promise<void | TaskSaveResult>;
  onDelete: (taskId: string) => Promise<void | TaskSaveResult>;
  // Ponto G — parâmetro opcional: na CRIAÇÃO, devolve a tarefa recém-criada já
  // enriquecida com o que o INSERT sozinho não traz (nome do projeto/aba, ids de
  // colaborador), pra quem chama poder mostrá-la na hora, sem esperar um reload
  // completo. Os outros 9 lugares que usam este modal continuam chamando onSave()
  // sem argumento — compatível, nada muda pra eles.
  onSave: (createdTask?: any) => void;
  onNewScheduleBlock?: (task: ProjectTask) => void;
  onBlockDeleted?: () => void;
  // Item 285 ("Horas a conferir"): abre já numa aba e, com initialEditLogId, com a edição daquele lançamento aberta
  // (só se a pessoa pode editá-lo — as mesmas regras do lápis da lista)
  initialTab?: "checklist" | "comments" | "time" | "history";
  initialEditLogId?: string;
}

const TaskDetailsModal: React.FC<TaskModalProps> = ({
  isOpen, onClose, task,
  fixedProjectId, fixedColumnId, fixedSectorId,
  initialDate, initialEndDate,
  initialAssigneeId,
  initialBlockId,
  hideDelete = false,
  onUpdate, onDelete, onSave, onNewScheduleBlock, onBlockDeleted,
  initialTab, initialEditLogId,
}) => {
  const openFromHere = useOpenFromHere(); // Item 304: o voltar do projeto volta para onde a janela da tarefa estava
  const { canManage } = usePermission();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  // Etiqueta (card_color) — exclusiva de tarefa de setor (ver CARD_COLOR_PALETTE acima).
  const [cardColor, setCardColor] = useState<string | null>(null);
  const [status, setStatus] = useState("todo");
  const [blockedReason, setBlockedReason] = useState("");
  // Item 271.12 (D9): ao escolher Travado, o motivo é pedido ANTES de gravar, para ir no mesmo UPDATE do status
  // (o histórico do banco lê o motivo na troca; gravado depois, chegava vazio)
  const [blockedPrompt, setBlockedPrompt] = useState<{ status: string; reason: string } | null>(null);
  // Item 274.4: avisos pela janela do sistema; `failed` lê o resultado devolvido pela tela (recusa do banco)
  const { alert: systemAlert, confirm: systemConfirm, choose: systemChoose, dialog: systemDialog } = useSystemDialog();
  const failed = async (r: void | TaskSaveResult, fallback: string): Promise<boolean> => {
    if (r && r.success === false) {
      // Item 284.2: sem conexão, a mensagem diz que o texto foi mantido (e ele fica no rascunho do aparelho)
      // Bloco 25: a recusa do banco fala em "owner, admin e manager" e "team" — a tela mostra os nomes do escritório
      await systemAlert(isNetworkError(r.error) ? TEXT_KEPT_MESSAGE : (humanizeDbMessage(r.error) || fallback));
      return true;
    }
    return false;
  };
  const [revisionCount, setRevisionCount] = useState(0);
  const [showRevisionEditor, setShowRevisionEditor] = useState(false);
  const [revisionInput, setRevisionInput] = useState("");
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [deadlineDate, setDeadlineDate] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [timeStart, setTimeStart] = useState("09:00");
  const [dateEnd, setDateEnd] = useState("");
  const [timeEnd, setTimeEnd] = useState("10:00");
  const [dateEndAutoAdjusted, setDateEndAutoAdjusted] = useState(false);
  const [isAllDay, setIsAllDay] = useState(false);
  const [estimatedHours, setEstimatedHours] = useState<string>("0");
  const [programmedHours, setProgrammedHours] = useState<string>("0");
  const [userRole, setUserRole] = useState<string>("");
  const [userId, setUserId] = useState<string>("");
  // Q-D.16: papel da sessão, para o responsável padrão da tarefa nova (o userRole acima chega depois, do banco)
  const { user: authUser } = useAuth();
  const [showPriorityDropdown, setShowPriorityDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showCardColorPopover, setShowCardColorPopover] = useState(false);
  // Item 153 — Status grava na hora, sem esperar "Salvar" (diferente dos campos de
  // rascunho). Indicador transitório avisa disso, mesmo padrão já usado em
  // ProposalBudgetCard.tsx (estado + auto-limpeza por useEffect/setTimeout).
  const [statusJustSaved, setStatusJustSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<"checklist" | "comments" | "time" | "history">("checklist");
  const [loading, setLoading] = useState(false);
  const [savingChecklistItem, setSavingChecklistItem] = useState<string | null>(null);

  const [showRecurrenceForm, setShowRecurrenceForm] = useState(false);
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequency>("weekly");
  const [recurrenceEndType, setRecurrenceEndType] = useState<RecurrenceEndType>("never");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [recurrenceEndCount, setRecurrenceEndCount] = useState("");
  const [savingRecurrence, setSavingRecurrence] = useState(false);
  const [recurrenceError, setRecurrenceError] = useState<string | null>(null);
  // Item 275.9: data (e horário, opcional) da primeira repetição quando a tarefa ainda não tem data salva
  const [recurrenceFirstDate, setRecurrenceFirstDate] = useState("");
  const [recurrenceFirstTimeStart, setRecurrenceFirstTimeStart] = useState("");
  const [recurrenceFirstTimeEnd, setRecurrenceFirstTimeEnd] = useState("");

  const [showRepeatMenu, setShowRepeatMenu] = useState(false);
  const [showDuplicateForm, setShowDuplicateForm] = useState(false);
  const [duplicateDate, setDuplicateDate] = useState("");
  const [savingDuplicate, setSavingDuplicate] = useState(false);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  const [showUnscheduleChoice, setShowUnscheduleChoice] = useState(false);
  const [showDeleteChoice, setShowDeleteChoice] = useState(false);
  const [processingRecurrenceChoice, setProcessingRecurrenceChoice] = useState(false);
  const [deletePreview, setDeletePreview] = useState<{ scope: "forward" | "series"; items: RecurrenceTaskPreview[] } | null>(null);
  // Item 299 (D1): as horas das ocorrências da prévia (Excluir e Desagendar de uma série) — as que têm horas ficam
  const [previewHours, setPreviewHours] = useState<Map<string, TaskHours> | null>(null);
  const [loadingDeletePreview, setLoadingDeletePreview] = useState(false);
  const [unschedulePreview, setUnschedulePreview] = useState<RecurrenceTaskPreview[] | null>(null);
  const [loadingUnschedulePreview, setLoadingUnschedulePreview] = useState(false);
  // Se a tarefa clicada é a "âncora efetiva" da série (mais antiga entre as ainda
  // abertas — ver isFirstOccurrence), ela é a única do lote que NÃO será excluída
  // (só perde a data) — guardado à parte pra UI de confirmação.
  const [unscheduleKeepId, setUnscheduleKeepId] = useState<string | null>(null);
  // Status da recorrência referenciada por task.recurrence_id — null enquanto
  // desconhecido/carregando (botão "Repetir" fica travado nesse meio-tempo, por
  // segurança). !!task.recurrence_id sozinho não basta: uma tarefa-irmã de uma
  // recorrência já INATIVA continua com recurrence_id preenchido pra sempre.
  const [recurrenceIsActive, setRecurrenceIsActive] = useState<boolean | null>(null);

  const loadedTaskIdRef = useRef<string | null>(null);
  // Item 272.6: a pessoa já mexeu no status desde que o modal abriu? (a releitura do banco não sobrescreve)
  const statusTouchedRef = useRef(false);
  const isModalOpenRef = useRef<boolean>(false);
  // Item pequeno (Investigação 7) — foco automático no título só na criação.
  const titleInputRef = useRef<HTMLInputElement>(null);
  const prevDateStartRef = useRef<string>("");
  const prevStartTimeRef = useRef<string>("");
  // Item 122 do changelog — mesmo mecanismo do bloco principal, espelhado pro bloco
  // secundário (carrossel de agendamento).
  const prevBlockDateStartRef = useRef<string>("");
  const prevBlockStartTimeRef = useRef<string>("");

  const priorityDropdownRef = useRef<HTMLDivElement>(null);
  const statusDropdownRef = useRef<HTMLDivElement>(null);
  const revisionEditorRef = useRef<HTMLSpanElement>(null);
  const repeatMenuRef = useRef<HTMLDivElement>(null);
  // Etiqueta (card_color) — popover discreto no header, só tarefa de setor.
  const cardColorPopoverRef = useRef<HTMLDivElement>(null);
  // R8 (ajustes do Ralph, 09/11/2026): os menus de Prioridade, Status, revisão e responsáveis abrem numa camada por cima
  // (FloatingLayer) montada na própria camada da janela (overlayEl) — dentro das colunas com rolagem seriam cortados, e no
  // <body> ficariam atrás quando a janela abre dentro do desempenho (z-[9999]). Os botões são as âncoras.
  const [overlayEl, setOverlayEl] = useState<HTMLDivElement | null>(null);
  // 10/11/2026 (teste do Pedro): a área que rola da janela — os menus medem o espaço até o limite visível dela e nunca
  // cobrem o rodapé nem o cabeçalho (FloatingLayer.bounds)
  const [bodyEl, setBodyEl] = useState<HTMLDivElement | null>(null);
  // C1 (10/11/2026, pedido do Pedro): a área das abas (Checklist, Comentários, Tempo, Histórico) tem altura FIXA —
  // TABS_AREA_MAX_PX, ou a altura visível da área que rola (o que cabe entre o cabeçalho e o rodapé, sem o respiro) quando a
  // janela é mais baixa, nunca menos que TABS_AREA_MIN_PX —, igual nas quatro abas: trocar de aba não muda nada na janela;
  // cada lista rola por dentro, e o campo de novo item ou de novo comentário fica sempre à vista. A medida vem do
  // ResizeObserver do corpo (muda só com o tamanho da janela).
  const [tabsAreaHeight, setTabsAreaHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!bodyEl) return;
    const measure = () => {
      const cs = getComputedStyle(bodyEl);
      const visivel = Math.round(bodyEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
      const h = Math.max(TABS_AREA_MIN_PX, Math.min(TABS_AREA_MAX_PX, visivel));
      setTabsAreaHeight((prev) => (prev === h ? prev : h));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(bodyEl);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [bodyEl]);
  // C1: o conteúdo da aba ativa (abaixo da linha das abas) — os menus abertos de dentro dele (o Atribuir do checklist) medem
  // o espaço por ele (FloatingLayer.bounds), não pelo corpo inteiro
  const [tabsContentEl, setTabsContentEl] = useState<HTMLDivElement | null>(null);
  // C1: as listas que rolam dentro da área das abas — para levar a vista ao item ou comentário recém-criado e ao
  // formulário de hora novo
  const checklistListRef = useRef<HTMLDivElement | null>(null);
  const commentsListRef = useRef<HTMLDivElement | null>(null);
  const timeListRef = useRef<HTMLDivElement | null>(null);
  const scrollCommentsToEndRef = useRef(false);
  const priorityButtonRef = useRef<HTMLButtonElement>(null);
  const statusButtonRef = useRef<HTMLButtonElement>(null);
  const revisionBadgeRef = useRef<HTMLSpanElement>(null);

  // Cada dropdown fecha só com o próprio clique-fora — sem listener genérico
  // compartilhado, para não fechar o dropdown errado se mais de um estiver aberto.
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (priorityDropdownRef.current && !priorityDropdownRef.current.contains(event.target as Node)) {
        setShowPriorityDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(event.target as Node)) {
        setShowStatusDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (revisionEditorRef.current && !revisionEditorRef.current.contains(event.target as Node)) {
        setShowRevisionEditor(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (repeatMenuRef.current && !repeatMenuRef.current.contains(event.target as Node)) {
        setShowRepeatMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (cardColorPopoverRef.current && !cardColorPopoverRef.current.contains(event.target as Node)) {
        setShowCardColorPopover(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [tempChecklist, setTempChecklist] = useState<string[]>([]);
  const [newItemText, setNewItemText] = useState("");
  // Item 275.1: editar o texto de um item do checklist (quem pode acrescentar e apagar itens — canEditContent)
  const [editingCheckItemId, setEditingCheckItemId] = useState<string | null>(null);
  const [editCheckItemValue, setEditCheckItemValue] = useState("");
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  // Item 284.2 — rascunho no aparelho da descrição e do comentário (tarefas usadas como ata: coluna "Reuniões" dos
  // setores). descBaseline = a descrição salva; draftReadyTaskId = a tarefa já foi carregada (o rascunho só é oferecido
  // depois de saber o que está salvo)
  const [descBaseline, setDescBaseline] = useState("");
  const [draftReadyTaskId, setDraftReadyTaskId] = useState<string | null>(null);
  const [closeConfirm, setCloseConfirm] = useState<{ after?: () => void } | null>(null);
  const [loadingComments, setLoadingComments] = useState(false);
  // Edição inline de comentário — mesmo padrão de CustomItems.tsx (editingId/editValue).
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentValue, setEditCommentValue] = useState("");
  const [teamMembers, setTeamMembers] = useState<ProfileRecord[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  // Item 269 (#64): propostas abertas somem do seletor e do link "Projeto" para quem está abaixo de manager
  // (o `ready`: o botão "Projeto" só aparece depois que a lista chegou — antes ele aparecia ~1 s e sumia, pedido do Pedro de 12/11/2026)
  const { ids: hiddenProposalIds, ready: hiddenProposalsReady } = useHiddenProposals(isOpen);
  // B2 (decisão do Pedro de 11/11/2026): a tarefa de um projeto que a pessoa NÃO lê (a proposta, para o Coordenador e o
  // Colaborador — depois do Bloco 37 a lista das propostas escondidas acima não consegue mais ler project_proposals) — o
  // nome do projeto vem da função do banco task_project_titles; o botão "Projeto" some e o seletor mostra o nome só para
  // leitura (antes ficava vazio). Pedido só para quem não é da gestão e só quando o embed `project` não veio (nulo ou
  // ausente) ou a lista já marcou a tarefa (project_hidden). Sem a função, fica como antes.
  const [hiddenProjectTitle, setHiddenProjectTitle] = useState<TaskProjectTitle | null>(null);
  // a tarefa cujo nome do projeto não lido já chegou (o pedido terminou, com ou sem nome)
  const [hiddenTitleFor, setHiddenTitleFor] = useState<string | null>(null);
  const taskEmbed = task as (ProjectTask & TaskWithProject) | null | undefined;
  const viewerSeesProposals = canSeeProposals(authUser?.role);
  const needsHiddenTitle = isOpen && !!task?.id && !!task.project_id && !viewerSeesProposals
    && !String(task.id).startsWith("chk_") && (isProjectHidden(taskEmbed) || taskEmbed?.project == null);
  useEffect(() => {
    if (!needsHiddenTitle || !task?.id) { setHiddenProjectTitle(null); setHiddenTitleFor(null); return; }
    let cancelled = false;
    const taskId = task.id;
    taskProjectTitleService.getTitlesMap([taskId]).then((titles) => {
      if (!cancelled) { setHiddenProjectTitle(titles.get(taskId) ?? null); setHiddenTitleFor(taskId); }
    });
    return () => { cancelled = true; };
  }, [needsHiddenTitle, task?.id]);
  // a página do projeto NÃO se abre para quem está logado: a lista marcou (project_hidden), a proposta escondida (Item 269),
  // ou a função disse que o projeto não lido é uma proposta (ou o embed veio nulo — o projeto não se lê de jeito nenhum)
  // a tela já sabe se pode mostrar o botão "Projeto"? A gestão, na hora; os outros, depois que a lista das propostas
  // escondidas e (quando é pedido) o nome do projeto não lido chegaram — sem piscar (pedido do Pedro, 12/11/2026)
  const projectButtonDecided = viewerSeesProposals || (hiddenProposalsReady && (!needsHiddenTitle || hiddenTitleFor === task?.id));
  const projectPageHidden = !!task?.project_id && !viewerSeesProposals && (
    isProjectHidden(taskEmbed)
    || hiddenProposalIds.has(task.project_id)
    || (hiddenProjectTitle !== null && (hiddenProjectTitle.is_proposal || isProjectUnavailable(taskEmbed)))
  );
  // o nome do projeto para o seletor travado, quando o projeto da tarefa não está na lista de projetos do seletor: o do
  // embed da lista, o da função do banco, ou "Projeto indisponível" quando o embed veio nulo (senão, nada — como antes)
  const lockedProjectLabel = (): string | null => {
    if (!task) return null;
    const embedName = (taskEmbed?.project?.nome_project || '').trim();
    return embedName || hiddenProjectTitle?.nome || (isProjectUnavailable(taskEmbed) ? PROJECT_UNAVAILABLE : null);
  };
  // Item 270 (Q-270.3): o team escolhe projeto só entre os que está na equipe (inclusive pelo Calendário, Q-D.14);
  // manager+ continua com todos; o member só cria avulsa (o seletor já vem travado para ele)
  const isTeamRole = authUser?.role === "team";
  const { ids: myTeamProjectIds } = useMyAuthorizedProjectIds(isOpen && isTeamRole);
  const [columns, setColumns] = useState<any[]>([]);
  const [columnTasks, setColumnTasks] = useState<ProjectTask[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedColumnId, setSelectedColumnId] = useState("");
  const [selectedSectorId, setSelectedSectorId] = useState("");
  const [selectedExistingTaskId, setSelectedExistingTaskId] = useState<string>("");
  // Destino: Projeto | Escritório — decisão do Pedro (28/09/2026). Reaproveita
  // 100% do mecanismo já usado por fixedSectorId/SectorBoard.tsx (mesma tabela
  // project_columns, sector_id em vez de project_id) — sem coluna nova no banco.
  const [destinationMode, setDestinationMode] = useState<'projeto' | 'escritorio'>('projeto');
  const [sectors, setSectors] = useState<OfficeSector[]>([]);
  const [sectorColumns, setSectorColumns] = useState<SectorColumn[]>([]);
  // Etapa C — aviso "Status alterado de Concluída para Revisão" ao escolher uma
  // tarefa concluída em VINCULAR TAREFA EXISTENTE. Puramente informativo — o
  // usuário ainda pode mudar o status antes de salvar.
  const [statusRevertedFromDone, setStatusRevertedFromDone] = useState(false);
  // Q-D.11 / BUG-1: aviso "saiu do Standby" — mesmo padrão do aviso de Concluída → Revisão
  const [statusLeftStandby, setStatusLeftStandby] = useState(false);
  // Etapa D — colaboradores escolhidos durante a CRIAÇÃO (task ainda não existe,
  // taskCollaboratorService precisa de um task_id real). Gravados só depois do
  // INSERT, mesmo padrão já usado por tempChecklist pro mesmo problema.
  const [pendingCollaboratorIds, setPendingCollaboratorIds] = useState<string[]>([]);
  // Ajuste C (28/09/2026) — o responsável INICIAL (da seleção do calendário/"Para
  // quem é esta tarefa?") nunca pode ser sobrescrito em silêncio ao vincular uma
  // tarefa existente. Capturado uma vez, quando o formulário de criação abre —
  // ref (não state) porque não deve mudar entre vinculações diferentes na mesma
  // sessão de criação.
  const initialAssigneeIdRef = useRef<string | null>(null);
  const [assigneeConflict, setAssigneeConflict] = useState<null | {
    type: 'active_conflict' | 'archived';
    existingAssigneeName: string;
    initialAssigneeId: string | null;
    initialAssigneeName: string;
  }>(null);

  const [timeBlocks, setTimeBlocks] = useState<{id: string; start_time: string; end_time: string; revision_number?: number | null}[]>([]);
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
  const [blockDateStart, setBlockDateStart] = useState('');
  const [blockTimeStart, setBlockTimeStart] = useState('');
  const [blockDateEnd,   setBlockDateEnd]   = useState('');
  const [blockTimeEnd,   setBlockTimeEnd]   = useState('');

  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  // Item 270 (Q-270.9): a tarefa tem hora lançada por alguém? Resposta da função do banco (task_has_time_logs) — a
  // lista timeLogs não traz o cronômetro aberto de outra pessoa para team e member. O Excluir do autorizado só
  // aparece com a resposta desta tarefa já recebida (e "não tem").
  const [timeLogsCheck, setTimeLogsCheck] = useState<{ taskId: string; hasLogs: boolean } | null>(null);
  // Item 228 — formulário de lançamento (criar/editar) e aviso de timer longo
  const [timeLogForm, setTimeLogForm] = useState<{ log: TimeLog | null } | null>(null);
  const [savingTimeLog, setSavingTimeLog] = useState(false);
  const [stopPrompt, setStopPrompt] = useState<{ elapsedMin: number; hours: string; minutes: string; adjusting: boolean } | null>(null);
  // Item 234/C — escolha rápida e opcional de status depois de uma pausa MANUAL do cronômetro
  const [pauseChoice, setPauseChoice] = useState<{ minutes: number } | null>(null);
  const [activeLog, setActiveLog] = useState<TimeLog | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Colaborador de Tarefa — Etapa 2: UI de gerenciar (adicionar/listar/remover).
  // Etapa 3: restrições de edição (ver isRestrictedParticipant — o colaborador conta como o responsável desde o Item 306
  // abaixo). Badge em Minhas Tarefas/Central de Tarefas e espelhamento automático de
  // hora ainda ficam para as próximas etapas (ver investigação desta sessão).
  const [collaborators, setCollaborators] = useState<TaskCollaborator[]>([]);

  const isAssignee = assigneeId === userId;
  // Reversão parcial do Item 74 (ver tramo_db_changelog.md) — colaborador ganhou permissão de lançar hora manual própria.
  // Item 306 (Bloco 21, resposta 4 do Pedro): o colaborador da tarefa conta como o responsável — status, checklist e
  // agendamentos, pelas regras do papel dele (o Coordenador também as datas; o Colaborador, como o responsável Colaborador).
  // O cronômetro continua só do responsável principal.
  const isCollaborator = collaborators.some(c => c.user_id === userId);
  const isAssigneeOrCollaborator = isAssignee || isCollaborator;
  // Item 270 (#65): a estrutura da tarefa (título, datas, prioridade, checklist, colaboradores) é de owner/admin/manager,
  // de quem está na equipe do projeto e do team responsável (ou colaborador — Item 306) pela própria tarefa — o member
  // responsável segue a Q-D.1 (e a avulsa própria, a Q-D.15). Apagar: só manager+ (Q-270.1; avulsa: quem a criou para si).
  // Espelha o banco.
  const taskProjectId = task?.project_id || fixedProjectId || selectedProjectId || null;
  const projectAccess = useProjectAccess(isOpen ? taskProjectId : null);
  const canEditStructure = projectAccess.isManagerPlus || projectAccess.isAuthorized || (userRole === "team" && isAssigneeOrCollaborator);
  const canEditContent = canEditStructure || isAssigneeOrCollaborator;
  // Q-D.16 (16/10/2026): trocar o responsável é de owner/admin/manager e — Item 306 (Bloco 21; decisão do Pedro de
  // 08/11/2026) — do Coordenador que está na equipe do projeto da tarefa; abaixo disso a tarefa nova nasce com a própria
  // pessoa como responsável e o campo fica travado (colaboradores seguem a regra de sempre). A estimativa segue a mesma
  // regra (D-18 + Item 306). Espelha a guarda a_guard_project_tasks_campos do banco.
  const canChangeAssignee = projectAccess.canChangeAssignee;
  const canChangeEstimate = canManage || projectAccess.canChangeAssignee;
  // Trava "não agendar sem responsável" (decisão do Pedro de 08/11/2026; Bloco 25): com início e fim, a tarefa precisa de
  // responsável. Quem escolhe ouve "escolha"; quem não escolhe (o Colaborador; o Coordenador fora da equipe do projeto) é
  // orientado a pedir — numa avulsa ou tarefa de setor, só à gestão. O Prazo Final sozinho não conta.
  const semResponsavelMsg = (): string => {
    if (canChangeAssignee) return "Esta tarefa tem data, mas ainda não tem responsável. Escolha o responsável antes de salvar.";
    const quem = taskProjectId
      ? `pela gestão (${managementLabels()}) e, nos projetos, pelo ${roleLabel('team')} da equipe do projeto`
      : `pela gestão (${managementLabels()})`;
    return `Esta tarefa tem data, mas ainda não tem responsável — e o responsável é escolhido ${quem}. Peça para escolherem o responsável, ou salve sem a data.`;
  };
  // Gap pré-existente, sem relação com Colaborador de Tarefa/Item 111: comentário
  // usava canEditContent (exige team+ ou ser o responsável), mas
  // tramo_permissoes_ui.md documenta member+ — qualquer usuário interno deveria
  // poder comentar, independente de ser responsável/colaborador/dono de item de
  // checklist. RLS de task_comments já confirmada permissiva (Item 11 do
  // changelog, with_check só exige auth.uid() = user_id) — bloqueio era só de UI.
  // Usado SÓ no campo de comentário (linha do textarea/botão de enviar) — não mexe
  // em canEditContent/canEditStructure nem em isRestrictedParticipant.
  const canComment = ["owner", "admin", "manager", "team", "member"].includes(userRole);
  // Item 111: team/member que não é o responsável principal, mas é dono de pelo
  // menos um item do checklist, perde acesso de edição estrutural da tarefa
  // inteira — aditivo, não mexe em canEditStructure/canEditContent acima.
  // Item 270 (Q-270.8): quem está na equipe autorizada do projeto segue as regras da autorização, não as de "só dono de item".
  const isChecklistItemOwnerOnly =
    !["owner", "admin", "manager"].includes(userRole) &&
    !isAssigneeOrCollaborator &&
    !projectAccess.isAuthorized &&
    checklist.some(item => item.assignee_id === userId);

  // Colaborador de Tarefa — Etapa 3 travava o colaborador da tarefa como o dono de item de checklist (isTaskCollaboratorOnly).
  // Item 306 (Bloco 21, resposta 4): o colaborador da tarefa passou a contar como o responsável (canEditStructure e
  // canEditContent, acima) — fica só a trava do dono de item de checklist (status/prioridade/datas/responsável/excluir/
  // repetir/desagendar/reatribuir item/parar cronômetro de outro).
  const isRestrictedParticipant = isChecklistItemOwnerOnly;

  // Item 132 (investigação anterior): Prioridade/Título/Descrição/Responsável/Prazo
  // Final/Motivo do Travamento/Meta-Estimativa são campos de NÍVEL-TAREFA — vivem só
  // em project_tasks, task_time_blocks não tem coluna própria pra nenhum deles. O
  // handleSave, quando currentBlockIndex > 0, só grava start_time/end_time do bloco e
  // dá return antes de montar o commonData — editar esses campos numa página
  // secundária do carrossel parecia funcionar (campo habilitado, sem aviso) mas a
  // edição era perdida em silêncio ao salvar. Gate aditivo: desabilita visualmente
  // esses campos fora do Agendamento 1, com tooltip explicando o motivo.
  const isSecondaryBlock = currentBlockIndex > 0;

  // Item 284.2 — rascunho no aparelho (descrição e comentário de tarefa existente) e pergunta ao fechar com texto não
  // salvo. A descrição só grava em "Salvar Alterações" e o comentário em "Enviar"; antes, fechar ou a página recarregar
  // perdia o texto (o escritório usa tarefas da coluna "Reuniões" como ata).
  const draftTaskId = isOpen && task?.id && draftReadyTaskId === task.id && authUser ? task.id : null;
  const descDraft = useDraft<string>({
    key: draftTaskId && canEditContent && !isSecondaryBlock ? draftKey(authUser!.id, "tarefa", draftTaskId, "descricao") : null,
    value: description,
    baseline: descBaseline,
  });
  const commentDraft = useDraft<string>({
    key: draftTaskId && canComment ? draftKey(authUser!.id, "tarefa", draftTaskId, "comentario") : null,
    value: newComment,
    baseline: "",
  });
  const unsavedDescription = descDraft.isDirty && canEditContent && !isSecondaryBlock;
  const unsavedComment = newComment.trim() !== "";

  // ✕, Cancelar e "Projeto": com texto não salvo, pergunta antes (after = o que fazer depois de fechar)
  const requestClose = (after?: () => void) => {
    if (unsavedDescription || unsavedComment) {
      setCloseConfirm({ after });
      return;
    }
    onClose();
    after?.();
  };
  const closeWithoutSaving = () => {
    const after = closeConfirm?.after;
    setCloseConfirm(null);
    descDraft.clear();
    commentDraft.clear();
    setNewComment("");
    onClose();
    after?.();
  };
  const TASK_LEVEL_FIELD_LOCKED_MSG = 'Este campo pertence à tarefa inteira, não a este agendamento — volte para o "Agendamento 1" no carrossel ao lado (seta ◀) para editar.';
  const TASK_LEVEL_FIELD_LOCKED_MSG_CLICKABLE = 'Este campo pertence à tarefa inteira, não a este agendamento — clique para voltar ao "Agendamento 1" e editar.';

  // Aviso não-bloqueante comparando Fim do Trabalho (due_date) com Prazo Final (deadline_date).
  // São colunas independentes agora — só sinaliza, não impede salvar.
  const hasDeadlineComparison = !!(dateEnd && deadlineDate);
  const deadlineConflict = hasDeadlineComparison && dateEnd > deadlineDate; // vermelho: Fim depois do Prazo
  const deadlineMargin = hasDeadlineComparison && dateEnd < deadlineDate; // amarelo: Fim antes do Prazo (margem)
  const isReadOnlyForMemberStructure = userRole === "member";
  // Q-D.14 (ajuste de 17/10/2026): tarefa de Escritório (setor) só owner/admin/manager — o team cria tarefa de projeto
  // ou avulsa; o member só avulsa para si (destino já travado acima)
  const canUseOfficeSectors = ["owner", "admin", "manager"].includes(userRole);
  const isProjectLocked = !!fixedProjectId || !!task;
  // Item 309 (decisão de 07/11/2026): a tarefa JÁ GRAVADA é de setor do Escritório (sem projeto, numa coluna de setor —
  // o destino de uma tarefa existente não muda nesta janela, então o modo "escritorio" é o que ela é). A tarefa de setor
  // se exclui mesmo com horas: as horas ficam no Escritório (no banco, o Bloco 15 move as horas e exclui a tarefa).
  const isSectorTaskSaved = !!task && !task.project_id && !!task.column_id && destinationMode === "escritorio";
  // Q-D.15 (16/10/2026): na tarefa AVULSA que ele mesmo criou e é dele (sem projeto, sem setor, responsável = ele)
  // o member controla todas as datas — início, fim, Dia Todo, blocos, Prazo Final e Desagendar —, inclusive ao criar
  // pelo Calendário. Nas recebidas de outra pessoa tudo continua travado (Q-D.1); arrastar e redimensionar no
  // Calendário seguem só manager+.
  const isAvulsaTarget = task
    ? !task.project_id && !task.column_id
    : !selectedProjectId && !selectedSectorId && !fixedProjectId && !fixedSectorId;
  const isOwnAvulsa = !!userId && isAvulsaTarget && assigneeId === userId && (!task || task.user_id === userId);
  const canEditDates = (canEditStructure || isOwnAvulsa) && !isRestrictedParticipant;
  // "Repetir" (e "Duplicar para data específica") — decisões do Pedro de 12/11/2026: na AVULSA, só o RESPONSÁVEL PRINCIPAL
  // vê e usa, de qualquer papel (inclusive o Colaborador e o Coordenador); quem é só colaborador da tarefa ou só dono de
  // item de checklist não vê. Na tarefa de SETOR (Escritório), só a gestão — mesmo que a pessoa seja a responsável. A
  // gestão como antes (qualquer tarefa sem projeto). Espelha o banco (Bloco 46): a série só pela gestão ou pelo responsável
  // da avulsa (sem projeto e sem setor). A tarefa de setor se reconhece pela coluna (a do setor), pelo setor fixo da
  // janela ou pelo destino "Escritório" — qualquer um basta para esconder o botão de quem não é da gestão.
  const isSectorTaskForRepeat = !!task && (!!task.column_id || !!fixedSectorId || destinationMode === "escritorio");
  const canRepeatTask = !!task && !task.project_id && !String(task.id).startsWith("chk_")
    && (projectAccess.isManagerPlus || (!isSectorTaskForRepeat && !!userId && task.assignee_id === userId));
  // Item 306 (Bloco 21): o item de checklist aberto como tarefa (id "chk_…", Minhas Tarefas, Central, Calendário, Dashboard)
  const isChecklistPseudoTask = !!task?.id && String(task.id).startsWith("chk_");
  // Ajuste colaboradores (28/09/2026) — mesmo critério já usado em
  // handleAddCheckItem pro checklist: com uma tarefa vinculada (edição real OU
  // "Vincular Tarefa Existente"), colaboradores gravam direto; só na criação pura
  // (nenhum id real ainda) ficam em pendingCollaboratorIds.
  const linkedTaskId = task?.id || selectedExistingTaskId || null;

  const canEditChecklistItem = (itemAssigneeId?: string | null) => {
    if (canEditContent) return true;
    if (itemAssigneeId === userId) return true;
    return false;
  };

  const getStatusConfig = (s: string) => {
    switch (s) {
      case "done": return { style: "bg-[#00c875] text-white border-transparent hover:bg-[#00b66a]", label: "Concluído" };
      case "stuck":
      case "blocked": return { style: "bg-[#e2445c] text-white border-transparent hover:bg-[#ce3b52]", label: "Travado" };
      case "doing":
      case "in_progress": return { style: "bg-[#fdab3d] text-white border-transparent hover:bg-[#e69830]", label: "Em Andamento" };
      case "review": return { style: "bg-[#0073ea] text-white border-transparent hover:bg-[#0060c4]", label: "Em Revisão" };
      case "todo": return { style: "bg-[#c4c4c4] text-white border-transparent hover:bg-[#b0b0b0]", label: "A Fazer" };
      default: return { style: "bg-gray-100 text-gray-400 border-gray-200", label: "Standby" };
    }
  };

  // Item 278.2: as cores das prioridades vêm de uma função só (utils/priorityColors.ts), calculada da cor do tema
  const getPriorityConfig = (p: string) => ({ style: priorityBadgeClass(p), label: PRIORITY_LABELS[normalizePriority(p)] });

  const formatElapsedTime = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sc = s % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${sc.toString().padStart(2, "0")}`;
  };

  const formatMinutesToHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const resetForm = () => {
    // Item 267 (Q-267.2): tarefa nova criada pelo modal nasce "A Fazer" (Standby só escolhendo no menu)
    setTitle(""); setDescription(""); setDescBaseline(""); setPriority("medium"); setStatus("todo"); setBlockedReason(""); setCardColor(null);
    setRevisionCount(0); setShowRevisionEditor(false);
    setAssigneeId(null); setChecklist([]); setTempChecklist([]); setIsAllDay(false);
    setDeadlineDate(""); setDateStart(""); setDateEnd(""); setEstimatedHours("0"); setProgrammedHours("0");
    setTimeLogs([]); setTimeLogsCheck(null); setActiveLog(null); setCollaborators([]);
    setTimeBlocks([]); setCurrentBlockIndex(0);
    if (!fixedProjectId) setSelectedProjectId("");
    if (!fixedColumnId) setSelectedColumnId("");
    if (!fixedSectorId) setSelectedSectorId("");
    setSelectedExistingTaskId("");
    setDestinationMode('projeto');
    setStatusRevertedFromDone(false);
    setStatusLeftStandby(false);
    setPendingCollaboratorIds([]);
    setAssigneeConflict(null);
  };

  const fetchCurrentUserRole = async () => {
    const id = await sessionService.getUserId();
    if (id) {
      setUserId(id);
      const role = await sessionService.getRole();
      if (role) setUserRole(role);
    }
  };

  const loadTeam = async () => {
    const res = await teamService.getProfiles();
    if (res.data) setTeamMembers(res.data);
  };

  // CORREÇÃO: usar archived boolean em vez de status
  const loadProjects = async () => {
    const res = await projectService.getActiveProjectsLite();
    if (res.success && res.data) setProjects(res.data);
  };

  const loadColumns = async (projectId: string) => {
    const res = await projectService.getProjectColumns(projectId);
    if (res.success && res.data) setColumns(res.data.map((c: any) => ({ id: c.id, title: c.title })));
  };

  // Etapa C — parou de excluir concluídas (.neq removido): a lista mostra todas,
  // concluídas em verde (ver JSX). projectId null = coluna de Escritório (sector
  // task, sempre project_id null) — mesmo critério usado em toda a base.
  const loadTasksInColumn = async (columnId: string, projectId: string | null) => {
    const rows = await taskOverviewService.getTasksInColumn(columnId, projectId);
    setColumnTasks(rows as ProjectTask[]);
  };

  const loadSectors = async () => {
    const res = await sectorService.getSectors();
    if (res.success && res.data) setSectors(res.data);
  };

  const loadSectorColumns = async (sectorId: string) => {
    const res = await sectorService.getSectorColumns(sectorId);
    if (res.success && res.data) setSectorColumns(res.data);
  };

  const loadChecklist = async (taskId: string) => {
    const res = await taskChecklistService.getChecklistItems(taskId);
    if (res.data) setChecklist(res.data);
  };

  const loadCollaborators = async (taskId: string) => {
    const res = await taskCollaboratorService.getCollaborators(taskId);
    if (res.data) setCollaborators(res.data);
  };

  const handleAddCollaborator = async (userId: string | null) => {
    if (!userId || !linkedTaskId) return;
    const res = await taskCollaboratorService.addCollaborator(linkedTaskId, userId);
    if (res.success && res.data) {
      setCollaborators((prev) => [...prev, res.data!]);
    }
  };

  const handleRemoveCollaborator = async (userId: string) => {
    if (!linkedTaskId) return;
    // Atualização otimista — mesmo padrão do resto do app; reverte recarregando em caso de falha.
    const previous = collaborators;
    setCollaborators((prev) => prev.filter((c) => c.user_id !== userId));
    const res = await taskCollaboratorService.removeCollaborator(linkedTaskId, userId);
    if (!res.success) setCollaborators(previous);
  };

  const loadRecurrenceStatus = async (recurrenceId: string) => {
    const result = await taskRecurrenceService.isRecurrenceActive(recurrenceId);
    setRecurrenceIsActive(result.success ? !!result.active : true); // erro → mantém travado, mais seguro
  };

  const loadTimeLogs = async (taskId: string) => {
    const logs = await timeLogService.getTaskLogs(taskId);
    setTimeLogs(logs || []);
    // só quem não é manager+ precisa da resposta (manager+ apaga com ou sem horas)
    if (!projectAccess.isManagerPlus) {
      const hasLogs = await timeLogService.taskHasTimeLogs(taskId);
      setTimeLogsCheck(hasLogs === null ? null : { taskId, hasLogs });
    }
    const active = await timeLogService.getActiveTimer(taskId);
    setActiveLog(active || null);
  };

  const loadTimeBlocks = async (taskId: string, targetBlockId?: string) => {
    const { data, error } = await taskTimeBlockService.getTaskBlocks(taskId);
    if (!error && data) {
      setTimeBlocks(data);
      if (targetBlockId) {
        const idx = data.findIndex((b: any) => b.id === targetBlockId);
        setCurrentBlockIndex(idx !== -1 ? idx + 1 : 0);
      } else {
        setCurrentBlockIndex(0);
      }
    }
  };

  // Item 274.6: comentários pelo serviço (antes leitura e gravação direta no banco — A7/G9 da varredura)
  const loadComments = async (taskId: string) => {
    setLoadingComments(true);
    try {
      const res = await taskCommentService.list(taskId);
      if (!res.success) throw new Error(res.error);
      setComments(res.data || []);
    } catch (error) {
      console.error("Erro ao carregar comentários:", error);
    } finally {
      setLoadingComments(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      loadedTaskIdRef.current = null;
      isModalOpenRef.current = false;
      setDraftReadyTaskId(null);
      setCloseConfirm(null);
      setPauseChoice(null);
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    loadTeam();
    loadProjects();
    fetchCurrentUserRole();

    if (!task) {
      if (loadedTaskIdRef.current !== "new") {
        loadedTaskIdRef.current = "new";
        resetForm();
        if (fixedProjectId) setSelectedProjectId(fixedProjectId);
        if (fixedColumnId) setSelectedColumnId(fixedColumnId);
        if (fixedSectorId) setSelectedSectorId(fixedSectorId);
        if (fixedSectorId) setDestinationMode('escritorio');
        // Q-D.16: sem responsável indicado, abaixo de manager a tarefa nova nasce com a própria pessoa
        const defaultAssigneeId = initialAssigneeId
          || (authUser && !["owner", "admin", "manager"].includes(authUser.role) ? authUser.id : null);
        if (defaultAssigneeId) setAssigneeId(defaultAssigneeId);
        initialAssigneeIdRef.current = defaultAssigneeId;
        if (initialDate) {
          // Item 283.3: a data do horário clicado é a do dia LOCAL — com toISOString (UTC) o horário 20:30–21:00 de
          // 21/10 abria com fim em 22/10 21:00 (todo horário a partir das 21h caía no dia seguinte)
          setDateStart(format(initialDate, "yyyy-MM-dd"));
          setTimeStart(initialDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
          if (initialEndDate) {
            const spansDays = initialEndDate.getTime() - initialDate.getTime() >= 86400000;
            // Clique num dia do Mês (ou na faixa "dia todo"): a biblioteca entrega o fim à meia-noite do dia SEGUINTE
            // (fim exclusivo); no Tramo o último dia do "Dia todo" é inclusivo — sem isto, um dia virava dois
            const exclusiveMidnight = spansDays && initialEndDate.getHours() === 0 && initialEndDate.getMinutes() === 0;
            setDateEnd(format(exclusiveMidnight ? new Date(initialEndDate.getTime() - 1) : initialEndDate, "yyyy-MM-dd"));
            setTimeEnd(initialEndDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
            if (spansDays) setIsAllDay(true);
          } else {
            setDateEnd(format(initialDate, "yyyy-MM-dd"));
          }
        }
        // Item pequeno (Investigação 7) — cursor pronto no título só ao criar tarefa
        // nova (não ao abrir uma existente). O input já está montado no DOM neste
        // ponto (efeito roda depois do commit desta mesma renderização).
        titleInputRef.current?.focus();
      }
      return;
    }

    if (task.id === loadedTaskIdRef.current) return;

    loadedTaskIdRef.current = task.id;
    isModalOpenRef.current = true;

    setTitle(task.content || "");
    setDescription(task.description || "");
    setDescBaseline(task.description || "");
    setDraftReadyTaskId(task.id);

    let initialStatus = (task as any).task_status || task.status || "standby";
    if (initialStatus === "doing") initialStatus = "in_progress";
    if (task.completed) initialStatus = "done";

    setStatus(initialStatus);
    setBlockedReason(task.blocked_reason || "");
    // Item 272.6: o estado atual vem do banco ao abrir — a lista da tela pode estar desatualizada (ex.: arrasto para
    // Travado em Minhas Tarefas). Só sobrescreve se a pessoa ainda não mexeu no status e o modal continua na mesma tarefa.
    statusTouchedRef.current = false;
    const openedTaskId = task.id;
    void projectTaskService.getTaskById(openedTaskId).then((res) => {
      if (!res.success || !res.data) return;
      if (loadedTaskIdRef.current !== openedTaskId || statusTouchedRef.current) return;
      const fresh = res.data as any;
      let freshStatus = fresh.task_status || fresh.status || "standby";
      if (freshStatus === "doing") freshStatus = "in_progress";
      if (fresh.completed) freshStatus = "done";
      setStatus(freshStatus);
      setBlockedReason(fresh.blocked_reason || "");
    });
    setRevisionCount(task.revision_count || 0);
    setShowRevisionEditor(false);
    setPriority(task.priority || "medium");
    setCardColor((task as any).card_color || null);
    setAssigneeId(task.assignee_id || null);
    setEstimatedHours(task.estimated_hours?.toString() || "0");
    setProgrammedHours(task.programmed_hours?.toString() || "0");
    setSelectedProjectId(task.project_id || fixedProjectId || "");
    setSelectedColumnId(task.column_id || fixedColumnId || "");
    setSelectedSectorId(fixedSectorId || "");
    // Destino: Projeto | Escritório — deriva do que a tarefa JÁ é. fixedSectorId
    // (só quando aberto pelo SectorBoard.tsx) ou project_id já resolvem sem
    // consulta. Achado corrigido aqui: abrir uma tarefa de Escritório FORA do
    // SectorBoard (ex: pelo Calendário, sem fixedSectorId) sempre caía no modo
    // Projeto, mesmo com project_id vazio — a alternância nunca refletia o
    // destino real. 1 consulta leve, só nesse caso ambíguo (project_id vazio,
    // column_id preenchido, sem fixedSectorId).
    if (fixedSectorId || task.project_id) {
      setDestinationMode(task.project_id ? 'projeto' : 'escritorio');
    } else if (task.column_id) {
      sectorService.findSectorIdOfColumn(task.column_id).then((sectorId) => {
        if (sectorId) {
          setDestinationMode('escritorio');
          setSelectedSectorId(sectorId);
        } else {
          setDestinationMode('projeto');
        }
      });
    } else {
      setDestinationMode('projeto');
    }

    setShowRecurrenceForm(false);
    setRecurrenceFrequency("weekly");
    setRecurrenceEndType("never");
    setRecurrenceEndDate("");
    setRecurrenceEndCount("");
    setRecurrenceError(null);
    setShowUnscheduleChoice(false);
    setShowDeleteChoice(false);
    setDeletePreview(null);
    setLoadingDeletePreview(false);
    setUnschedulePreview(null);
    setLoadingUnschedulePreview(false);
    setUnscheduleKeepId(null);
    setRecurrenceIsActive(null);
    if (task.recurrence_id) loadRecurrenceStatus(task.recurrence_id);

    if (task.id && !task.id.toString().startsWith("chk_")) {
      loadChecklist(task.id);
      loadTimeLogs(task.id);
      loadTimeBlocks(task.id, initialBlockId);
      loadCollaborators(task.id);
    }

    setDateEndAutoAdjusted(false);

    // Extração da DATA depende de ser Dia Todo ou não — as duas correções desta sessão
    // não podem se aplicar incondicionalmente:
    // - Dia Todo (start/due à meia-noite UTC): data via componentes UTC (toUTCDateString)
    //   é a única forma de recuperar o dia exato gravado, já que não há hora real associada.
    // - Tarefa normal (hora real): data e hora precisam vir do MESMO referencial (local),
    //   senão criam um deslocamento que se acumula a cada ciclo de salvar. toLocalDateString
    //   restaura o comportamento de antes das correções de Dia Todo pra esse caso.
    const toUTCDateString = (d: Date) => {
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    };
    const toLocalDateString = (d: Date) => {
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };

    const taskIsAllDay = task.start_date && task.due_date ? isAllDayTimestamp(task.start_date, task.due_date) : false;
    setIsAllDay(taskIsAllDay);

    if (task.start_date) {
      const d = parseDateSafe(task.start_date);
      const startDateStr = taskIsAllDay ? toUTCDateString(d) : toLocalDateString(d);
      // Dia Todo nunca teve hora real (start/due sempre à meia-noite UTC) — extrair via
      // toLocaleTimeString deixaria o campo oculto com um valor "sujo" (ex: 21:00, deslocado
      // pelo fuso local), que aparece ao desmarcar "Dia Todo" e desloca handleSave em 1 dia.
      // Usa o mesmo padrão neutro de tarefa nova sem agendamento (resetForm).
      const startTimeStr = taskIsAllDay ? "09:00" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      setDateStart(startDateStr);
      setTimeStart(startTimeStr);
      // Inicializa os refs com o início real já carregado — sem isso, prevStartMs em
      // commitStartChange calcularia null (refs só são preenchidas no onFocus dos campos
      // de início) e um blur acidental (ex: prompt() de "+ Adicionar Tempo" roubando o
      // foco) cairia no ramo errado de "tarefa nunca teve início", recalculando dateEnd
      // do zero em vez de preservar a duração real.
      prevDateStartRef.current = startDateStr;
      prevStartTimeRef.current = startTimeStr;
    } else {
      setDateStart(""); setTimeStart("09:00");
      prevDateStartRef.current = "";
      prevStartTimeRef.current = "09:00";
    }

    if (task.due_date && task.start_date) {
      const d = parseDateSafe(task.due_date);
      setDateEnd(taskIsAllDay ? toUTCDateString(d) : toLocalDateString(d));
      setTimeEnd(taskIsAllDay ? "10:00" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    } else {
      setDateEnd(""); setTimeEnd("10:00");
    }

    // Prazo Final agora é independente do agendamento — lê/grava deadline_date, não due_date.
    if (task.deadline_date) {
      setDeadlineDate(String(task.deadline_date).slice(0, 10));
    } else {
      setDeadlineDate("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id]);

  useEffect(() => {
    if (activeTab === "comments" && task && task.id) {
      if (!task.id.toString().startsWith("chk_")) loadComments(task.id);
    }
  }, [activeTab, task?.id]);

  useEffect(() => {
    if (activeLog) {
      const startTime = new Date(activeLog.start_time).getTime();
      const updateTimer = () => setElapsedTime(Math.floor((new Date().getTime() - startTime) / 1000));
      updateTimer();
      timerRef.current = setInterval(updateTimer, 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    } else setElapsedTime(0);
  }, [activeLog]);

  // Item 234 — recarrega os lançamentos quando o cronômetro muda por fora (modal do DayGuard, Pausar no Header,
  // troca de tarefa, pausa do dia): o botão Play/Pausar acompanha o estado real
  useEffect(() => {
    if (!isOpen || !task?.id || task.id.toString().startsWith("chk_")) return;
    const taskId = task.id;
    const refresh = () => { loadTimeLogs(taskId); };
    window.addEventListener(DAY_STATE_EVENT, refresh);
    return () => window.removeEventListener(DAY_STATE_EVENT, refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id]);

  useEffect(() => {
    if (currentBlockIndex === 0 || !timeBlocks[currentBlockIndex - 1]) {
      setBlockDateStart(''); setBlockTimeStart('');
      setBlockDateEnd('');   setBlockTimeEnd('');
      return;
    }
    const block = timeBlocks[currentBlockIndex - 1];
    try {
      const s = parseISO(block.start_time);
      const e = parseISO(block.end_time);
      const blockStartDateStr = format(s, 'yyyy-MM-dd');
      const blockStartTimeStr = format(s, 'HH:mm');
      setBlockDateStart(blockStartDateStr);
      setBlockTimeStart(blockStartTimeStr);
      setBlockDateEnd(format(e, 'yyyy-MM-dd'));
      setBlockTimeEnd(format(e, 'HH:mm'));
      // Baseline do "início anterior" pra commitBlockStartChange preservar duração —
      // mesmo padrão do bloco principal (linhas do efeito de carregamento da tarefa).
      prevBlockDateStartRef.current = blockStartDateStr;
      prevBlockStartTimeRef.current = blockStartTimeStr;
    } catch {
      setBlockDateStart(''); setBlockTimeStart('');
      setBlockDateEnd('');   setBlockTimeEnd('');
    }
  }, [currentBlockIndex, timeBlocks]);

  // Item 153 — some sozinho depois de ~2s, sem precisar de clique pra fechar.
  useEffect(() => {
    if (statusJustSaved) {
      const t = setTimeout(() => setStatusJustSaved(false), 2000);
      return () => clearTimeout(t);
    }
  }, [statusJustSaved]);

  useEffect(() => { if (selectedProjectId) loadColumns(selectedProjectId); else setColumns([]); }, [selectedProjectId]);
  useEffect(() => { if (destinationMode === 'escritorio' && sectors.length === 0) loadSectors(); }, [destinationMode]);
  useEffect(() => { if (selectedSectorId) loadSectorColumns(selectedSectorId); else setSectorColumns([]); }, [selectedSectorId]);
  useEffect(() => {
    if (fixedColumnId) return;
    if (destinationMode === 'projeto' && selectedColumnId && selectedProjectId) {
      loadTasksInColumn(selectedColumnId, selectedProjectId);
    } else if (destinationMode === 'escritorio' && selectedColumnId && selectedSectorId) {
      loadTasksInColumn(selectedColumnId, null);
    } else {
      setColumnTasks([]);
    }
  }, [selectedColumnId, selectedProjectId, selectedSectorId, destinationMode]);

  const handleSelectExistingTask = (taskId: string) => {
    setSelectedExistingTaskId(taskId);
    if (taskId === "") {
      setTitle(""); setDescription(""); setChecklist([]); setTempChecklist([]); setAssigneeId(null); setStatus("todo");
      setStatusRevertedFromDone(false);
      setStatusLeftStandby(false);
      setAssigneeConflict(null);
      setCollaborators([]);
      setPendingCollaboratorIds([]);
    } else {
      const existing = columnTasks.find((t) => t.id === taskId);
      if (existing) {
        setTitle(existing.content); setDescription(existing.description || ""); setPriority(existing.priority || "medium");
        const existingStatus = (existing as any).task_status || existing.status || "standby";
        const wasDone = existingStatus === "done" || !!existing.completed;
        // Decisão do Pedro — escolher uma tarefa CONCLUÍDA aqui não deve dar uma
        // agenda nova a algo que continua marcado como concluído; vira Revisão
        // automaticamente, com aviso visível. Usuário ainda pode trocar antes de salvar.
        setStatus(wasDone ? "review" : existingStatus);
        setStatusRevertedFromDone(wasDone);
        // Q-D.11 / BUG-1: vincular uma tarefa em Standby que ainda não tinha início, com o início já preenchido (ex.:
        // clique num horário do Calendário), tira do Standby na hora — com aviso; pode trocar antes de salvar
        const leavesStandby = !wasDone && existingStatus === "standby" && !!dateStart && !existing.start_date;
        if (leavesStandby) setStatus("todo");
        setStatusLeftStandby(leavesStandby);

        // Ajuste C — o responsável da tarefa vinculada não sobrescreve o inicial
        // em silêncio. 4 casos, decisão do Pedro (28/09/2026):
        const initialId = initialAssigneeIdRef.current;
        const existingAssigneeId = existing.assignee_id || null;
        const existingAssigneeName = (existing as any).assignee?.full_name || "esse responsável";
        const existingAssigneeActive = (existing as any).assignee?.is_active !== false;
        setAssigneeConflict(null);
        if (!existingAssigneeId) {
          // 1. Sem responsável → mantém o inicial.
          setAssigneeId(initialId);
        } else if (existingAssigneeId === initialId) {
          // 2. Mesmo responsável → nada muda.
          setAssigneeId(existingAssigneeId);
        } else if (!existingAssigneeActive) {
          // 4. Responsável arquivado/inativo → usa o inicial automaticamente, com aviso.
          setAssigneeId(initialId);
          setAssigneeConflict({
            type: "archived",
            existingAssigneeName,
            initialAssigneeId: initialId,
            initialAssigneeName: teamMembers.find((m) => m.id === initialId)?.full_name || "Ninguém (Standby)",
          });
        } else {
          // 3. Outro responsável ATIVO → mostra o atual da tarefa, com aviso + escolha.
          setAssigneeId(existingAssigneeId);
          setAssigneeConflict({
            type: "active_conflict",
            existingAssigneeName,
            initialAssigneeId: initialId,
            initialAssigneeName: teamMembers.find((m) => m.id === initialId)?.full_name || "Ninguém (Standby)",
          });
        }

        // Ajuste colaboradores — vincular passa a se comportar como edição real:
        // carrega os colaboradores atuais da tarefa (task_collaborators), descarta
        // qualquer escolha pendente feita antes de vincular.
        setPendingCollaboratorIds([]);
        loadCollaborators(existing.id);
        loadChecklist(existing.id);
      }
    }
  };

  const handleSendComment = async () => {
    if (!newComment.trim() || !task) return;
    const res = await taskCommentService.add(task.id, newComment);
    if (!res.success) {
      // Item 284.2: o comentário continua no campo e no rascunho do aparelho
      await systemAlert(isNetworkError(res.error) ? TEXT_KEPT_MESSAGE : "Não foi possível enviar o comentário: " + (res.error || "erro desconhecido"));
      return;
    }
    setNewComment("");
    commentDraft.clear();
    // C1: a lista rola dentro da área das abas — depois de reler, o comentário novo (o último) fica à vista
    scrollCommentsToEndRef.current = true;
    loadComments(task.id);
  };
  useEffect(() => {
    if (!scrollCommentsToEndRef.current || loadingComments) return;
    scrollCommentsToEndRef.current = false;
    const el = commentsListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [comments, loadingComments]);
  // C1: o formulário do lançamento novo é o primeiro item da lista de horas, que rola — a lista vai para o topo quando ele abre
  useEffect(() => {
    if (timeLogForm && !timeLogForm.log) timeListRef.current?.scrollTo({ top: 0 });
  }, [timeLogForm]);

  // Item 274.6: só some da tela se o banco apagou (antes sumia e voltava ao reabrir)
  const handleDeleteComment = async (commentId: string) => {
    if (!(await systemConfirm("Excluir comentário?", { danger: true, confirmLabel: "Excluir" }))) return;
    const res = await taskCommentService.remove(commentId);
    if (!res.success) {
      await systemAlert(res.error || "Não foi possível apagar o comentário.");
      return;
    }
    if (task) loadComments(task.id);
  };

  // Edição de comentário — mesma regra do handleDeleteComment (só o autor edita o
  // próprio comentário, garantido pela policy de UPDATE em task_comments); sem
  // updated_at (coluna não existe na tabela, confirmado via information_schema).
  const startEditComment = (comment: Comment) => {
    setEditingCommentId(comment.id);
    setEditCommentValue(comment.content);
  };

  const cancelEditComment = () => {
    setEditingCommentId(null);
    setEditCommentValue("");
  };

  const handleEditComment = async (commentId: string) => {
    const trimmed = editCommentValue.trim();
    if (!trimmed) return;
    const res = await taskCommentService.update(commentId, trimmed);
    if (!res.success) {
      await systemAlert(res.error || "Não foi possível editar o comentário.");
      return;
    }
    setEditingCommentId(null);
    setEditCommentValue("");
    if (task) loadComments(task.id);
  };

  const finishStopTimer = async (adjustedMinutes?: number) => {
    if (!task || !activeLog) return;
    try {
      const stopped = await timeLogService.stopTimer(activeLog.id, adjustedMinutes);
      setActiveLog(null);
      // Pausa MANUAL: escolha rápida e opcional de status (fechar = manter). Concluída não pergunta nada.
      if (status !== "done") setPauseChoice({ minutes: stopped?.duration_minutes ?? 0 });
    } catch (error: any) {
      console.error("❌ Erro ao parar cronômetro:", error);
      await systemAlert("Erro ao parar o cronômetro: " + (error?.message || error));
    }
    setStopPrompt(null);
    loadTimeLogs(task.id);
  };

  const toggleTimer = async () => {
    if (!task) return;
    if (activeLog) {
      // Item 228/234 — timer longo (mais de 8h, ou que atravessou a madrugada — limite único em utils/dayGuard.ts):
      // confirma antes de gravar
      if (isLongTimer(activeLog.start_time)) {
        const elapsedMin = Math.round((Date.now() - new Date(activeLog.start_time).getTime()) / 60000);
        setStopPrompt({ elapsedMin, hours: String(Math.floor(elapsedMin / 60)), minutes: String(elapsedMin % 60), adjusting: false });
        return;
      }
      await finishStopTimer();
    } else {
      // Item 234/C — Play leva a tarefa para "Em andamento" (mão única: colocar "Em andamento" à mão NÃO liga o
      // cronômetro). Revisão continua Revisão (mudar faria o revision_count subir de novo ao voltar).
      const decision = decidePlayStatus(status);
      if (decision.action === "refuse") return; // Concluída: sem Play (o botão já vem desabilitado)
      if (decision.action === "confirm-unblock" && !await systemConfirm("Esta tarefa está travada. Destravar e começar?")) return;
      setPauseChoice(null);
      try {
        const newLog = await timeLogService.startTimer(task.id);
        setActiveLog(newLog);
        // Reaproveita o fluxo do dropdown de status: atualiza o pai (quadros) e mostra o "Salvo"
        if (decision.nextStatus) await updateLocalAndRemoteStatus(decision.nextStatus);
      } catch (error: any) {
        if (error instanceof TimerNeedsReviewError) return; // outro cronômetro está "longo": o DayGuard abriu o ajuste
        console.error("❌ Erro ao iniciar cronômetro:", error);
        await systemAlert(error?.message || "Erro ao iniciar o cronômetro.");
      }
      loadTimeLogs(task.id);
    }
  };

  const confirmAdjustedStop = async () => {
    if (!stopPrompt) return;
    const h = parseInt(stopPrompt.hours || "0", 10);
    const m = parseInt(stopPrompt.minutes || "0", 10);
    const total = h * 60 + m;
    if (isNaN(total) || m < 0 || m > 59 || total < 1 || total > stopPrompt.elapsedMin) {
      await systemAlert(`Informe um tempo entre 1 min e ${formatMinutesToHours(stopPrompt.elapsedMin)}.`);
      return;
    }
    await finishStopTimer(total);
  };

  const handleDeleteLog = async (logId: string) => {
    // Item 299 (D1, resposta 2): a janela diz a duração e de quem, em vermelho — é a única exclusão de horas que existe
    const log = timeLogs.find((l) => l.id === logId);
    const quem = log?.user?.full_name || "esta pessoa";
    const duracao = log
      ? (log.end_time ? formatHoras(log.duration_minutes || 0) : `um cronômetro em andamento (${formatHoras(Math.max(0, Math.round((Date.now() - new Date(log.start_time).getTime()) / 60000)))} até agora)`)
      : "";
    const quando = log ? ` — ${format(parseISO(log.start_time), "dd/MM HH:mm")}${log.end_time ? ` às ${format(parseISO(log.end_time), "HH:mm")}` : ""}` : "";
    const texto = log
      ? `Apagar o registro de ${duracao} de ${quem}${quando}?\n\nAs horas saem do desempenho, do custo do projeto e das Métricas. Não dá para desfazer.`
      : "Apagar este registro de horas? Não dá para desfazer.";
    if (!await systemConfirm(texto, { title: "Apagar registro de horas", danger: true, confirmLabel: "Apagar" })) return;
    try {
      await timeLogService.deleteLog(logId);
    } catch (error: any) {
      console.error("❌ Erro ao apagar lançamento:", error);
      await systemAlert("Erro ao apagar o lançamento: " + (error?.message || error));
    }
    if (task) loadTimeLogs(task.id);
  };

  // Item 228 — owner/admin/manager lançam/editam/apagam de qualquer pessoa; os demais só os próprios
  const canManageAllTimeLogs = ["owner", "admin", "manager"].includes(userRole);
  const canMutateTimeLog = (log: TimeLog) => canManageAllTimeLogs || log.user_id === userId;

  // Item 285: aberto pelas "Horas a conferir" — vai para a aba pedida e abre a edição do lançamento (uma vez por abertura)
  const initialEditDoneRef = useRef<string | null>(null);
  // Item 287 (ajuste B): aberto numa aba e sem lançamento para editar, rola até as abas (ficam abaixo dos campos da
  // tarefa) — senão a aba pedida está ativa mas fora da vista
  const tabsRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
      if (!initialEditLogId) window.setTimeout(() => tabsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
    }
    if (!isOpen) initialEditDoneRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, task?.id]);
  useEffect(() => {
    if (!isOpen || !initialEditLogId || initialEditDoneRef.current === initialEditLogId) return;
    const log = timeLogs.find((l) => l.id === initialEditLogId);
    if (!log || !log.end_time || !canMutateTimeLog(log)) return;
    initialEditDoneRef.current = initialEditLogId;
    setTimeLogForm({ log });
    // o formulário fica na aba Tempo, mais abaixo na janela — rola até ele
    window.setTimeout(() => {
      document.querySelector(`[data-time-log-edit="${log.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialEditLogId, timeLogs, userRole, userId]);

  const handleSubmitTimeLog = async (v: TimeLogFormValues) => {
    if (!task || !timeLogForm) return;
    const hours = parseInt(v.hours || "0", 10);
    const minutes = parseInt(v.minutes || "0", 10);
    setSavingTimeLog(true);
    try {
      const editing = timeLogForm.log;
      if (editing) {
        await timeLogService.updateLog(editing.id, {
          currentStart: editing.start_time,
          date: v.date,
          hours,
          minutes,
          description: v.description.trim(),
          revisionNumber: canManageAllTimeLogs && v.revision !== (editing.revision_number ?? 0) ? v.revision : undefined
        });
      } else {
        await timeLogService.logManualTime({
          taskId: task.id,
          hours,
          minutes,
          description: v.description.trim(),
          date: v.date,
          userId: canManageAllTimeLogs && v.personId && v.personId !== userId ? v.personId : undefined,
          revisionNumber: canManageAllTimeLogs && v.revision !== revisionCount ? v.revision : undefined
        });
      }
      setTimeLogForm(null);
      await loadTimeLogs(task.id);
    } catch (error: any) {
      console.error("❌ Erro ao salvar lançamento:", error);
      // Bloco 60: o convite pendente não recebe horas — a mensagem do banco já é a frase para a tela
      await systemAlert(error?.code === 'horas_convite_pendente' ? humanizeDbMessage(error.message) : "Erro ao salvar o lançamento: " + (error?.message || error));
    } finally {
      setSavingTimeLog(false);
    }
  };

  const todayStr = () => format(new Date(), "yyyy-MM-dd");

  const handleAssigneeChange = async (newAssigneeId: string | null) => {
    // Trava "não agendar sem responsável" (Bloco 25; decisões do Pedro de 08/11/2026, inclusive a A.3): tirar o responsável
    // de uma tarefa agendada — com início e fim (gravados ou só preenchidos aqui) ou com agendamento a mais desta rodada —
    // pergunta e desagenda junto. Cancelar não muda nada. Na tarefa já gravada, a mudança é gravada na hora, como o
    // Desagendar, em três passos (a mesma ordem de projectTaskService.removeAssigneeAndUnschedule): (1) a tarefa sem início e
    // fim, ainda com o responsável — se o banco recusar, nada é apagado (Item 275.5); (2) os agendamentos a mais desta rodada
    // (os de revisões anteriores são histórico e ficam); (3) a tarefa sem o responsável. O banco recusa tirar o responsável
    // enquanto houver agendamento a mais desta rodada.
    if (!newAssigneeId && assigneeId) {
      const rodada = task?.revision_count ?? 0;
      const blocksToRemove = task?.id ? timeBlocks.filter(b => b.revision_number == null || b.revision_number === rodada) : [];
      const savedDates = !!task?.id && !!(task.start_date || task.due_date);
      if (savedDates || blocksToRemove.length > 0 || dateStart || dateEnd) {
        if (!(await systemConfirm(REMOVER_RESPONSAVEL_MSG, { title: "Tirar o responsável", confirmLabel: "Tirar e desagendar" }))) return;
        if (task?.id && (savedDates || blocksToRemove.length > 0)) {
          setLoading(true);
          try {
            if (savedDates && await failed(await onUpdate(task.id, { start_date: null, due_date: null }), "Não foi possível desagendar a tarefa.")) return;
            if (blocksToRemove.length > 0) {
              const blocksRes = await taskTimeBlockService.deleteBlocks(blocksToRemove.map(b => b.id));
              if (!blocksRes.success) {
                console.error('❌ Erro ao remover agendamentos adicionais:', blocksRes.error);
                await systemAlert("A tarefa ficou sem início e fim, mas os agendamentos a mais não foram removidos, e o responsável continua. Tente de novo.");
                return;
              }
              setTimeBlocks(prev => prev.filter(b => !blocksToRemove.some(r => r.id === b.id)));
              setCurrentBlockIndex(0);
              await onBlockDeleted?.();
            }
            if (await failed(await onUpdate(task.id, { assignee_id: null }), "A tarefa foi desagendada, mas não foi possível tirar o responsável.")) return;
            const recalc = await recalculateTaskEstimate(task.id);
            if (recalc.success && recalc.data !== undefined) setProgrammedHours(recalc.data.toString());
            else if (!recalc.success) console.error('Erro ao recalcular estimativa:', recalc.error);
          } finally {
            setLoading(false);
          }
        }
        setDateStart(""); setTimeStart("09:00");
        setDateEnd(""); setTimeEnd("10:00");
        setIsAllDay(false);
      }
    }
    setAssigneeId(newAssigneeId); setAssigneeConflict(null);
  };

  // Início (data OU hora) sempre ajusta o Fim para preservar a duração; Fim nunca ajusta o Início.
  const commitStartChange = (newDateStr: string, newTimeStr: string) => {
    if (!newDateStr || isNaN(new Date(newDateStr).getTime())) {
      setDateStart(newDateStr);
      setTimeStart(newTimeStr);
      return;
    }

    // Parse HH:MM (or HH:MM:SS) into total minutes
    const parseMinutesOfDay = (t: string): number | null => {
      const p = t.match(/^(\d{1,2}):(\d{2})/);
      return p ? +p[1] * 60 + +p[2] : null;
    };
    // Combina data (+ hora, se não for Dia Todo) num único timestamp UTC comparável.
    const toStartMs = (dateStr: string, timeStr: string): number | null => {
      const dayMs = parseDateUTC(dateStr);
      if (dayMs === null) return null;
      if (isAllDay) return dayMs;
      const mins = parseMinutesOfDay(timeStr);
      return mins === null ? null : dayMs + mins * 60000;
    };
    const fromMs = (ms: number) => {
      const d = new Date(ms);
      const pad = (n: number) => String(n).padStart(2, '0');
      return {
        date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
        time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
      };
    };

    // Duração mínima de fallback quando não há duração original a preservar (mesma convenção usada em
    // GlobalCalendar.tsx para arrastar da barra lateral / modo fantasma: 1h com horário, mesmo dia se Dia Todo).
    const MIN_DURATION_MS = isAllDay ? 0 : 3600000;

    const newStartMs = toStartMs(newDateStr, newTimeStr);
    const prevStartMs = toStartMs(prevDateStartRef.current, prevStartTimeRef.current);

    let nextDateEnd: string | null = null;
    let nextTimeEnd: string | null = null;
    let nextAutoAdjusted = false;

    try {
      if (newStartMs !== null && prevStartMs === null) {
        // Caso especial: a tarefa nunca teve um início válido — não existe duração original a preservar.
        // Concilia com o prazo já existente: dateEnd (precisão de minuto) tem prioridade sobre
        // deadlineDate (só data — comparado/promovido em granularidade de dia, sem inventar horário).
        if (dateEnd) {
          const priorEndMs = toStartMs(dateEnd, timeEnd);
          if (priorEndMs !== null && priorEndMs <= newStartMs) {
            // Conflito: prazo já existente ficaria em/antes do novo início. Aplica a duração mínima
            // (1h com horário / mesmo dia se Dia Todo) em vez de salvar due_date <= start_date
            // ou inventar uma duração arbitrária.
            const { date: ed, time: et } = fromMs(newStartMs + MIN_DURATION_MS);
            nextDateEnd = ed;
            nextTimeEnd = et;
            nextAutoAdjusted = true;
          }
          // Se priorEndMs > newStartMs, o prazo já é válido — nada a mudar.
        } else if (deadlineDate) {
          const priorEndDayMs = parseDateUTC(deadlineDate);
          const newStartDayMs = parseDateUTC(newDateStr);
          if (priorEndDayMs !== null && newStartDayMs !== null) {
            if (priorEndDayMs >= newStartDayMs) {
              nextDateEnd = deadlineDate; // promove o prazo existente, sem tocar em timeEnd
            } else {
              const { date: ed, time: et } = fromMs(newStartMs + MIN_DURATION_MS);
              nextDateEnd = ed;
              nextTimeEnd = et;
              nextAutoAdjusted = true;
            }
          }
        } else {
          // Nunca teve nenhum prazo (sem due_date e sem start_date) — aplica a mesma duração padrão
          // do drag-and-drop no Calendário (1h com horário / mesmo dia se Dia Todo), sem aviso,
          // já no primeiro onBlur, em vez de deixar o Fim em branco até uma segunda edição.
          // Prazo Final NÃO é preenchido automaticamente aqui — nasce sempre vazio, só manual.
          const { date: ed, time: et } = fromMs(newStartMs + MIN_DURATION_MS);
          nextDateEnd = ed;
          nextTimeEnd = et;
        }
      } else if (newStartMs !== null && prevStartMs !== null) {
        // Já existia um início válido — preserva a duração original (início -> fim), nunca o contrário.
        const priorEndMs = toStartMs(dateEnd, timeEnd);
        if (priorEndMs !== null) {
          const durationMs = priorEndMs - prevStartMs; // pode ser negativo em dado legado/inconsistente
          let newEndMs = newStartMs + durationMs;
          if (newEndMs <= newStartMs) {
            // Duração preservada seria zero ou negativa (fim <= início), independente da causa.
            // Aplica a duração mínima (1h com horário / mesmo dia se Dia Todo) em vez de duração zero.
            newEndMs = newStartMs + MIN_DURATION_MS;
            nextAutoAdjusted = true;
          }
          const { date: ed, time: et } = fromMs(newEndMs);
          nextDateEnd = ed;
          nextTimeEnd = et;
        }
      }
    } catch {}

    setDateStart(newDateStr);
    setTimeStart(newTimeStr);
    if (nextDateEnd !== null) setDateEnd(nextDateEnd);
    if (nextTimeEnd !== null && !isAllDay) setTimeEnd(nextTimeEnd);
    setDateEndAutoAdjusted(nextAutoAdjusted);

    // Recalcula a estimativa automática (Dia Todo) com os valores finais de início/fim
    // já ajustados acima — mesma regra usada no checkbox isAllDay: sobrescreve sempre.
    if (isAllDay && assigneeId) {
      const finalDateEnd = nextDateEnd !== null ? nextDateEnd : dateEnd;
      const estimate = calculateAllDayEstimate(assigneeId, newDateStr, finalDateEnd, teamMembers);
      if (estimate !== null) setProgrammedHours(estimate.toString());
    }
  };

  // Item 122 do changelog — mesmo mecanismo de commitStartChange acima, espelhado pro
  // bloco secundário do carrossel: Início (data OU hora) sempre ajusta o Fim do bloco
  // pra preservar a duração original; Fim nunca ajusta o Início. Blocos nunca são "Dia
  // Todo" (sempre allDay: false, mesmo padrão de GlobalCalendar.tsx) e sempre chegam
  // aqui já com um início/fim válidos carregados (nunca o caso "primeira vez" que
  // commitStartChange trata acima) — por isso é mais enxuta, sem essas duas ramificações.
  const commitBlockStartChange = (newDateStr: string, newTimeStr: string) => {
    if (!newDateStr || isNaN(new Date(newDateStr).getTime())) {
      setBlockDateStart(newDateStr);
      setBlockTimeStart(newTimeStr);
      return;
    }

    const parseMinutesOfDay = (t: string): number | null => {
      const p = t.match(/^(\d{1,2}):(\d{2})/);
      return p ? +p[1] * 60 + +p[2] : null;
    };
    const toStartMs = (dateStr: string, timeStr: string): number | null => {
      const dayMs = parseDateUTC(dateStr);
      if (dayMs === null) return null;
      const mins = parseMinutesOfDay(timeStr);
      return mins === null ? null : dayMs + mins * 60000;
    };
    const fromMs = (ms: number) => {
      const d = new Date(ms);
      const pad = (n: number) => String(n).padStart(2, '0');
      return {
        date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
        time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
      };
    };

    const MIN_DURATION_MS = 3600000; // 1h — mesma duração mínima de fallback do bloco principal

    const newStartMs = toStartMs(newDateStr, newTimeStr);
    const prevStartMs = toStartMs(prevBlockDateStartRef.current, prevBlockStartTimeRef.current);

    let nextDateEnd: string | null = null;
    let nextTimeEnd: string | null = null;

    try {
      if (newStartMs !== null && prevStartMs !== null) {
        const priorEndMs = toStartMs(blockDateEnd, blockTimeEnd);
        if (priorEndMs !== null) {
          const durationMs = priorEndMs - prevStartMs;
          let newEndMs = newStartMs + durationMs;
          if (newEndMs <= newStartMs) {
            // Duração preservada seria zero ou negativa — aplica a duração mínima em vez disso.
            newEndMs = newStartMs + MIN_DURATION_MS;
          }
          const { date: ed, time: et } = fromMs(newEndMs);
          nextDateEnd = ed;
          nextTimeEnd = et;
        }
      }
    } catch {}

    setBlockDateStart(newDateStr);
    setBlockTimeStart(newTimeStr);
    if (nextDateEnd !== null) setBlockDateEnd(nextDateEnd);
    if (nextTimeEnd !== null) setBlockTimeEnd(nextTimeEnd);
  };

  // card_color ainda não faz parte do whitelist de campos de
  // projectTaskService.updateTask/createTask (allowedKeys/insert fixo) — persistido
  // aqui via update direto e escopado (id + office_id), sem tocar em
  // projectTaskService.ts (fora do escopo desta tarefa). Só chamado em contexto de
  // tarefa de setor (mesma condição que exibe o seletor de cor).
  const persistCardColor = async (taskId: string) => {
    try {
      const userId = await sessionService.getUserId();
      if (!userId) return;
      const officeId = await sessionService.getOfficeId(userId);
      const { error } = await projectTaskService.updateCardColorRaw(taskId, cardColor, officeId); // Item 275.8
      if (error) console.error("Erro ao salvar cor do card:", error);
    } catch (error) {
      console.error("Erro ao salvar cor do card:", error);
    }
  };

  const handleSave = async () => {
    if (!canEditContent) return;

    if (task && currentBlockIndex > 0) {
      const block = timeBlocks[currentBlockIndex - 1];
      if (!block || !blockDateStart || !blockDateEnd) return;
      setLoading(true);
      try {
        const startISO = new Date(`${blockDateStart}T${blockTimeStart}`).toISOString();
        const endISO   = new Date(`${blockDateEnd}T${blockTimeEnd}`).toISOString();
        const { error } = await taskTimeBlockService.updateBlockTimes(block.id, startISO, endISO);
        if (!error) {
          setTimeBlocks(prev => prev.map(b =>
            b.id === block.id ? { ...b, start_time: startISO, end_time: endISO } : b
          ));
          onBlockDeleted?.();
          if (task) {
            const recalc = await recalculateTaskEstimate(task.id);
            if (recalc.success && recalc.data !== undefined) setProgrammedHours(recalc.data.toString());
            else if (!recalc.success) console.error('Erro ao recalcular estimativa:', recalc.error);
          }
        } else {
          console.error('❌ Erro ao atualizar bloco:', error);
        }
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
      return;
    }

    if (!title.trim() && !selectedExistingTaskId) return await systemAlert("Digite o nome da tarefa.");
    // Item 300 (R4-21): tarefa de Escritório sem coluna era gravada sem coluna e virava avulsa (sumia do quadro do setor).
    // Item 301 (parte 7, resposta 10 do Pedro): sem coluna escolhida, ela vai sozinha para a PRIMEIRA coluna do setor;
    // setor sem coluna nenhuma continua avisando.
    let autoSectorColumnId: string | null = null;
    if (!task && destinationMode === "escritorio" && selectedSectorId && !selectedColumnId && !fixedSectorId) {
      let cols = sectorColumns;
      if (cols.length === 0) {
        const fresh = await sectorService.getSectorColumns(selectedSectorId);
        cols = fresh.success && fresh.data ? fresh.data : [];
      }
      if (cols.length === 0) {
        return await systemAlert("Este setor ainda não tem colunas. Crie uma coluna no quadro do setor (Escritório) antes de pôr tarefas nele.");
      }
      autoSectorColumnId = cols[0].id;
    }
    setLoading(true);
    try {
      let startISO = null; let endISO = null;
      if (dateStart && dateEnd) {
        // Última defesa contra Fim < Início (comparação em UTC puro) — o onChange de
        // #date-end já clampa na origem, isso cobre qualquer estado que chegue aqui de outra forma.
        const startDayMs = parseDateUTC(dateStart);
        const endDayMs = parseDateUTC(dateEnd);
        const safeDateEnd = (startDayMs !== null && endDayMs !== null && endDayMs < startDayMs) ? dateStart : dateEnd;
        if (isAllDay) { startISO = dateStart; endISO = safeDateEnd; }
        else { startISO = new Date(`${dateStart}T${timeStart}`).toISOString(); endISO = new Date(`${safeDateEnd}T${timeEnd}`).toISOString(); }
      }
      // Trava "não agendar sem responsável" (Bloco 25; decisão do Pedro de 08/11/2026): a data pode ser preenchida, mas a
      // tarefa não salva com início e fim sem responsável. A mesma conta da guarda a_guard_project_tasks_agenda do banco: a
      // tarefa antiga já agendada sem responsável (de antes da trava) continua salvando enquanto as datas ficarem como estão
      if (startISO && endISO && !assigneeId) {
        const mesmoInstante = (a: string, b?: string | null) => !!b && parseDateSafe(a).getTime() === parseDateSafe(b).getTime();
        const antigaComoEstava = !!task?.id && !selectedExistingTaskId && !task.assignee_id
          && mesmoInstante(startISO, task.start_date) && mesmoInstante(endISO, task.due_date);
        if (!antigaComoEstava) {
          await systemAlert(semResponsavelMsg(), { title: "A tarefa precisa de responsável" });
          if (canChangeAssignee) document.getElementById("task-assignee")?.focus();
          return;
        }
      }

      let finalStatus = assigneeId && status === "standby" && !selectedProjectId ? "todo" : status;
      // Q-D.11 / BUG-1: agendar uma tarefa em Standby — preencher o início de uma tarefa que não tinha (nova, criada
      // pelo Calendário, ou vinculada de uma fase, como as do template) — tira ela do Standby: vira "A Fazer"
      const linkedExisting = selectedExistingTaskId ? columnTasks.find((t) => t.id === selectedExistingTaskId) : null;
      const hadStartBefore = task ? !!task.start_date : !!linkedExisting?.start_date;
      if (finalStatus === "standby" && startISO && !hadStartBefore) finalStatus = "todo";
      const commonData = {
        content: title, description, priority: priority as any,
        assignee_id: assigneeId || null,
        project_id: selectedProjectId || null,
        column_id: selectedColumnId || autoSectorColumnId || null,
        status: finalStatus, task_status: finalStatus,
        start_date: startISO, due_date: endISO,
        deadline_date: deadlineDate || null,
        blocked_reason: blockedReason || null,
        // Item 271.19 (#11): a estimativa só vai no payload de owner/admin/manager (D-18) e — Item 306 (08/11/2026) — do
        // Coordenador que está na equipe do projeto
        ...(canChangeEstimate ? { estimated_hours: parseFloat(estimatedHours) || 0 } : {}),
      };

      const isSectorTask = !!fixedSectorId || !!selectedSectorId;

      if (task) {
        // Item 274.12: só os campos que mudaram (status e task_status vão juntos quando um deles mudou)
        const changes = changedFields(commonData, task as unknown as Record<string, unknown>);
        if ("status" in changes || "task_status" in changes) { changes.status = commonData.status; changes.task_status = commonData.task_status; }
        if (Object.keys(changes).length > 0) {
          if (await failed(await onUpdate(task.id, changes), "Não foi possível salvar a tarefa.")) return; // Item 274.4
        }
        if (isSectorTask) await persistCardColor(task.id);
        const recalc = await recalculateTaskEstimate(task.id);
        if (recalc.success && recalc.data !== undefined) setProgrammedHours(recalc.data.toString());
        else if (!recalc.success) console.error('Erro ao recalcular estimativa:', recalc.error);
        descDraft.clear(); // Item 284.2: salvo — o rascunho da descrição sai do aparelho
        onClose();
      }
      else if (selectedExistingTaskId) {
        // Item 274.12: idem para a tarefa existente vinculada pela fase
        const changes = changedFields(commonData, (linkedExisting || null) as unknown as Record<string, unknown> | null);
        if ("status" in changes || "task_status" in changes) { changes.status = commonData.status; changes.task_status = commonData.task_status; }
        if (Object.keys(changes).length > 0) {
          if (await failed(await onUpdate(selectedExistingTaskId, changes), "Não foi possível salvar a tarefa.")) return; // Item 274.4
        }
        if (isSectorTask) await persistCardColor(selectedExistingTaskId);
        onSave(); onClose();
      }
      else {
        const res = await projectTaskService.createTask({ ...commonData, position: 0 } as any);
        // Item 270: recusado pelo banco (ex.: fora da equipe do projeto) → o modal continua aberto, com o aviso
        if (!res.success) await systemAlert(res.error || "Erro ao criar a tarefa.");
        if (res.success && res.data) {
          if (isSectorTask) await persistCardColor(res.data.id);

          // Aviso não bloqueante — a tarefa já foi criada com sucesso, uma falha
          // aqui nunca desfaz o INSERT. Antes, uma falha em item de checklist já
          // era engolida em silêncio (Promise.all sem checar o resultado); agora os
          // dois (checklist e colaboradores, Etapa D) avisam do mesmo jeito.
          const postCreateWarnings: string[] = [];

          if (tempChecklist.length > 0) {
            const sAny = taskChecklistService as any;
            if (sAny.addItem) {
              const checklistResults = await Promise.all(tempChecklist.map((i) => sAny.addItem(res.data!.id, i)));
              if (checklistResults.some((r: any) => !r?.success)) {
                postCreateWarnings.push("nem todos os itens do checklist foram salvos");
              }
            }
          }

          if (pendingCollaboratorIds.length > 0) {
            const collabResults = await Promise.all(
              pendingCollaboratorIds.map((uid) => taskCollaboratorService.addCollaborator(res.data!.id, uid))
            );
            if (collabResults.some((r) => !r.success)) {
              postCreateWarnings.push("nem todos os colaboradores foram adicionados");
            }
          }

          if (postCreateWarnings.length > 0) {
            await systemAlert(`Tarefa criada, mas ${postCreateWarnings.join(" e ")}. Adicione o que faltar pela edição da tarefa.`);
          }

          // programmed_hours nasce no DEFAULT (0) da coluna — sem isso, uma tarefa
          // criada com data já preenchida (clique/arrasto no Calendário) só ganhava
          // a estimativa automática no PRÓXIMO save manual (ramo `if (task)` acima,
          // que já chama isso). Ponto único de cálculo, sem duplicar lógica aqui.
          const recalc = await recalculateTaskEstimate(res.data.id);
          if (!recalc.success) console.error('Erro ao recalcular estimativa da tarefa recém-criada:', recalc.error);
          // Ponto G — enriquece com o que o INSERT sozinho não devolve (relações de
          // projeto/aba), usando dados que este modal já tem carregados, pra quem
          // chama onSave poder mostrar a tarefa na hora sem esperar um reload
          // completo (loadData(false) do Calendário recarrega o escritório inteiro).
          // Achado aceito: o filtro "Em Obra só na coluna Geral" (GlobalCalendar.tsx)
          // roda só dentro do loadData, não nos filtros ao vivo — uma tarefa nova
          // criada direto numa fase que não é "Geral" de um projeto Em Obra pode
          // ficar visível por alguns segundos a mais que o normal, até o loadData
          // de fundo terminar e corrigir. Não fechado aqui pra não exigir uma
          // consulta nova (status do projeto) que o modal não carrega hoje.
          const enrichedTaskForCalendar = {
            ...res.data,
            programmed_hours: recalc.success ? recalc.data : res.data.programmed_hours,
            project: destinationMode === "projeto" && selectedProjectId
              ? { nome_project: projects.find((p) => p.id === selectedProjectId)?.nome_project || "" }
              : undefined,
            column: destinationMode === "escritorio" && selectedSectorId
              ? { sector_id: selectedSectorId, sector: { name: sectors.find((s) => s.id === selectedSectorId)?.name || "" } }
              : undefined,
            collaborator_ids: pendingCollaboratorIds,
          };
          onSave(enrichedTaskForCalendar); onClose();
        }
      }
    } catch (error) { console.error(error); await systemAlert("Erro ao salvar"); }
    finally { setLoading(false); }
  };

  // Q-D.11 / BUG-1: preencher o início de uma tarefa em Standby que não tinha início tira do Standby na hora (com aviso)
  const leaveStandbyIfScheduling = (newDateStart: string) => {
    if (!newDateStart || status !== "standby") return;
    const linked = selectedExistingTaskId ? columnTasks.find((t) => t.id === selectedExistingTaskId) : null;
    const hadStartBefore = task ? !!task.start_date : !!linked?.start_date;
    if (hadStartBefore) return;
    setStatus("todo");
    setStatusLeftStandby(true);
  };

  // Item 271.12 (D9): Travado passa por um passo com o motivo; o UPDATE leva status + task_status + blocked_reason
  const requestBlockedStatus = (newStatus: string) => {
    if (!canEditContent) return;
    setShowStatusDropdown(false);
    setBlockedPrompt({ status: newStatus, reason: blockedReason || "" });
  };
  // Item 272.7: a janela é o componente único BlockedReasonPrompt (a mesma das outras telas); o motivo vem dela
  const confirmBlockedStatus = async (reason: string) => {
    if (!blockedPrompt) return;
    setBlockedPrompt(null);
    setBlockedReason(reason);
    await updateLocalAndRemoteStatus(blockedPrompt.status, { blocked_reason: reason || null });
  };

  const updateLocalAndRemoteStatus = async (newStatus: string, extra: Record<string, unknown> = {}) => {
    if (!canEditContent) return;
    statusTouchedRef.current = true; // Item 272.6
    const previousStatus = status;
    setStatus(newStatus);
    setStatusLeftStandby(false);
    setShowStatusDropdown(false);
    const isDone = newStatus === "done";
    if (task) {
      // Item 274.4: recusa do banco → avisa e o status volta ao que era
      if (await failed(await onUpdate(task.id, { status: newStatus, task_status: newStatus, completed: isDone, ...extra }), "Não foi possível mudar o status.")) {
        setStatus(previousStatus);
        return;
      }
    }
    // Item 228 — o banco fecha os cronômetros abertos ao concluir/entrar em revisão
    // (trigger stop_open_timers_on_done); recarrega pra o Play voltar ao estado parado.
    if (task && (newStatus === "done" || newStatus === "review")) {
      setStopPrompt(null);
      await loadTimeLogs(task.id);
    }
    // Item 225 (nova direção) — 'review' pode disparar o trigger que arquiva
    // o agendamento e zera start_date/due_date/incrementa revision_count no
    // banco; onUpdate não devolve a linha atualizada, então busca de novo
    // aqui pra não deixar carrossel/campos de data/contador de revisão com
    // valor velho (achado real: badge "Revisão 06" desatualizado no modal).
    if (task && newStatus === 'review') {
      const fresh = await projectTaskService.getTaskById(task.id);
      const data: any = fresh.success ? fresh.data : null;
      if (data) {
        setRevisionCount(data.revision_count || 0);
        if (!data.start_date && !data.due_date) {
          setDateStart(""); setTimeStart("09:00");
          setDateEnd(""); setTimeEnd("10:00");
          setIsAllDay(false);
        }
        await loadTimeBlocks(task.id);
        // loadTimeBlocks(taskId) sem targetBlockId já volta pro índice 0 —
        // reforçado aqui pra deixar explícito que o carrossel nunca fica
        // apontando pra um índice que não existe mais depois do arquivamento.
        setCurrentBlockIndex(0);
      }
    }
    // Item 153 — só dispara depois do await acima terminar sem lançar erro.
    setStatusJustSaved(true);
  };

  const handleUpdateRevisionCount = async () => {
    if (!canManage || !task) return;
    const newCount = parseInt(revisionInput, 10);
    if (isNaN(newCount) || newCount < 0) { await systemAlert("Digite um número válido (0 ou maior)."); return; }
    const result = await projectTaskService.updateRevisionCount(task.id, revisionCount, newCount);
    if (result.success) {
      setRevisionCount(newCount);
      setShowRevisionEditor(false);
    } else {
      await systemAlert("Erro ao atualizar revisão: " + result.error);
    }
  };

  const toggleTaskCompletion = async () => {
    const isDone = status === "done";
    await updateLocalAndRemoteStatus(isDone ? "todo" : "done");
  };

  const handleUnschedule = async () => {
    if (!task) return;

    if (currentBlockIndex > 0) {
      const block = timeBlocks[currentBlockIndex - 1];
      if (!block) return;
      // Item 224 (correção, 3º ajuste) — bloco de rodada ANTERIOR é registro de
      // trabalho já feito, não um agendamento comum — confirmação extra antes de
      // apagar (mesmo texto usado ao arrastar esse bloco pra "A Agendar").
      if (isViewingArchivedBlock) {
        const label = String(block.revision_number).padStart(2, '0');
        if (!await systemConfirm(`Este é o registro do trabalho da Revisão ${label}. Apagar mesmo assim?`)) return;
      }
      setLoading(true);
      try {
        const { error } = await taskTimeBlockService.deleteBlock(block.id);
        if (!error) {
          setTimeBlocks(prev => prev.filter(b => b.id !== block.id));
          setCurrentBlockIndex(prev => Math.max(0, prev - 1));
          onBlockDeleted?.();
          const recalc = await recalculateTaskEstimate(task.id);
          if (recalc.success && recalc.data !== undefined) setProgrammedHours(recalc.data.toString());
          else if (!recalc.success) console.error('Erro ao recalcular estimativa:', recalc.error);
        } else {
          console.error('❌ Erro ao remover bloco:', error);
        }
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
      return;
    }

    // Item 200 — mesma confirmação e mesmo comportamento do desagendar pela sidebar
    // (GlobalCalendar.tsx, handleDragToSidebar): antes só limpava start_date/due_date
    // da tarefa e deixava os task_time_blocks órfãos no calendário.
    // Item 224 (correção) — remove só os blocos da RODADA ATUAL (revision_number
    // === revision_count) e os sem revision_number (criados antes deste item);
    // blocos de revisões ANTERIORES (revision_number < revision_count) são
    // histórico — mantidos.
    const currentRevisionCount = task.revision_count ?? 0;
    const blocksToRemove = timeBlocks.filter(b => b.revision_number == null || b.revision_number === currentRevisionCount);
    const blocksToKeep = timeBlocks.filter(b => b.revision_number != null && (b.revision_number as number) < currentRevisionCount);
    const confirmMsg = blocksToRemove.length > 0
      ? (blocksToKeep.length > 0
          ? `Desagendar remove ${blocksToRemove.length} agendamento(s) desta rodada. Os registros de revisões anteriores serão mantidos. Confirmar?`
          : `Essa tarefa tem ${blocksToRemove.length} agendamento(s) adicional(is). Desagendar irá remover todos. Confirmar?`)
      : "Retirar do calendário?";
    if (await systemConfirm(confirmMsg)) {
      setLoading(true);
      try {
        // Item 275.5: primeiro a tarefa — se o banco recusar, nada é apagado (antes os agendamentos adicionais saíam primeiro
        // e ficavam perdidos quando a tarefa era recusada)
        if (await failed(await onUpdate(task.id, { start_date: null, due_date: null }), "Não foi possível desagendar a tarefa.")) return; // Item 274.4
        if (blocksToRemove.length > 0) {
          const blocksRes = await taskTimeBlockService.deleteBlocks(blocksToRemove.map(b => b.id));
          if (!blocksRes.success) {
            console.error('❌ Erro ao remover agendamentos adicionais:', blocksRes.error);
            await systemAlert('A tarefa foi desagendada, mas os agendamentos adicionais não foram removidos. Abra a tarefa de novo e tente outra vez.');
            return; // a janela continua aberta
          }
          setTimeBlocks(blocksToKeep);
          await onBlockDeleted?.(); // a tela por trás (Calendário) recarrega já sem os agendamentos adicionais
        }
        const recalc = await recalculateTaskEstimate(task.id);
        if (!recalc.success) console.error('Erro ao recalcular estimativa:', recalc.error);
        onClose();
      }
      catch (e) { console.error(e); }
      finally { setLoading(false); }
    }
  };

  // Item 275.9: abre "Repetir tarefa"; sem data salva, começa com a data e o horário que estão na janela (se houver)
  const openRecurrenceForm = async () => {
    setShowRepeatMenu(false);
    // Trava "não agendar sem responsável" (Bloco 25): a série copia o responsável da tarefa de origem
    if (!task?.assignee_id) {
      await systemAlert("Para repetir esta tarefa, ela precisa de responsável: escolha o responsável e salve a tarefa antes.", { title: "A tarefa precisa de responsável" });
      return;
    }
    // A avulsa que outra pessoa criou e ainda não tem data: a primeira data é de quem pode mudar as datas dela (Q-D.1) —
    // sem isso o banco recusaria ao gravar
    if (!task.due_date && !canEditDates) {
      await systemAlert("Esta tarefa ainda não tem data, e a data dela é escolhida por quem a criou ou pela gestão. Peça para agendarem a tarefa e depois repita.", { title: "A tarefa precisa de data" });
      return;
    }
    setRecurrenceError(null);
    setRecurrenceFirstDate(dateStart || "");
    setRecurrenceFirstTimeStart(dateStart && !isAllDay ? timeStart : "");
    setRecurrenceFirstTimeEnd(dateStart && !isAllDay ? timeEnd : "");
    setShowRecurrenceForm(true);
  };

  // Item 275.9: a data da primeira repetição de uma tarefa que já tem data (a própria tarefa) — "20/10/2026, 15:30–16:30"
  const savedFirstRepetitionLabel = (): string => {
    if (!task?.due_date) return "";
    const due = new Date(task.due_date);
    if (isNaN(due.getTime())) return "";
    const allDay = due.getUTCHours() === 0 && due.getUTCMinutes() === 0;
    const day = allDay
      ? `${String(due.getUTCDate()).padStart(2, "0")}/${String(due.getUTCMonth() + 1).padStart(2, "0")}/${due.getUTCFullYear()}`
      : format(due, "dd/MM/yyyy");
    if (allDay) return `${day} (dia inteiro)`;
    const start = task.start_date ? new Date(task.start_date) : null;
    return start && !isNaN(start.getTime()) ? `${day}, ${format(start, "HH:mm")}–${format(due, "HH:mm")}` : `${day}, ${format(due, "HH:mm")}`;
  };

  const handleCreateRecurrence = async () => {
    if (!task) return;
    setRecurrenceError(null);

    // Item 275.9: a própria tarefa vira a primeira repetição; sem data salva, a data dela vem daqui
    let firstSchedule: { start_date: string; due_date: string } | null = null;
    if (!task.due_date) {
      if (!recurrenceFirstDate) {
        setRecurrenceError("Escolha a data da primeira repetição.");
        return;
      }
      const ts = recurrenceFirstTimeStart;
      const te = recurrenceFirstTimeEnd;
      if (!!ts !== !!te) {
        setRecurrenceError("Informe o horário de início e de fim, ou deixe os dois vazios (dia inteiro).");
        return;
      }
      if (ts && te) {
        if (te <= ts) {
          setRecurrenceError("O horário de fim precisa ser depois do início.");
          return;
        }
        firstSchedule = {
          start_date: new Date(`${recurrenceFirstDate}T${ts}`).toISOString(),
          due_date: new Date(`${recurrenceFirstDate}T${te}`).toISOString(),
        };
      } else {
        firstSchedule = { start_date: recurrenceFirstDate, due_date: recurrenceFirstDate };
      }
    }

    if (recurrenceEndType === "until_date" && !recurrenceEndDate) {
      setRecurrenceError("Selecione a data final.");
      return;
    }
    if (recurrenceEndType === "after_count" && (!recurrenceEndCount || parseInt(recurrenceEndCount) < 1)) {
      setRecurrenceError("Informe quantas vezes a tarefa deve se repetir.");
      return;
    }

    setSavingRecurrence(true);
    try {
      const result = await taskRecurrenceService.createRecurrence(
        task.id,
        recurrenceFrequency,
        recurrenceEndType,
        recurrenceEndType === "until_date" ? recurrenceEndDate : null,
        recurrenceEndType === "after_count" ? parseInt(recurrenceEndCount) : null,
        firstSchedule
      );

      if (result.success) {
        onSave();
        onClose();
      } else {
        setRecurrenceError(result.error || "Erro ao criar recorrência");
      }
    } catch (e: any) {
      setRecurrenceError(e.message || "Erro ao criar recorrência");
    } finally {
      setSavingRecurrence(false);
    }
  };

  const handleDuplicateTask = async () => {
    if (!task) return;
    setDuplicateError(null);

    if (!duplicateDate) {
      setDuplicateError("Selecione a data.");
      return;
    }

    setSavingDuplicate(true);
    try {
      const result = await projectTaskService.duplicateTask(task.id, duplicateDate);

      if (result.success) {
        onSave();
        onClose();
      } else {
        setDuplicateError(result.error || "Erro ao duplicar tarefa");
      }
    } catch (e: any) {
      setDuplicateError(e.message || "Erro ao duplicar tarefa");
    } finally {
      setSavingDuplicate(false);
    }
  };

  const handleDeleteWrapper = async (alreadyConfirmed = false) => {
    if (!task) return;
    // Item 274.4: só fecha se apagou (recusa do banco → aviso; a tarefa continua na tela)
    // R7 (ajustes do Ralph, 09/11/2026): a confirmação diz o nome da tarefa e o que sai junto
    const nome = (task.content || "").trim();
    const pergunta = `Excluir a tarefa${nome ? ` "${nome}"` : ""}?\n\nO checklist, os comentários e os agendamentos dela saem junto. Não dá para desfazer.`;
    if (alreadyConfirmed || (await systemConfirm(pergunta, { title: "Excluir tarefa", danger: true, confirmLabel: "Excluir tarefa" }))) {
      const r = await onDelete(task.id);
      // Item 309: a recusa do banco (ex.: cronômetro ligado) com os nomes dos papéis do escritório
      if (await failed(r && r.success === false ? { ...r, error: humanizeDbMessage(r.error) } : r, "Não foi possível excluir a tarefa.")) return;
      onClose();
    }
  };

  // Item 299 (D1): HORAS NUNCA SE PERDEM SEM QUERER. Tarefa com horas lançadas não é excluída (antes do Item 299 só havia
  // o aviso do Item 270 e as horas iam junto, pela cascata do banco): a janela diz quantas e de quem e oferece
  // "Concluir a tarefa" e "Ver as horas" (aba Tempo, onde cada registro pode ser apagado à mão).
  // Item 309 (decisão de 07/11/2026): a tarefa de SETOR se exclui mesmo com horas — o aviso diz que as horas ficam no
  // Escritório; com o cronômetro ligado, não (pare antes). Resultado: false = não exclui; "livre" = sem horas, segue com a
  // confirmação de sempre; "confirmada" = a pessoa já confirmou no aviso das horas.
  const allowDeleteWithoutHours = async (): Promise<false | "livre" | "confirmada"> => {
    if (!task) return false;
    const r = await taskHoursService.getTasksHours([task.id], { confirmHidden: true });
    if (!r.success) {
      await systemAlert(`Não foi possível conferir as horas lançadas nesta tarefa (${r.error}). Nada foi excluído; tente de novo.`);
      return false;
    }
    const h = r.data.get(task.id);
    if (!h) return "livre";
    if (isSectorTaskSaved) {
      if (h.running || h.hidden) {
        await systemAlert("Esta tarefa está com o cronômetro ligado. Pare o cronômetro e exclua de novo.", { title: "Esta tarefa não pode ser excluída agora" });
        return false;
      }
      const ok = await systemConfirm(
        "As horas lançadas nesta tarefa serão mantidas no Escritório. Se quiser apagar as horas, apague-as uma a uma na aba Tempo e depois exclua a tarefa. Se precisar de uma tarefa igual, crie de novo.",
        { title: "Excluir tarefa", danger: true, confirmLabel: "Excluir" },
      );
      return ok ? "confirmada" : false;
    }
    const podeConcluir = status !== "done" && canEditContent;
    const escolha = await systemChoose(
      `Ela tem ${textoHoras(h)}. As horas lançadas nunca são apagadas junto com a tarefa.\n\n${podeConcluir ? "Você pode concluir a tarefa, ou ver as horas na aba Tempo" : "Você pode ver as horas na aba Tempo"} — lá, cada registro pode ser apagado à mão, por quem lançou ou pela gestão.`,
      {
        title: "Esta tarefa não pode ser excluída",
        danger: true,
        choices: [
          ...(podeConcluir ? [{ value: "concluir", label: "Concluir a tarefa", tone: "primary" as const }] : []),
          { value: "horas", label: "Ver as horas" },
        ],
      },
    );
    if (escolha === "concluir") await updateLocalAndRemoteStatus("done");
    else if (escolha === "horas") setActiveTab("time");
    return false;
  };

  // Item 299 (D1): a prévia de uma série mostra quais ocorrências ficam por terem horas; null = não deu para conferir
  const loadPreviewHours = async (ids: string[]): Promise<boolean> => {
    const r = await taskHoursService.getTasksHours(ids, { confirmHidden: true });
    if (!r.success) {
      await systemAlert(`Não foi possível conferir as horas lançadas nas ocorrências (${r.error}). Nada foi alterado; tente de novo.`);
      return false;
    }
    setPreviewHours(r.data);
    return true;
  };

  // Item 299 (resposta 3): "2 ocorrências foram mantidas porque têm horas lançadas: 12/11 e 19/11."
  const keptMessage = (keptIds: string[], items: RecurrenceTaskPreview[]): string | null => {
    if (keptIds.length === 0) return null;
    const datas = items.filter((i) => keptIds.includes(i.id)).map((i) => diaMes(i.due_date));
    return keptIds.length === 1
      ? `1 ocorrência foi mantida porque tem horas lançadas: ${juntarComE(datas)}.`
      : `${keptIds.length} ocorrências foram mantidas porque têm horas lançadas: ${juntarComE(datas)}.`;
  };

  // Clique nos botões Desagendar/Excluir: se a tarefa faz parte de uma recorrência,
  // abre o seletor de escopo em vez de executar direto. Sem recurrence_id, comportamento
  // atual inalterado.
  const handleUnscheduleClick = () => {
    // "Remover Bloco" (agendamento secundário) não tem relação com a série
    // recorrente — só a ação de Desagendar a data principal precisa do seletor.
    if (currentBlockIndex > 0) {
      handleUnschedule();
      return;
    }
    if (task?.recurrence_id) {
      setShowUnscheduleChoice(true);
    } else {
      handleUnschedule();
    }
  };

  const handleDeleteClick = async () => {
    if (task?.recurrence_id) {
      setShowDeleteChoice(true); // as horas de cada ocorrência são conferidas na escolha
      return;
    }
    const permitido = await allowDeleteWithoutHours(); // Item 299 (D1); Item 309: setor com horas, com o aviso
    if (!permitido) return;
    handleDeleteWrapper(permitido === "confirmada");
  };

  // "Só esta" continua imediato. "Esta e as futuras" primeiro busca a lista real de
  // tarefas afetadas (mesma query interna usada por resolveForwardUnschedule, via
  // getForwardPreview) e mostra para confirmação antes de agir de verdade — mesmo
  // padrão do Excluir.
  const handleUnscheduleChoice = async (scope: "only" | "forward") => {
    if (!task) return;

    if (scope === "only") {
      setShowUnscheduleChoice(false);
      await handleUnschedule();
      return;
    }

    if (!task.recurrence_id) return;

    setLoadingUnschedulePreview(true);
    try {
      const [previewResult, firstResult] = await Promise.all([
        taskRecurrenceService.getForwardPreview(task.id, task.recurrence_id),
        taskRecurrenceService.isFirstOccurrence(task.id, task.recurrence_id),
      ]);
      if (previewResult.success) {
        if (!(await loadPreviewHours((previewResult.data || []).map((i) => i.id)))) return; // Item 299 (D1)
        setUnschedulePreview(previewResult.data || []);
        setUnscheduleKeepId(firstResult.success && firstResult.isFirst ? task.id : null);
      } else {
        await systemAlert(previewResult.error || "Erro ao carregar a lista de tarefas afetadas");
      }
    } finally {
      setLoadingUnschedulePreview(false);
    }
  };

  // Se a clicada é a "âncora efetiva" da série (mais antiga entre as ainda
  // abertas, não entre todas desde a origem): só ela é desagendada (fica
  // visível), o resto do lote é excluído. Senão: o lote inteiro (incluindo a
  // clicada) é excluído. A exclusão de verdade passa por projectTaskService.
  // deleteTask, sempre em sequência (nunca Promise.all) — cada chamada já resolve
  // sozinha promoteSourceTaskIfNeeded (Item 107) antes de excluir, então rodar em
  // paralelo arriscaria duas chamadas lendo/promovendo a mesma linha de
  // task_recurrences ao mesmo tempo. Em sequência, cada exclusão sempre enxerga o
  // estado já atualizado pela anterior.
  const handleConfirmScopedUnschedule = async () => {
    if (!task || !task.recurrence_id || !unschedulePreview) return;

    setProcessingRecurrenceChoice(true);
    try {
      const resolveResult = await taskRecurrenceService.resolveForwardUnschedule(task.id, task.recurrence_id);
      if (!resolveResult.success) {
        await systemAlert(resolveResult.error || "Erro ao desagendar as ocorrências futuras");
        return;
      }

      const failedIds: string[] = [];
      for (const id of resolveResult.idsToDelete || []) {
        const deleteResult = await projectTaskService.deleteTask(id);
        if (!deleteResult.success) failedIds.push(id);
      }

      if (failedIds.length > 0) {
        await systemAlert(`${failedIds.length} ocorrência(s) da série não puderam ser excluídas. Tente novamente.`);
        return;
      }

      // Item 299 (resposta 3): as ocorrências com horas ficaram como estavam — a tela diz quais (depois de fechar a prévia)
      const mantidas = keptMessage(resolveResult.keptIds || [], unschedulePreview);
      setUnschedulePreview(null);
      setUnscheduleKeepId(null);
      setShowUnscheduleChoice(false);
      if (mantidas) await systemAlert(mantidas);
      onSave();
      onClose();
    } finally {
      setProcessingRecurrenceChoice(false);
    }
  };

  // "Só esta" continua imediata. "Esta e as futuras"/"Série inteira" primeiro buscam
  // a lista real de tarefas afetadas (mesma query interna de deleteForward/
  // deleteEntireSeries) e mostram para confirmação antes de qualquer delete de verdade.
  const handleDeleteChoice = async (scope: "only" | "forward" | "series") => {
    if (!task) return;

    if (scope === "only") {
      setShowDeleteChoice(false);
      if (!(await allowDeleteWithoutHours())) return; // Item 299 (D1); Item 309: setor com horas, com o aviso
      const r = await onDelete(task.id);
      if (await failed(r && r.success === false ? { ...r, error: humanizeDbMessage(r.error) } : r, "Não foi possível excluir a tarefa.")) return; // Item 274.4
      onClose();
      return;
    }

    if (!task.recurrence_id) return;

    setLoadingDeletePreview(true);
    try {
      const result = scope === "forward"
        ? await taskRecurrenceService.getForwardPreview(task.id, task.recurrence_id)
        : await taskRecurrenceService.getSeriesPreview(task.recurrence_id);

      if (result.success) {
        if (!(await loadPreviewHours((result.data || []).map((i) => i.id)))) return; // Item 299 (D1)
        setDeletePreview({ scope, items: result.data || [] });
      } else {
        await systemAlert(result.error || "Erro ao carregar a lista de tarefas afetadas");
      }
    } finally {
      setLoadingDeletePreview(false);
    }
  };

  const handleConfirmScopedDelete = async () => {
    if (!task || !task.recurrence_id || !deletePreview) return;

    setProcessingRecurrenceChoice(true);
    try {
      // Item 309 (decisão de 07/11/2026): na série de SETOR, as ocorrências com horas também saem (as horas ficam no
      // Escritório); nas outras, como no Item 299, só as sem horas
      const opcoes = { incluirComHoras: isSectorTaskSaved };
      const result = deletePreview.scope === "forward"
        ? await taskRecurrenceService.deleteForward(task.id, task.recurrence_id, opcoes)
        : await taskRecurrenceService.deleteEntireSeries(task.recurrence_id, opcoes);

      if (result.success) {
        // Item 299 (resposta 3): só as ocorrências sem horas saíram; a tela diz quais ficaram
        const mantidas = keptMessage(result.keptIds || [], deletePreview.items);
        setDeletePreview(null);
        setShowDeleteChoice(false);
        if (mantidas) await systemAlert(mantidas);
        onSave();
        onClose();
      } else {
        await systemAlert(humanizeDbMessage(result.error) || "Erro ao excluir as tarefas da recorrência");
      }
    } finally {
      setProcessingRecurrenceChoice(false);
    }
  };

  const handleAddCheckItem = async () => {
    if (!newItemText.trim()) return;
    const tId = task?.id || selectedExistingTaskId;
    if (tId) { const res = await taskChecklistService.addItem(tId, newItemText); if (res.data) setChecklist([...checklist, res.data]); }
    else setTempChecklist([...tempChecklist, newItemText]);
    setNewItemText("");
    // C1: a lista rola dentro da área das abas — o item novo (no fim) fica à vista
    window.requestAnimationFrame(() => { const el = checklistListRef.current; if (el) el.scrollTop = el.scrollHeight; });
  };

  const toggleCheckitem = async (id: string, c: boolean) => {
    setSavingChecklistItem(id);
    setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, completed: c } : i)));
    const result = await taskChecklistService.toggleItem(id, c, userId);
    if (!result.success) {
      // Service bloqueou (segunda camada de proteção, Item 111) — reverte o otimista.
      setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, completed: !c } : i)));
      await systemAlert(result.error || "Você não tem permissão para marcar/desmarcar este item.");
    }
    setTimeout(() => setSavingChecklistItem(null), 1500);
  };

  const handleCheckAll = async (c: boolean) => {
    setChecklist((prev) => prev.map((i) => ({ ...i, completed: c })));
    for (const item of checklist) { if (item.completed !== c) await taskChecklistService.toggleItem(item.id, c, userId); }
  };

  // Item 274.6: apagar item do checklist confere o resultado — recusa → aviso e o item volta (A8/B3 da varredura)
  // R7 (ajustes do Ralph, 09/11/2026): pede confirmação antes, com o texto do item — como o comentário e as horas
  const deleteCheckItem = async (id: string) => {
    const before = checklist;
    const item = before.find((i) => i.id === id);
    const texto = item?.content ? `Excluir o item "${item.content}" do checklist?` : "Excluir este item do checklist?";
    if (!(await systemConfirm(texto, { title: "Excluir item do checklist", danger: true, confirmLabel: "Excluir" }))) return;
    setChecklist((prev) => prev.filter((i) => i.id !== id));
    const res = await taskChecklistService.deleteItem(id);
    if (!res.success) {
      setChecklist(before);
      await systemAlert(res.error || "Não foi possível apagar o item do checklist.");
      if (task) loadChecklist(task.id);
    }
  };

  const deleteTempItem = (index: number) => setTempChecklist((prev) => prev.filter((_, i) => i !== index));

  // Item 275.1: editar o texto de um item já gravado — recusa do banco → aviso e o texto volta
  const startEditCheckItem = (item: { id: string; content: string }) => {
    setEditingCheckItemId(item.id);
    setEditCheckItemValue(item.content);
  };
  const cancelEditCheckItem = () => {
    setEditingCheckItemId(null);
    setEditCheckItemValue("");
  };
  const saveCheckItemText = async (id: string) => {
    const text = editCheckItemValue.trim();
    const current = checklist.find((i) => i.id === id);
    if (!current) return cancelEditCheckItem();
    if (!text) {
      await systemAlert("O item do checklist não pode ficar vazio. Para tirar o item, use a lixeira.");
      return;
    }
    if (text === current.content) return cancelEditCheckItem();
    const before = current.content;
    setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, content: text } : i)));
    cancelEditCheckItem();
    const res = await taskChecklistService.updateChecklistItem(id, { content: text });
    if (!res.success) {
      setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, content: before } : i)));
      await systemAlert(res.error || "Não foi possível alterar o item do checklist.");
    }
  };

  const handleAssignCheckItem = async (id: string, uId: string | null) => {
    setChecklist((prev) => prev.map((i) => (i.id === id ? { ...i, assignee_id: uId || undefined } : i)));
    const res = await taskChecklistService.assignChecklistItem(id, uId);
    if (!res.success) {
      console.error("Erro ao atribuir item:", res.error);
      await systemAlert("Erro ao atribuir responsável. Tente novamente.");
      loadChecklist(task!.id);
    }
  };

  const handleChecklistDragEnd = async (result: DropResult) => {
    const { destination, source } = result;
    if (!destination || destination.index === source.index) return;
    const reordered = [...checklist];
    const [moved] = reordered.splice(source.index, 1);
    reordered.splice(destination.index, 0, moved);
    const reindexed = reordered.map((item, idx) => ({ ...item, order_index: idx }));
    const before = checklist;
    setChecklist(reindexed);
    // Item 274.6: reordenar confere o resultado — recusa → aviso e a ordem volta
    const res = await taskChecklistService.batchUpdateChecklistOrder(reindexed.map((i) => ({ id: i.id, order_index: i.order_index })), task?.id);
    if (!res.success) {
      setChecklist(before);
      await systemAlert(res.error || "Não foi possível reordenar o checklist.");
      if (task) loadChecklist(task.id);
    }
  };

  const getAvailableAssignees = () => teamMembers;
  const currentStatusConfig = getStatusConfig(status);
  const currentPriorityConfig = getPriorityConfig(priority);
  const totalMinutesSpent = timeLogs.reduce((acc, log) => acc + (log.duration_minutes || 0), 0) + Math.floor(elapsedTime / 60);
  // Item 224 (correção, 3º ajuste) — bloco de rodada ANTERIOR de revisão (registro
  // de trabalho já feito), usado pelo cabeçalho do carrossel e pelo botão
  // Desagendar/Remover Bloco/Apagar registro mais abaixo.
  const currentTimeBlock = currentBlockIndex > 0 ? timeBlocks[currentBlockIndex - 1] : undefined;
  const isViewingArchivedBlock = !!currentTimeBlock &&
    typeof currentTimeBlock.revision_number === 'number' &&
    (currentTimeBlock.revision_number as number) < (task?.revision_count || 0);

  if (!isOpen) return null;

  return (
    <div ref={setOverlayEl} className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200 phone-fullscreen-modal">
      {/* Item 280 (C-JANELAS): no telefone a janela ocupa a tela inteira (phone-fullscreen-modal em index.css) */}
      <div className="bg-white w-full max-w-4xl h-[90vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">

        {/* HEADER */}
        <div className="px-3 py-3 sm:px-6 sm:py-4 border-b border-gray-100 flex justify-between items-center gap-2 bg-white flex-shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 text-gray-500 text-sm font-medium">
            <div className="p-2 bg-primary-50 rounded-lg text-primary-600 shrink-0">
              {fixedProjectId ? <Layout size={20} /> : <Calendar size={20} />}
            </div>
            <span className="uppercase tracking-wider font-bold text-gray-400 text-xs hidden sm:inline">
              {task ? "Detalhes da Tarefa" : "Nova Tarefa"}
            </span>
            {/* Etiqueta (card_color) — indicador discreto, SOMENTE tarefa de setor
                (mesma condição que esconde Projeto/Fase). Popover com a paleta fixa,
                clique aplica na hora. Persistência inalterada (handleSave/card_color). */}
            {(!!fixedSectorId || !!selectedSectorId) && (
              <div className="relative" ref={cardColorPopoverRef}>
                <button
                  type="button"
                  onClick={() => setShowCardColorPopover((v) => !v)}
                  disabled={!canEditContent}
                  className="group flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
                  title={cardColor ? "Etiqueta" : "Etiqueta: sem cor"}
                >
                  <span
                    className={`w-4 h-4 rounded-full transition-all flex-shrink-0 ${cardColor ? "group-hover:ring-2 group-hover:ring-offset-1 group-hover:ring-gray-300" : "border-2 border-gray-300 bg-white group-hover:border-gray-400"}`}
                    style={cardColor ? { backgroundColor: cardColor } : undefined}
                  />
                  <span className="uppercase tracking-wider font-bold text-gray-400 text-xs">Etiqueta</span>
                </button>
                {showCardColorPopover && (
                  <div className="absolute left-0 top-full mt-2 z-20 bg-white border border-gray-200 rounded-lg shadow-lg p-3 w-40 animate-in fade-in zoom-in-95 duration-100">
                    <p className="text-[10px] font-bold text-gray-400 uppercase mb-2">Etiqueta</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => { setCardColor(null); setShowCardColorPopover(false); }}
                        disabled={!canEditContent}
                        className={`w-6 h-6 rounded-full border-2 border-gray-300 bg-white flex items-center justify-center transition-all disabled:opacity-50 disabled:cursor-not-allowed ${!cardColor ? "ring-2 ring-offset-1 ring-gray-400" : ""}`}
                        title="Sem cor"
                      >
                        {!cardColor && <Check size={12} className="text-gray-500" />}
                      </button>
                      {CARD_COLOR_PALETTE.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => { setCardColor(c); setShowCardColorPopover(false); }}
                          disabled={!canEditContent}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-all disabled:opacity-50 disabled:cursor-not-allowed ${cardColor === c ? "ring-2 ring-offset-1 ring-gray-400" : ""}`}
                          style={{ backgroundColor: c }}
                          title={c}
                        >
                          {cardColor === c && <Check size={12} className="text-white" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {/* Bloco 37 (V1-12): projeto que não se lê (o embed `project` da lista veio nulo) e sem nome pela função — o botão
                fica desligado. B2: com o nome pela função (ou a marca project_hidden), o botão simplesmente SOME — o nome do
                projeto fica no seletor, só para leitura */}
            {task && task.project_id && projectButtonDecided && isProjectUnavailable(task) && !hiddenProjectTitle && !isProjectHidden(taskEmbed) && (
              <span
                className="ml-2 flex items-center gap-1 text-xs font-medium text-gray-400 italic bg-gray-50 px-2 py-1 rounded cursor-not-allowed"
                title="Você não tem acesso a este projeto"
              >
                <ExternalLink size={12} /> {PROJECT_UNAVAILABLE}
              </span>
            )}
            {task && task.project_id && projectButtonDecided && !isProjectUnavailable(task) && !projectPageHidden && (
              <button
                type="button"
                onClick={() => requestClose(() => openFromHere(`/projects/${task.project_id}`))}
                className="ml-2 flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-800 bg-primary-50 px-2 py-1 rounded transition-colors"
                title="Abrir página do projeto"
              >
                <ExternalLink size={12} /> Projeto
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {task && (
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleTaskCompletion(); }}
                disabled={!canEditContent}
                title={status === "done" ? "Concluída" : "Marcar Concluída"}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all shadow-sm ${!canEditContent ? "opacity-50 cursor-not-allowed bg-gray-100 text-gray-400" : status === "done" ? "bg-green-600 text-white hover:bg-green-700" : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50"}`}
              >
                <CheckCircle2 size={18} className={status === "done" ? "text-white" : ""} />
                <span className="hidden sm:inline">{status === "done" ? "Concluída" : "Marcar Concluída"}</span>
              </button>
            )}
            <button type="button" onClick={() => requestClose()} aria-label="Fechar" className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400 hover:text-gray-600">
              <X size={24} />
            </button>
          </div>
        </div>

        {/* BODY */}
        {/* C1 (10/11/2026): os espaços ENTRE os blocos pela metade (32 → 16 px); o respiro da borda de 32 → 24 px dos lados e
            16 em cima e embaixo no computador (o cabeçalho e o rodapé também com 16 em cima e embaixo e 24 dos lados — a
            borda da esquerda alinhada nos três) */}
        <div ref={setBodyEl} className="flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4 bg-white">
          {task && (
            <TimeTrackerCard
              estimated={estimatedHours} setEstimated={setEstimatedHours}
              programmed={programmedHours}
              activeTime={totalMinutesSpent} isRunning={!!activeLog}
              onToggleTimer={toggleTimer} elapsedDisplay={formatElapsedTime(elapsedTime)}
              canEdit={isAssignee}
              canEditEstimate={canChangeEstimate}
              disallowStopWhenNotOwner={false}
              estimateLocked={isSecondaryBlock}
              playBlockedReason={status === "done" ? "Tarefa concluída — reabra a tarefa para cronometrar (ou use Lançar hora)" : undefined}
            />
          )}

          {/* Item 234/C — depois de "Pausar tarefa" (manual): escolha rápida e opcional de status */}
          {task && pauseChoice && (
            <PauseStatusChoice
              title={task.content}
              minutes={pauseChoice.minutes}
              status={status}
              onKeep={() => setPauseChoice(null)}
              onDone={() => { setPauseChoice(null); updateLocalAndRemoteStatus("done"); }}
              onBlocked={() => { setPauseChoice(null); requestBlockedStatus("blocked"); }}
            />
          )}

          {systemDialog}
          {/* Item 271.12 (D9) / 272.7: motivo do travamento pedido antes de gravar Travado — janela única do sistema */}
          {blockedPrompt && (
            <BlockedReasonPrompt
              initialReason={blockedPrompt.reason}
              onCancel={() => setBlockedPrompt(null)}
              onConfirm={(reason) => { void confirmBlockedStatus(reason); }}
            />
          )}

          {/* Item 228/234 — aviso ao parar timer longo (>8h ou que virou a madrugada) */}
          {task && stopPrompt && (
            <div className="-mt-2 mb-4 p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
              <p className="text-sm font-bold text-amber-800">
                O cronômetro da tarefa ficou ligado por {formatMinutesToHours(stopPrompt.elapsedMin)}. Está certo ou quer ajustar?
              </p>
              {stopPrompt.adjusting && (
                <div className="flex items-center gap-2 text-xs text-gray-700">
                  <input type="number" min={0} value={stopPrompt.hours} onChange={(e) => setStopPrompt({ ...stopPrompt, hours: e.target.value })} className="w-16 px-2 py-1 border border-gray-200 rounded" /> h
                  <input type="number" min={0} max={59} value={stopPrompt.minutes} onChange={(e) => setStopPrompt({ ...stopPrompt, minutes: e.target.value })} className="w-16 px-2 py-1 border border-gray-200 rounded" /> min
                </div>
              )}
              <div className="flex gap-2">
                {stopPrompt.adjusting ? (
                  <button type="button" onClick={confirmAdjustedStop} className="px-3 py-1.5 text-xs bg-primary-600 text-white rounded font-bold hover:bg-primary-700">Salvar ajuste</button>
                ) : (
                  <>
                    <button type="button" onClick={() => finishStopTimer()} className="px-3 py-1.5 text-xs bg-primary-600 text-white rounded font-bold hover:bg-primary-700">Está certo</button>
                    <button type="button" onClick={() => setStopPrompt({ ...stopPrompt, adjusting: true })} className="px-3 py-1.5 text-xs bg-white border border-amber-300 text-amber-700 rounded font-bold hover:bg-amber-100">Ajustar</button>
                  </>
                )}
                <button type="button" onClick={() => setStopPrompt(null)} className="px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-100 rounded">Cancelar (a tarefa continua contando)</button>
              </div>
            </div>
          )}

          {!fixedSectorId && (
            <div className={`bg-gray-50 p-4 rounded-xl border border-gray-200 mb-4 ${isProjectLocked || isReadOnlyForMemberStructure ? "opacity-80" : ""}`}>
              {/* Destino: Projeto | Escritório — decisão do Pedro (28/09/2026). Modal
                  não pode crescer: mesma caixa, mesmos 2 slots, só troca a FONTE dos
                  dropdowns. Desabilitado numa tarefa já existente (isProjectLocked),
                  mesmo critério que já trava Projeto/Fase hoje — trocar o destino de
                  uma tarefa existente não é suportado por este modal. */}
              <div className="flex items-center gap-1 mb-3 bg-gray-200/70 p-1 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => { setDestinationMode('projeto'); setSelectedSectorId(''); setSelectedColumnId(''); }}
                  disabled={isProjectLocked || isReadOnlyForMemberStructure}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors disabled:cursor-not-allowed ${destinationMode === 'projeto' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}
                >
                  Projeto
                </button>
                <button
                  type="button"
                  onClick={() => { setDestinationMode('escritorio'); setSelectedProjectId(''); setSelectedColumnId(''); }}
                  disabled={isProjectLocked || isReadOnlyForMemberStructure || !canUseOfficeSectors}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors disabled:cursor-not-allowed ${destinationMode === 'escritorio' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}
                >
                  Escritório
                </button>
              </div>

              {destinationMode === 'projeto' ? (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="project-select" className="block text-xs font-bold text-gray-500 mb-2 uppercase">Projeto</label>
                    <SearchableSelect
                      id="project-select"
                      options={[
                        ...projects
                          .filter((p) => (!hiddenProposalIds.has(p.id) && (!isTeamRole || myTeamProjectIds.has(p.id))) || p.id === selectedProjectId)
                          .map((p) => ({ id: p.id, label: p.nome_project })),
                        // Bloco 37 (V1-12): a tarefa de um projeto que não se lê (embed nulo) mostra o rótulo no lugar do nome;
                        // B2: com o nome pela função do banco (ou pelo embed da lista), o nome — só para leitura (o seletor está travado)
                        ...(task && selectedProjectId && !projects.some((p) => p.id === selectedProjectId) && lockedProjectLabel()
                          ? [{ id: selectedProjectId, label: lockedProjectLabel() as string }]
                          : []),
                      ]}
                      value={selectedProjectId}
                      onChange={setSelectedProjectId}
                      placeholder="Selecione o projeto..."
                      disabled={isProjectLocked || isReadOnlyForMemberStructure}
                    />
                  </div>
                  <div>
                    <label htmlFor="column-select" className="block text-xs font-bold text-gray-500 mb-2 uppercase">Fase</label>
                    <SearchableSelect
                      id="column-select"
                      options={columns.map((c) => ({ id: c.id, label: c.title }))}
                      value={selectedColumnId}
                      onChange={setSelectedColumnId}
                      placeholder="Selecione a fase..."
                      disabled={!selectedProjectId || isProjectLocked || isReadOnlyForMemberStructure}
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="sector-select" className="block text-xs font-bold text-gray-500 mb-2 uppercase">Setor</label>
                    <SearchableSelect
                      id="sector-select"
                      options={sectors.map((s) => ({ id: s.id, label: s.name, color: s.color }))}
                      value={selectedSectorId}
                      onChange={(id) => { setSelectedSectorId(id); setSelectedColumnId(''); }}
                      placeholder="Selecione o setor..."
                      disabled={isProjectLocked || isReadOnlyForMemberStructure}
                    />
                  </div>
                  <div>
                    <label htmlFor="sector-column-select" className="block text-xs font-bold text-gray-500 mb-2 uppercase">Coluna</label>
                    <SearchableSelect
                      id="sector-column-select"
                      options={sectorColumns.map((c) => ({ id: c.id, label: c.title }))}
                      value={selectedColumnId}
                      onChange={setSelectedColumnId}
                      placeholder="Selecione a coluna..."
                      disabled={!selectedSectorId || isProjectLocked || isReadOnlyForMemberStructure}
                    />
                  </div>
                </div>
              )}
              {selectedColumnId && !task && !isReadOnlyForMemberStructure && (
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <label htmlFor="existing-task-select" className="block text-xs font-bold text-gray-500 mb-2 flex items-center gap-2">
                    <ListTodo size={14} /> VINCULAR TAREFA EXISTENTE
                  </label>
                  <select
                    id="existing-task-select" name="existing-task-select"
                    className="w-full bg-white border border-gray-300 rounded-lg p-2.5 text-sm outline-none"
                    value={selectedExistingTaskId}
                    onChange={(e) => handleSelectExistingTask(e.target.value)}
                  >
                    <option value="">-- Criar Nova Tarefa --</option>
                    {columnTasks.map((t) => {
                      const isDone = ((t as any).task_status === "done") || t.status === "done" || !!t.completed;
                      return (
                        <option key={t.id} value={t.id} style={isDone ? { color: "#059669" } : undefined}>
                          {t.content}{isDone ? " (Concluída)" : ""}
                        </option>
                      );
                    })}
                  </select>
                  {statusRevertedFromDone && selectedExistingTaskId && (
                    <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1.5">
                      <AlertCircle size={12} /> Status alterado de Concluída para Revisão — pode trocar antes de salvar.
                    </p>
                  )}
                  {statusLeftStandby && selectedExistingTaskId && (
                    <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1.5">
                      <AlertCircle size={12} /> Status alterado de Standby para A Fazer — a tarefa foi agendada. Pode trocar antes de salvar.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="mb-4">
            <input
              id="task-title" name="task-title" type="text"
              ref={titleInputRef}
              value={title} onChange={(e) => setTitle(e.target.value)}
              placeholder="O que precisa ser feito?" disabled={(!!task && !canEditContent) || isSecondaryBlock}
              title={isSecondaryBlock ? TASK_LEVEL_FIELD_LOCKED_MSG : undefined}
              autoComplete="off"
              className={`w-full px-3 py-0 text-3xl font-bold border-none outline-none rounded-lg focus:ring-2 focus:ring-primary-500 placeholder-gray-300 bg-transparent disabled:bg-transparent disabled:cursor-not-allowed ${status === "done" ? "text-gray-400 line-through decoration-gray-300" : "text-gray-900"}`}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div className="relative" ref={priorityDropdownRef}>
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase mb-2"><Flag size={14} /> Prioridade</label>
                  <button
                    ref={priorityButtonRef}
                    type="button"
                    onClick={() => {
                      // Item 132: sem atributo disabled nativo de propósito neste botão — é
                      // isso que permite o atalho de clicar aqui e já voltar pro Agendamento 1
                      // (currentBlockIndex 0), em vez de só travar e deixar o usuário procurar
                      // a seta do carrossel. Um input/textarea disabled de verdade não dispara
                      // onClick nenhum, por isso os outros campos deste gate (Título, Descrição
                      // etc.) só recebem o aviso, sem atalho — não é trivial replicar isso lá
                      // sem abrir mão do disabled nativo.
                      if (isSecondaryBlock) { setCurrentBlockIndex(0); return; }
                      if (canEditContent && !isRestrictedParticipant) setShowPriorityDropdown(!showPriorityDropdown);
                    }}
                    title={isSecondaryBlock ? TASK_LEVEL_FIELD_LOCKED_MSG_CLICKABLE : undefined}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-medium transition-all ${currentPriorityConfig.style} ${!canEditContent || isRestrictedParticipant || isSecondaryBlock ? "opacity-70 cursor-not-allowed" : ""}`}
                  >
                    <span className="capitalize">{currentPriorityConfig.label}</span>
                    <ChevronDown size={16} />
                  </button>
                  {showPriorityDropdown && !isSecondaryBlock && (
                    <FloatingLayer anchor={priorityButtonRef.current} align="stretch" gap={8} container={overlayEl} bounds={bodyEl} onMouseDown={(e) => e.stopPropagation()} className="bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
                      {["low", "medium", "high", "urgent"].map((p) => {
                        const config = getPriorityConfig(p);
                        return <div key={p} onClick={() => { setPriority(p); setShowPriorityDropdown(false); }} className={`px-4 py-3 text-sm cursor-pointer border-b border-gray-50 last:border-0 ${config.style} opacity-90 hover:opacity-100`}>{config.label}</div>;
                      })}
                    </FloatingLayer>
                  )}
                </div>
                <div className="relative" ref={statusDropdownRef}>
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase mb-2">
                    <CheckCircle2 size={14} /> Status
                    {statusJustSaved && (
                      <span className="flex items-center gap-1 normal-case text-[10px] font-semibold text-green-600 animate-in fade-in slide-in-from-left-2 duration-300">
                        <CheckCircle2 size={12} /> Salvo
                      </span>
                    )}
                    {revisionCount > 0 && (
                      <span className="relative inline-block" ref={revisionEditorRef}>
                        <span
                          ref={revisionBadgeRef}
                          onClick={() => { if (canManage) { setRevisionInput(String(revisionCount)); setShowRevisionEditor(v => !v); } }}
                          title={canManage ? "Clique para corrigir o número de revisão" : undefined}
                          className={`normal-case font-bold text-xs px-1.5 py-0.5 rounded bg-primary-100 text-primary-700 ${canManage ? "cursor-pointer hover:bg-primary-200" : ""}`}
                        >
                          Revisão {String(revisionCount).padStart(2, "0")}
                        </span>
                        {showRevisionEditor && canManage && (
                          <FloatingLayer anchor={revisionBadgeRef.current} align="start" gap={8} container={overlayEl} bounds={bodyEl} onMouseDown={(e) => e.stopPropagation()} className="bg-white border border-gray-200 rounded-xl shadow-xl p-3 w-40 normal-case">
                            <span className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Corrigir revisão</span>
                            <input
                              type="number" min={0} value={revisionInput}
                              onChange={(e) => setRevisionInput(e.target.value)}
                              className="w-full px-2 py-1.5 border border-gray-200 rounded text-sm mb-2"
                              autoFocus
                            />
                            <div className="flex gap-2">
                              <button type="button" onClick={handleUpdateRevisionCount} className="flex-1 px-2 py-1 bg-primary-600 text-white rounded text-xs font-bold hover:bg-primary-700">Salvar</button>
                              <button type="button" onClick={() => setShowRevisionEditor(false)} className="flex-1 px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold hover:bg-gray-200">Cancelar</button>
                            </div>
                          </FloatingLayer>
                        )}
                      </span>
                    )}
                  </label>
                  <button ref={statusButtonRef} type="button" onClick={() => canEditContent && !isRestrictedParticipant && setShowStatusDropdown(!showStatusDropdown)} className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-medium transition-all ${currentStatusConfig.style} ${!canEditContent || isRestrictedParticipant ? "opacity-80 cursor-not-allowed" : ""}`}>
                    <span>{currentStatusConfig.label}</span>
                    {canEditContent && !isRestrictedParticipant && <ChevronDown size={16} />}
                  </button>
                  {showStatusDropdown && canEditContent && !isRestrictedParticipant && (
                    <FloatingLayer anchor={statusButtonRef.current} align="stretch" gap={8} container={overlayEl} bounds={bodyEl} onMouseDown={(e) => e.stopPropagation()} className="bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
                      {["standby", "todo", "in_progress", "review", "blocked", "done"].map((s) => {
                        const config = getStatusConfig(s);
                        const isDisabled = s === "standby" && !!assigneeId && !selectedProjectId;
                        return (
                          <button
                            type="button"
                            key={s}
                            onClick={() => { if (!isDisabled) (s === "blocked" || s === "stuck") ? requestBlockedStatus(s) : updateLocalAndRemoteStatus(s); }}
                            title={isDisabled ? "Tarefas avulsas (sem projeto) com responsável não podem ficar em Standby" : undefined}
                            className={`w-full text-left px-4 py-3 text-sm border-b border-gray-50 last:border-0 ${config.style} ${isDisabled ? "opacity-40 line-through cursor-not-allowed" : "opacity-90 hover:opacity-100 cursor-pointer"}`}
                          >
                            {config.label}
                          </button>
                        );
                      })}
                    </FloatingLayer>
                  )}
                </div>
              </div>

              {(status === "stuck" || status === "blocked") && (
                <div>
                  <label htmlFor="blocked-reason" className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase mb-2">
                    <AlertCircle size={14} /> Motivo do travamento
                  </label>
                  <textarea
                    id="blocked-reason" name="blocked-reason" rows={2}
                    value={blockedReason} onChange={(e) => setBlockedReason(e.target.value)}
                    disabled={!canEditContent || isSecondaryBlock}
                    title={isSecondaryBlock ? TASK_LEVEL_FIELD_LOCKED_MSG : undefined}
                    placeholder="Opcional — por que essa tarefa está travada?"
                    className="w-full p-3 rounded-xl border text-sm outline-none resize-none bg-red-50 border-red-200 text-red-800 placeholder-red-300 focus:border-red-400 focus:ring-1 focus:ring-red-200 disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-200"
                  />
                </div>
              )}

              <div>
                <label htmlFor="deadline-date" className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase mb-2">
                  <CalendarX size={14} /> Prazo Final {(!canEditDates || isSecondaryBlock) && <Lock size={12} className="text-gray-400" />}
                </label>
                <div className="flex items-center gap-2">
                  <input id="deadline-date" name="deadline-date" type="date" value={deadlineDate} onChange={(e) => setDeadlineDate(e.target.value)} disabled={!canEditDates || isSecondaryBlock}
                    title={isSecondaryBlock ? TASK_LEVEL_FIELD_LOCKED_MSG : deadlineConflict ? "Fim do Trabalho está depois do Prazo Final" : deadlineMargin ? "Fim do Trabalho termina antes do Prazo Final" : undefined}
                    className={`flex-1 px-4 py-3 rounded-xl border text-sm outline-none transition-colors ${
                      !canEditDates || isSecondaryBlock
                        ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed"
                        : deadlineConflict
                          ? "bg-red-50 border-red-400 text-red-700 focus:border-red-500 focus:ring-1 focus:ring-red-300"
                          : deadlineMargin
                            ? "bg-amber-50 border-amber-400 text-amber-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-300"
                            : "bg-gray-50 border-gray-200 focus:border-red-500 focus:ring-1 focus:ring-red-200"
                    }`}
                  />
                  {deadlineDate && canEditDates && !isSecondaryBlock && (
                    <button type="button" onClick={() => setDeadlineDate("")} title="Limpar Prazo Final" className="text-gray-300 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition-colors flex-shrink-0">
                      <X size={16} />
                    </button>
                  )}
                </div>
                {deadlineConflict && (
                  <span className="text-xs text-red-600 mt-1 block">Fim do Trabalho está depois do Prazo Final.</span>
                )}
                {deadlineMargin && (
                  <span className="text-xs text-amber-600 mt-1 block">Fim do Trabalho termina antes do Prazo Final (há margem).</span>
                )}
              </div>

              <div className="space-y-3 pt-3 border-t border-gray-100">
                <div>
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase mb-2"><User size={14} /> Responsável Principal</label>
                  {/* Item 132: MemberSelect é componente compartilhado com disabled nativo — sem
                      atalho de clique aqui (disabled de verdade suprime o próprio onClick do
                      botão interno, então um wrapper com onClick nunca receberia o clique).
                      title no wrapper já é suficiente pro aviso, sem mexer no componente. */}
                  <div title={isSecondaryBlock ? TASK_LEVEL_FIELD_LOCKED_MSG : undefined}>
                    <MemberSelect members={teamMembers} selectedId={assigneeId} onSelect={handleAssigneeChange} buttonId="task-assignee" disabled={!canChangeAssignee || isRestrictedParticipant || isSecondaryBlock} placeholder="Ninguém (Standby)" variant="standard" showRemove={true} removeLabel="Remover responsável" menuContainer={overlayEl} menuBounds={bodyEl} />
                  </div>
                  {/* Trava "não agendar sem responsável" (Bloco 25): o aviso aparece assim que a data é preenchida sem responsável */}
                  {!assigneeId && !!dateStart && !!dateEnd && !isSecondaryBlock && (
                    <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1.5">
                      <AlertCircle size={12} />
                      {task?.id && !task.assignee_id && task.start_date && task.due_date
                        ? "Agendada sem responsável (de antes da trava): salva enquanto a data ficar como está."
                        : "Sem responsável, a tarefa não salva com data."}
                    </p>
                  )}
                  {assigneeConflict?.type === "active_conflict" && (
                    <div className="mt-2 text-xs text-amber-600">
                      <p className="font-medium flex items-center gap-1.5 mb-1"><AlertCircle size={12} /> Esta tarefa está com {assigneeConflict.existingAssigneeName}.</p>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => setAssigneeConflict(null)} className="px-2 py-1 rounded-md border border-amber-300 bg-white font-bold hover:bg-amber-50">
                          Manter {assigneeConflict.existingAssigneeName}
                        </button>
                        {canChangeAssignee && (
                          <button type="button" onClick={() => { setAssigneeId(assigneeConflict.initialAssigneeId); setAssigneeConflict(null); }} className="px-2 py-1 rounded-md border border-amber-300 bg-white font-bold hover:bg-amber-50">
                            Trocar para {assigneeConflict.initialAssigneeName}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {assigneeConflict?.type === "archived" && (
                    <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1.5">
                      <AlertCircle size={12} /> O responsável anterior ({assigneeConflict.existingAssigneeName}) está arquivado — a tarefa ficará com {assigneeConflict.initialAssigneeName}.
                    </p>
                  )}
                </div>

                {/* Colaboradores — Etapa 3: gerenciar (adicionar/remover) exige
                    canEditContent && !isRestrictedParticipant — mesma lógica de "não pode
                    mexer na estrutura da tarefa" aplicada ao resto do modal. Um colaborador
                    restrito continua vendo a lista, só não pode alterá-la. Etapa D —
                    passa a mostrar também na CRIAÇÃO (task null): sem id real ainda,
                    escolhas ficam em pendingCollaboratorIds e são gravadas só depois
                    do INSERT (handleSave), mesmo padrão já usado por tempChecklist.
                    Ajuste (28/09/2026) — com linkedTaskId (edição OU "Vincular Tarefa
                    Existente"), usa os colaboradores REAIS (collaborators), gravando
                    direto; colaborador arquivado mostra com etiqueta, sem sumir.
                    10/11/2026 (teste do Pedro): o campo é uma caixa no visual do Responsável
                    (MemberSelect variant="chips") — as etiquetas (foto + nome + x) e o
                    "+ Adicionar" dentro dela; a lista abre ancorada na caixa, com a largura
                    do campo, dentro da área que rola da janela (antes era o botãozinho "icon",
                    com a lista estreita alinhada pela direita dele, saindo pela esquerda). */}
                <div>
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase mb-2"><Users size={14} /> Colaboradores</label>
                  <MemberSelect
                    members={teamMembers.filter((m) => m.id !== assigneeId && !(linkedTaskId ? collaborators.some((c) => c.user_id === m.id) : pendingCollaboratorIds.includes(m.id)))}
                    selectedId={null}
                    onSelect={(uid) => { if (!uid) return; if (linkedTaskId) handleAddCollaborator(uid); else setPendingCollaboratorIds((prev) => [...prev, uid]); }}
                    disabled={!canEditContent || isRestrictedParticipant}
                    variant="chips"
                    buttonId="task-collaborators"
                    iconEmptyTitle="Adicionar colaborador"
                    emptyLabel="Adicionar"
                    menuContainer={overlayEl} menuBounds={bodyEl}
                  >
                    {(linkedTaskId
                      ? collaborators.map((c) => ({ key: c.id, userId: c.user_id, profile: c.profile }))
                      : pendingCollaboratorIds.map((uid) => ({ key: uid, userId: uid, profile: undefined }))
                    ).map(({ key, userId: uid, profile }) => {
                      const member = teamMembers.find((m) => m.id === uid);
                      const isArchived = !member && profile?.is_active === false;
                      const displayName = member?.full_name || profile?.full_name || "Usuário removido";
                      return (
                        <div key={key} className="flex items-center gap-1.5 pl-1 pr-2 py-1 max-w-full bg-gray-50 border border-gray-200 rounded-full">
                          <div className="w-5 h-5 rounded-full bg-primary-100 flex items-center justify-center text-[9px] font-bold text-primary-700 overflow-hidden flex-shrink-0">
                            {(member?.avatar_url || profile?.avatar_url) ? (
                              <img src={member?.avatar_url || profile?.avatar_url || undefined} className="w-full h-full object-cover" alt="" />
                            ) : (
                              displayName.substring(0, 1)
                            )}
                          </div>
                          <span className="text-xs font-medium text-gray-700 truncate max-w-[140px]">{displayName}</span>
                          {isArchived && (
                            <span className="text-[9px] font-bold uppercase text-gray-400 bg-gray-200 px-1.5 py-0.5 rounded-full flex-shrink-0">Arquivado</span>
                          )}
                          {canEditContent && !isRestrictedParticipant && (
                            // o clique no x não sobe para a caixa (senão abriria a lista junto)
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); if (linkedTaskId) handleRemoveCollaborator(uid); else setPendingCollaboratorIds((prev) => prev.filter((id) => id !== uid)); }}
                              className="p-0.5 -mr-0.5 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors flex-shrink-0"
                              title="Remover colaborador"
                              aria-label={`Remover ${displayName}`}
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {(linkedTaskId ? collaborators.length === 0 : pendingCollaboratorIds.length === 0) && (!canEditContent || isRestrictedParticipant) && (
                      <span className="text-xs text-gray-400 italic px-1">Nenhum colaborador nesta tarefa.</span>
                    )}
                  </MemberSelect>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 h-full flex flex-col">
              {/* Cabeçalho do carrossel */}
              <div className="flex items-center justify-between mb-3">
                <label className="flex items-center gap-2 text-sm font-bold text-gray-700 uppercase">
                  <Clock size={16} />
                  {isViewingArchivedBlock ? (
                    <>
                      Registro — Revisão {String(currentTimeBlock!.revision_number).padStart(2, '0')} (trabalho já feito)
                      <span className="text-gray-400 font-normal normal-case">({currentBlockIndex + 1}/{timeBlocks.length + 1})</span>
                    </>
                  ) : (
                    task && timeBlocks.length > 0
                      ? `Agendamento ${currentBlockIndex + 1} / ${timeBlocks.length + 1}`
                      : 'Agendamento'
                  )}
                </label>
                {task && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCurrentBlockIndex(i => Math.max(0, i - 1))}
                      disabled={currentBlockIndex === 0}
                      className="p-1 rounded hover:bg-gray-200 disabled:opacity-30 transition-colors text-gray-500"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentBlockIndex(i => Math.min(timeBlocks.length, i + 1))}
                      disabled={currentBlockIndex >= timeBlocks.length}
                      className="p-1 rounded hover:bg-gray-200 disabled:opacity-30 transition-colors text-gray-500"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>

              {/* Índice 0 — start_date / due_date (editável) */}
              {currentBlockIndex === 0 && (
                <>
                  <div className="flex items-center justify-end mb-3">
                    <label className="text-xs text-gray-500 cursor-pointer flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-sm hover:bg-gray-100 transition-colors">
                      <input type="checkbox" checked={isAllDay} onChange={(e) => {
                        const checked = e.target.checked;
                        setIsAllDay(checked);
                        // Só recalcula na transição false->true feita pelo usuário nesta sessão —
                        // carregar uma tarefa já Dia Todo passa por setIsAllDay direto, não por aqui.
                        if (checked) {
                          const estimate = calculateAllDayEstimate(assigneeId, dateStart, dateEnd, teamMembers);
                          if (estimate !== null) setProgrammedHours(estimate.toString());
                        }
                      }} disabled={!canEditDates} className="w-4 h-4 text-primary-600 rounded" />
                      <Sun size={12} className="text-orange-400" /> Dia Todo
                    </label>
                  </div>
                  <div className="space-y-3 flex-1">
                    <div>
                      <span className="text-xs font-bold text-gray-400 uppercase block mb-2">Início do Trabalho</span>
                      <div className="flex gap-3">
                        <input id="date-start" name="date-start" type="date" disabled={!canEditDates} className="flex-1 p-3 border border-gray-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100" value={dateStart} onFocus={() => { prevDateStartRef.current = dateStart; prevStartTimeRef.current = timeStart; }} onChange={(e) => { setDateStart(e.target.value); leaveStandbyIfScheduling(e.target.value); }} onBlur={(e) => commitStartChange(e.target.value, timeStart)} />
                        {!isAllDay && <input id="time-start" name="time-start" type="time" disabled={!canEditDates} className="w-28 p-3 border border-gray-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100" value={timeStart} onFocus={() => { prevDateStartRef.current = dateStart; prevStartTimeRef.current = timeStart; }} onChange={(e) => setTimeStart(e.target.value)} onBlur={(e) => commitStartChange(dateStart, e.target.value)} />}
                      </div>
                      {statusLeftStandby && !selectedExistingTaskId && (
                        <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1.5">
                          <AlertCircle size={12} /> Status alterado de Standby para A Fazer — a tarefa foi agendada. Pode trocar antes de salvar.
                        </p>
                      )}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-gray-400 uppercase block mb-2">Fim do Trabalho</span>
                      <div className="flex gap-3">
                        <input id="date-end" name="date-end" type="date" disabled={!canEditDates} className={`flex-1 p-3 border rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100 ${dateEndAutoAdjusted ? "border-amber-400 ring-1 ring-amber-200" : "border-gray-300"}`} value={dateEnd} onChange={(e) => {
                          const newValue = e.target.value;
                          const newEndDayMs = parseDateUTC(newValue);
                          const startDayMs = parseDateUTC(dateStart);
                          // Nunca permite Fim < Início — clampa pro próprio Início (comparação em UTC puro).
                          const clampedValue = (newEndDayMs !== null && startDayMs !== null && newEndDayMs < startDayMs)
                            ? dateStart
                            : newValue;
                          setDateEnd(clampedValue);
                          setDateEndAutoAdjusted(false);

                          if (isAllDay && assigneeId) {
                            const estimate = calculateAllDayEstimate(assigneeId, dateStart, clampedValue, teamMembers);
                            if (estimate !== null) setProgrammedHours(estimate.toString());
                          }
                        }} />
                        {!isAllDay && <input id="time-end" name="time-end" type="time" disabled={!canEditDates} className={`w-28 p-3 border rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100 ${dateEndAutoAdjusted ? "border-amber-400 ring-1 ring-amber-200" : "border-gray-300"}`} value={timeEnd} onChange={(e) => { setTimeEnd(e.target.value); setDateEndAutoAdjusted(false); }} />}
                      </div>
                      {dateEndAutoAdjusted && (
                        <span className="text-xs text-amber-600 mt-1 block">Ajustado automaticamente — revise se necessário</span>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Índice > 0 — bloco de task_time_blocks (editável) */}
              {currentBlockIndex > 0 && timeBlocks[currentBlockIndex - 1] && (
                <div className="space-y-3 flex-1">
                  {/* Item 224 (3º ajuste) — etiqueta amarela removida daqui: ficou
                      redundante com o cabeçalho "Registro — Revisão 0X (trabalho já
                      feito)" acima (isViewingArchivedBlock), que já cobre o mesmo caso. */}
                  <div>
                    <span className="text-xs font-bold text-gray-400 uppercase block mb-2">Início do Bloco</span>
                    <div className="flex gap-3">
                      <input type="date" disabled={!canEditDates}
                        className="flex-1 p-3 border border-gray-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
                        value={blockDateStart}
                        onFocus={() => { prevBlockDateStartRef.current = blockDateStart; prevBlockStartTimeRef.current = blockTimeStart; }}
                        onChange={(e) => setBlockDateStart(e.target.value)}
                        onBlur={(e) => commitBlockStartChange(e.target.value, blockTimeStart)} />
                      <input type="time" disabled={!canEditDates}
                        className="w-28 p-3 border border-gray-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
                        value={blockTimeStart}
                        onFocus={() => { prevBlockDateStartRef.current = blockDateStart; prevBlockStartTimeRef.current = blockTimeStart; }}
                        onChange={(e) => setBlockTimeStart(e.target.value)}
                        onBlur={(e) => commitBlockStartChange(blockDateStart, e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <span className="text-xs font-bold text-gray-400 uppercase block mb-2">Fim do Bloco</span>
                    <div className="flex gap-3">
                      <input type="date" disabled={!canEditDates}
                        className="flex-1 p-3 border border-gray-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
                        value={blockDateEnd} onChange={(e) => setBlockDateEnd(e.target.value)} />
                      <input type="time" disabled={!canEditDates}
                        className="w-28 p-3 border border-gray-300 rounded-xl bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
                        value={blockTimeEnd} onChange={(e) => setBlockTimeEnd(e.target.value)} />
                    </div>
                  </div>
                </div>
              )}

              {/* Botão Novo Agendamento */}
              {task && canEditStructure && !isRestrictedParticipant && onNewScheduleBlock && (
                <button
                  type="button"
                  onClick={async () => {
                    // Trava "não agendar sem responsável" (Bloco 25): o agendamento a mais também precisa de responsável
                    if (!task.assignee_id) {
                      await systemAlert("Para acrescentar um agendamento, a tarefa precisa de responsável: escolha o responsável e salve a tarefa antes.", { title: "A tarefa precisa de responsável" });
                      return;
                    }
                    onNewScheduleBlock(task); onClose();
                  }}
                  className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-primary-300 text-primary-600 rounded-xl text-sm font-medium hover:bg-primary-50 transition-colors"
                >
                  <Plus size={15} /> Novo Agendamento
                </button>
              )}
            </div>
          </div>

          <div className="mb-4">
            {descDraft.recovered && (
              <DraftRecoveredBanner
                className="mb-2"
                savedAt={descDraft.recovered.savedAt}
                what="a descrição que você estava escrevendo"
                onUse={() => { const v = descDraft.acceptRecovered(); if (v !== null) setDescription(v); }}
                onDiscard={descDraft.discardRecovered}
              />
            )}
            <label htmlFor="task-desc" className="block text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-2"><Layout size={14} /> Descrição</label>
            <textarea id="task-desc" name="task-desc" value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canEditContent || isSecondaryBlock} title={isSecondaryBlock ? TASK_LEVEL_FIELD_LOCKED_MSG : undefined} placeholder="Adicione detalhes..." rows={4} className="w-full p-3 border border-gray-200 rounded-xl text-sm outline-none resize-none focus:ring-2 focus:ring-primary-500 bg-gray-50 hover:bg-white transition-colors disabled:bg-gray-100" />
          </div>

          {/* C1 (10/11/2026, pedido do Pedro): a área das abas com altura FIXA (tabsAreaHeight: TABS_AREA_MAX_PX, ou o que
              cabe à vista numa janela mais baixa), igual nas quatro abas: trocar de aba não muda nada na janela. A linha das
              abas e os campos de novo item / novo comentário / "+ Lançar hora" ficam sempre à vista; só a lista de cada aba
              rola, por dentro. */}
          <div className="border-t border-gray-100 pt-3 flex flex-col" ref={tabsRef} style={{ height: tabsAreaHeight ?? undefined, minHeight: TABS_AREA_MIN_PX }}>
            <div className="flex gap-5 sm:gap-8 border-b border-gray-100 mb-3 items-center overflow-x-auto whitespace-nowrap flex-shrink-0">
              <button type="button" onClick={() => setActiveTab("checklist")} className={`pb-3 text-sm font-bold flex items-center gap-2 transition-all ${activeTab === "checklist" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-400 hover:text-gray-600"}`}><CheckSquare size={16} /> Checklist</button>
              <button type="button" onClick={() => setActiveTab("comments")} className={`pb-3 text-sm font-bold flex items-center gap-2 transition-all ${activeTab === "comments" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-400 hover:text-gray-600"}`}><MessageSquare size={16} /> Comentários</button>
              <button type="button" onClick={() => setActiveTab("time")} className={`pb-3 text-sm font-bold flex items-center gap-2 transition-all ${activeTab === "time" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-400 hover:text-gray-600"}`}><History size={16} /> Tempo</button>
              {task && (
                <button type="button" onClick={() => setActiveTab("history")} className={`pb-3 text-sm font-bold flex items-center gap-2 transition-all ${activeTab === "history" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-400 hover:text-gray-600"}`}><Activity size={16} /> Histórico</button>
              )}
            </div>

            {/* o conteúdo da aba ativa: ocupa o resto da área; cada aba é uma coluna com a lista que rola (flex-1 min-h-0
                overflow-y-auto) e os campos fixos; os menus abertos aqui dentro medem o espaço por este bloco (tabsContentEl) */}
            <div ref={setTabsContentEl} className="flex-1 min-h-0 flex flex-col">
            {activeTab === "checklist" && (
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="flex gap-3 text-xs mb-2 flex-shrink-0">
                  <button type="button" onClick={() => handleCheckAll(true)} disabled={!canEditContent} className="text-primary-600 hover:underline disabled:text-gray-400 disabled:no-underline">Marcar todos</button>
                  <span className="text-gray-300">|</span>
                  <button type="button" onClick={() => handleCheckAll(false)} disabled={!canEditContent} className="text-gray-500 hover:text-gray-700 hover:underline disabled:text-gray-400 disabled:no-underline">Desmarcar todos</button>
                </div>
                {/* C1: a lista tem o tamanho dos itens e, quando eles não cabem, encolhe e rola por dentro (flex-initial min-h-0) —
                    o campo de novo item fica logo abaixo dela, como antes, e nunca sai da vista */}
                <div ref={checklistListRef} className="flex-initial min-h-0 overflow-y-auto custom-scrollbar pr-1 space-y-2">
                  {task || selectedExistingTaskId || checklist.length > 0 ? (
                    checklist.length > 0 ? (
                      <DragDropContext onDragEnd={handleChecklistDragEnd}>
                        <Droppable droppableId="checklist">
                          {(provided) => (
                            <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-2">
                              {checklist.map((item, idx) => {
                                const canEditThisItem = canEditChecklistItem(item.assignee_id || undefined);
                                return (
                                  <Draggable key={item.id} draggableId={item.id} index={idx}>
                                    {(dragProvided, dragSnapshot) => (
                                      <div
                                        ref={dragProvided.innerRef}
                                        {...dragProvided.draggableProps}
                                        className={`flex items-center gap-3 p-3 bg-white border rounded-xl hover:border-gray-300 group transition-all ${item.assignee_id === userId ? "border-primary-300 ring-1 ring-primary-100" : "border-gray-100"} ${dragSnapshot.isDragging ? "shadow-lg ring-2 ring-primary-200 opacity-95" : ""}`}
                                      >
                                        {canEditContent && (
                                          <div {...dragProvided.dragHandleProps} className="text-gray-200 hover:text-gray-400 cursor-grab active:cursor-grabbing flex-shrink-0">
                                            <GripVertical size={14} />
                                          </div>
                                        )}
                                        <input type="checkbox" checked={item.completed} disabled={!canEditThisItem} onChange={(e) => toggleCheckitem(item.id, e.target.checked)} className="w-5 h-5 text-primary-600 rounded cursor-pointer border-gray-300 focus:ring-primary-500 disabled:opacity-50" />
                                        {editingCheckItemId === item.id ? (
                                          <div className="flex-1 flex items-center gap-2">
                                            <input
                                              type="text"
                                              value={editCheckItemValue}
                                              onChange={(e) => setEditCheckItemValue(e.target.value)}
                                              onKeyDown={(e) => {
                                                if (e.key === "Enter") { e.preventDefault(); saveCheckItemText(item.id); }
                                                if (e.key === "Escape") { e.stopPropagation(); cancelEditCheckItem(); }
                                              }}
                                              className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                                              autoFocus
                                            />
                                            <button type="button" onClick={() => saveCheckItemText(item.id)} className="p-1 text-green-600 hover:bg-green-50 rounded" title="Salvar"><Check size={16} /></button>
                                            <button type="button" onClick={cancelEditCheckItem} className="p-1 text-red-500 hover:bg-red-50 rounded" title="Cancelar"><X size={16} /></button>
                                          </div>
                                        ) : (
                                        <span className={`flex-1 text-sm ${item.completed ? "text-gray-400 line-through" : "text-gray-700 font-medium"}`}>
                                          {item.content}
                                          {item.assignee_id === userId && <span className="ml-2 text-[10px] bg-primary-100 text-primary-700 px-1.5 py-0.5 rounded font-bold">VOCÊ</span>}
                                          {savingChecklistItem === item.id && <span className="ml-2 text-[10px] text-green-600 font-bold animate-pulse flex items-center gap-1"><Check size={10} /> Salvo</span>}
                                        </span>
                                        )}
                                        <div className="relative">
                                          {/* C1: o Atribuir mede o espaço pela área das abas (a área menor), e some quando o item rola para fora da lista */}
                                          <MemberSelect members={getAvailableAssignees()} selectedId={item.assignee_id} onSelect={(uid) => handleAssignCheckItem(item.id, uid)} disabled={!canEditContent || isRestrictedParticipant} placeholder="Atribuir" showRemove={true} removeLabel="Remover responsável" variant="icon" menuContainer={overlayEl} menuBounds={tabsContentEl} />
                                        </div>
                                        {/* Item 275.1: editar o texto do item. Item 306 (Bloco 21): o texto e a lixeira só no item que a pessoa
                                            criou (a gestão, em todos) — os do modelo e os antigos ficam com a gestão.
                                            R7 (ajustes do Ralph, 09/11/2026): os dois ícones sempre visíveis (antes só com o mouse em cima — no toque
                                            nunca apareciam), discretos, com dica */}
                                        {canEditContent && projectAccess.canChangeChecklistItem(item.created_by) && editingCheckItemId !== item.id && <button type="button" onClick={() => startEditCheckItem(item)} className="text-gray-400 hover:text-primary-600 p-1.5 rounded-lg hover:bg-primary-50 transition-colors flex-shrink-0" title="Editar item" aria-label="Editar item"><Pencil size={16} /></button>}
                                        {canEditContent && projectAccess.canChangeChecklistItem(item.created_by) && <button type="button" onClick={() => deleteCheckItem(item.id)} className="text-gray-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition-colors flex-shrink-0" title="Excluir item" aria-label="Excluir item do checklist"><Trash2 size={16} /></button>}
                                      </div>
                                    )}
                                  </Draggable>
                                );
                              })}
                              {provided.placeholder}
                            </div>
                          )}
                        </Droppable>
                      </DragDropContext>
                    ) : <div className="text-center text-sm text-gray-400 py-4 bg-gray-50 rounded-xl border border-dashed border-gray-200">Nenhum item.</div>
                  ) : tempChecklist.map((text, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
                      <div className="w-5 h-5 border-2 border-gray-300 rounded bg-white"></div>
                      <span className="flex-1 text-sm text-gray-700 font-medium">{text}</span>
                      <button type="button" onClick={() => deleteTempItem(idx)} className="text-gray-400 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition-colors" title="Excluir item" aria-label="Excluir item do checklist"><Trash2 size={16} /></button>
                    </div>
                  ))}
                </div>
                {canEditContent && (
                  <div className="flex gap-3 mt-2 flex-shrink-0">
                    <input type="text" value={newItemText} onChange={(e) => setNewItemText(e.target.value)} onKeyPress={(e) => e.key === "Enter" && handleAddCheckItem()} placeholder="Novo item..." className="flex-1 p-3 text-sm border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-primary-500 bg-gray-50 focus:bg-white transition-colors" />
                    <button type="button" onClick={handleAddCheckItem} className="p-3 bg-gray-100 hover:bg-primary-100 text-gray-600 hover:text-primary-600 rounded-xl transition-colors"><Plus size={20} /></button>
                  </div>
                )}
              </div>
            )}

            {activeTab === "comments" && (
              <div className="flex-1 min-h-0 flex flex-col">
                <div ref={commentsListRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-3 pr-2">
                  {loadingComments ? (
                    <div className="text-center py-4 text-gray-400 text-xs">Carregando comentários...</div>
                  ) : comments.length === 0 ? (
                    <div className="text-center py-8 text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                      <MessageSquare size={24} className="mx-auto mb-2 opacity-30" />
                      <p className="text-xs">Nenhum comentário ainda.</p>
                    </div>
                  ) : (
                    comments.map((comment: Comment) => {
                      const isEditingComment = editingCommentId === comment.id;
                      return (
                      <div key={comment.id} className="flex gap-3 group">
                        <div className="w-8 h-8 rounded-full bg-gray-200 flex-shrink-0 overflow-hidden border border-gray-100">
                          {/* Bloco 39: sem autor (conta removida) — avatar neutro e "autor removido" no lugar do nome; Bloco 40: com o nome guardado, a inicial e o nome, sem foto */}
                          {comment.user?.avatar_url ? <img src={comment.user.avatar_url} className="w-full h-full object-cover" alt="Avatar" /> : <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-500">{isAuthorRemoved(comment.user, comment.user_id, comment.author_name) ? <User size={14} className="text-gray-400" /> : authorName(comment.user, comment.author_name).substring(0, 2).toUpperCase()}</div>}
                        </div>
                        <div className="flex-1">
                          <div className="bg-gray-50 p-3 rounded-tr-xl rounded-br-xl rounded-bl-xl border border-gray-100 text-sm text-gray-700 relative group-hover:bg-gray-100 transition-colors">
                            <div className="flex justify-between items-center gap-2 mb-1">
                              <span className={`text-xs truncate ${isAuthorRemoved(comment.user, comment.user_id, comment.author_name) ? "italic text-gray-400 font-normal" : "font-bold text-gray-800"}`} title={isStoredAuthor(comment.user, comment.user_id, comment.author_name) ? 'A conta desta pessoa saiu do sistema; o nome ficou guardado com o comentário.' : undefined}>{authorName(comment.user, comment.author_name)}</span>
                              <span className="flex items-center gap-1 flex-shrink-0">
                                <span className="text-[10px] text-gray-400">{formatDistanceToNow(parseISO(comment.created_at), { addSuffix: true, locale: ptBR })}</span>
                                {/* R7 (ajustes do Ralph, 09/11/2026): editar e excluir sempre visíveis, ao lado da data (antes, só com o mouse em
                                    cima e por cima da data; no toque nunca apareciam). Só o autor, como antes. */}
                                {comment.user_id === userId && !isEditingComment && (
                                  <>
                                    <button type="button" onClick={() => startEditComment(comment)} className="p-1 rounded text-gray-400 hover:text-primary-600 hover:bg-primary-50 transition-colors" title="Editar comentário" aria-label="Editar comentário"><Pencil size={14} /></button>
                                    <button type="button" onClick={() => handleDeleteComment(comment.id)} className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors" title="Excluir comentário" aria-label="Excluir comentário"><Trash2 size={14} /></button>
                                  </>
                                )}
                              </span>
                            </div>
                            {isEditingComment ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editCommentValue}
                                  onChange={(e) => setEditCommentValue(e.target.value)}
                                  className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") handleEditComment(comment.id);
                                    if (e.key === "Escape") cancelEditComment();
                                  }}
                                />
                                <button type="button" onClick={() => handleEditComment(comment.id)} className="p-1 text-green-600 hover:bg-green-50 rounded" title="Salvar"><Check size={16} /></button>
                                <button type="button" onClick={cancelEditComment} className="p-1 text-red-500 hover:bg-red-50 rounded" title="Cancelar"><X size={16} /></button>
                              </div>
                            ) : (
                              <p className="whitespace-pre-wrap">{comment.content}</p>
                            )}
                          </div>
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
                {canComment && commentDraft.recovered && (
                  <DraftRecoveredBanner
                    className="mt-2 flex-shrink-0"
                    savedAt={commentDraft.recovered.savedAt}
                    what="o comentário que você estava escrevendo"
                    onUse={() => { const v = commentDraft.acceptRecovered(); if (v !== null) setNewComment(v); }}
                    onDiscard={commentDraft.discardRecovered}
                  />
                )}
                {canComment && (
                  <div className="flex gap-2 items-end pt-2 mt-3 border-t border-gray-100 flex-shrink-0">
                    <textarea value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Escreva um comentário..." className="flex-1 p-3 text-sm border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-primary-500 bg-gray-50 focus:bg-white transition-colors resize-none h-20" onKeyPress={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendComment(); } }} />
                    <button type="button" onClick={handleSendComment} disabled={!newComment.trim()} className="p-3 bg-primary-600 text-white rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"><Send size={18} /></button>
                  </div>
                )}
              </div>
            )}

            {activeTab === "time" && (
              <div className="flex-1 min-h-0 flex flex-col">
                <div className="p-3 bg-primary-50 rounded-lg border border-primary-100 mb-3 flex items-center justify-between flex-shrink-0">
                  <div className="text-xs text-primary-800 font-bold uppercase">Lançamento Manual</div>
                  {/* Reversão parcial do Item 74/111 (tramo_db_changelog.md, Item 186): colaborador
                      de tarefa e dono de item de checklist PODEM lançar hora manual — o
                      espelhamento automático da hora do principal foi removido (deixou de fazer
                      sentido a partir daqui). Achado à parte, corrigido junto: dono de item de
                      checklist com role member já devia poder lançar manual pelo Item 111, mas
                      esbarrava no mesmo !canEditContent que bloqueava colaborador — por isso
                      !isChecklistItemOwnerOnly também entrou na condição, não só !isCollaborator.
                      Cronômetro continua bloqueado pros dois papéis (isRestrictedParticipant, no
                      TimeTrackerCard mais acima) — só o log manual foi liberado, pra evitar dois
                      usuários operando o mesmo timer. */}
                  <button type="button" disabled={!canEditContent && !isCollaborator && !isChecklistItemOwnerOnly} onClick={() => setTimeLogForm(timeLogForm ? null : { log: null })} className="px-4 py-2 bg-white border border-primary-200 text-primary-600 rounded font-medium text-xs hover:bg-primary-50 transition-colors disabled:opacity-50">+ Lançar hora</button>
                </div>
                {/* C1: a lista dos registros rola aqui dentro; o formulário do lançamento novo é o primeiro item dela (a lista
                    vai para o topo quando ele abre) */}
                <div ref={timeListRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 space-y-3">
                {/* Item 228 — novo lançamento (pessoa e revisão só para owner/admin/manager). Bloco 60: o convite pendente não aparece na lista de pessoas (ele só recebe horas depois do aceite) */}
                {timeLogForm && !timeLogForm.log && (
                  <TimeLogForm
                    key="new-time-log"
                    initial={{ personId: userId, date: todayStr(), hours: "", minutes: "", description: "", revision: revisionCount }}
                    people={canManageAllTimeLogs ? teamMembers.filter(m => m.is_pending !== true).map(m => ({ id: m.id, full_name: m.full_name || m.email })) : null}
                    revisionMax={canManageAllTimeLogs ? revisionCount : null}
                    saving={savingTimeLog}
                    submitLabel="Lançar"
                    onSubmit={handleSubmitTimeLog}
                    onCancel={() => setTimeLogForm(null)}
                  />
                )}
                {timeLogs.length > 0 ? (
                  timeLogs.map((log) => (
                    timeLogForm?.log?.id === log.id ? (
                      <div key={`edit-${log.id}`} data-time-log-edit={log.id}>
                      <TimeLogForm
                        initial={{
                          personId: log.user_id,
                          date: format(parseISO(log.start_time), "yyyy-MM-dd"),
                          hours: String(Math.floor((log.duration_minutes || 0) / 60)),
                          minutes: String((log.duration_minutes || 0) % 60),
                          description: log.description || "",
                          revision: log.revision_number ?? 0
                        }}
                        people={null}
                        revisionMax={canManageAllTimeLogs ? revisionCount : null}
                        saving={savingTimeLog}
                        submitLabel="Salvar"
                        onSubmit={handleSubmitTimeLog}
                        onCancel={() => setTimeLogForm(null)}
                      />
                      </div>
                    ) : (
                    <div key={log.id} className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm flex justify-between items-center group">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-gray-700">{log.user?.full_name}</span>
                          {log.is_manual && <span className="text-[9px] bg-yellow-100 text-yellow-700 px-1 rounded">MANUAL</span>}
                          {!log.end_time && <span className="text-[9px] bg-green-100 text-green-700 px-1 rounded animate-pulse">RODANDO</span>}
                          {log.revision_number !== undefined && (
                            <span className={`text-[9px] px-1 rounded border ${log.revision_number === 0 ? "bg-gray-50 text-gray-600 border-gray-200" : "bg-blue-50 text-blue-700 border-blue-200" /* Item 271 rev: selo de revisão = cor de status */}`}>
                              {log.revision_number === 0 ? "Original" : `Revisão ${String(log.revision_number).padStart(2, "0")}`}
                            </span>
                          )}
                        </div>
                        {/* Item 310 (Parte 1): o lançamento manual não tem horário (o início gravado é 12:00, inventado) — só o dia;
                            a duração fica à direita e o selo MANUAL em cima. O cronômetro continua com o horário. */}
                        <div className="text-[10px] text-gray-500">{log.is_manual ? format(parseISO(log.start_time), "dd/MM") : <>{format(parseISO(log.start_time), "dd/MM HH:mm")}{log.end_time ? ` - ${format(parseISO(log.end_time), "HH:mm")}` : " ..."}</>}</div>
                        {log.description && <div className="text-[10px] text-gray-400 italic mt-0.5">{log.description}</div>}
                        {(log.created_by_name && log.created_by !== log.user_id) || log.updated_by_name ? (
                          <div className="text-[10px] text-gray-400 mt-0.5">
                            {log.created_by_name && log.created_by !== log.user_id && <span>lançado por {log.created_by_name}</span>}
                            {log.created_by_name && log.created_by !== log.user_id && log.updated_by_name && <span> · </span>}
                            {log.updated_by_name && <span>editado por {log.updated_by_name}</span>}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-gray-800">{log.end_time ? formatMinutesToHours(log.duration_minutes) : "..."}</span>
                        {/* R7 (ajustes do Ralph, 09/11/2026): editar e apagar sempre visíveis (antes só com o mouse em cima; no toque nunca
                            apareciam). Quem pode: o mesmo de antes (canMutateTimeLog). */}
                        {canMutateTimeLog(log) && log.end_time && (
                          <button type="button" onClick={() => setTimeLogForm({ log })} className="p-1 rounded text-gray-400 hover:text-primary-600 hover:bg-primary-50 transition-colors" title="Editar registro de horas" aria-label="Editar registro de horas"><Pencil size={16} /></button>
                        )}
                        {canMutateTimeLog(log) && (
                          <button type="button" onClick={() => handleDeleteLog(log.id)} className="p-1 rounded text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors" title="Apagar registro de horas" aria-label="Apagar registro de horas"><Trash2 size={16} /></button>
                        )}
                      </div>
                    </div>
                    )
                  ))
                ) : (
                  <div className="text-center py-8 text-gray-400"><History className="mx-auto mb-2 opacity-30" size={24} /><p className="text-xs">Nenhum tempo registrado.</p></div>
                )}
                </div>
              </div>
            )}

            {/* Item C — histórico de reagendamento (e demais eventos), reaproveitando
                task_activity_log/task_status_history já capturados via trigger. Funciona
                igual pra tarefa de projeto e avulsa, sem condição especial. */}
            {activeTab === "history" && task && (
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
                <TaskActivityFeed taskId={task.id} />
              </div>
            )}
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-3 sm:px-6 sm:py-4 border-t border-gray-100 bg-gray-50 flex justify-between gap-2 sm:gap-3 flex-shrink-0">
          <div className="flex gap-1 sm:gap-2">
            {task && (
              <>
                {(currentBlockIndex > 0 || timeBlocks.length > 0 || dateStart || dateEnd) && (
                  <button type="button" onClick={handleUnscheduleClick} disabled={!canEditDates} className="px-2 sm:px-4 py-2 text-orange-600 font-medium hover:bg-orange-50 rounded-lg flex items-center gap-2 border border-transparent hover:border-orange-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" title="Remove do calendário mas mantém no projeto">
                    <CalendarX size={18} /> <span className="hidden sm:inline">{currentBlockIndex === 0 ? 'Desagendar' : (isViewingArchivedBlock ? 'Apagar registro' : 'Remover Bloco')}</span>
                  </button>
                )}

                {/* Item 270 (Q-270.9): o autorizado só vê na tarefa que ele criou e sem horas — escondido enquanto os lançamentos carregam.
                    Item 306 (Bloco 21): o item de checklist aberto como tarefa (chk_) — a gestão, ou quem criou o item.
                    R7 (ajustes do Ralph, 09/11/2026): "Excluir tarefa" — deixa claro que é a tarefa inteira, não o checklist */}
                {!hideDelete && !!task && (isChecklistPseudoTask ? projectAccess.canChangeChecklistItem(task.created_by) : projectAccess.canDeleteTask(task, { hasTimeLogs: timeLogsCheck?.taskId === task.id ? timeLogsCheck.hasLogs : undefined })) && !isRestrictedParticipant && (
                  <button type="button" onClick={handleDeleteClick} className="px-2 sm:px-4 py-2 text-red-600 font-medium hover:bg-red-50 rounded-lg flex items-center gap-2 border border-transparent hover:border-red-100 transition-colors" title="Exclui a tarefa inteira, permanentemente">
                    <Trash2 size={18} /> <span className="hidden sm:inline">Excluir tarefa</span>
                  </button>
                )}

                {canRepeatTask && (
                  <div className="relative" ref={repeatMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowRepeatMenu(v => !v)}
                      title="Repetir ou duplicar esta tarefa"
                      className="px-2 sm:px-4 py-2 text-primary-600 font-medium hover:bg-primary-50 rounded-lg flex items-center gap-2 border border-transparent hover:border-primary-100 transition-colors"
                    >
                      <Repeat size={18} /> <span className="hidden sm:inline">Repetir</span>
                      <ChevronDown size={14} className={`transition-transform ${showRepeatMenu ? "rotate-180" : ""}`} />
                    </button>
                    {showRepeatMenu && (
                      <div className="absolute bottom-full left-0 mb-2 w-60 bg-white rounded-xl shadow-xl border border-gray-100 z-30 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                        <button
                          type="button"
                          onClick={openRecurrenceForm}
                          disabled={!!task.recurrence_id && recurrenceIsActive !== false}
                          title={
                            task.recurrence_id && recurrenceIsActive === true
                              ? "Esta tarefa já faz parte de uma recorrência"
                              : undefined
                          }
                          className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                        >
                          <Repeat size={14} className="text-gray-400" /> Recorrência
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setShowRepeatMenu(false);
                            // Trava "não agendar sem responsável" (Bloco 25): a cópia nasce com a data e o responsável da original
                            if (!task.assignee_id) {
                              await systemAlert("Para duplicar esta tarefa para uma data, ela precisa de responsável: escolha o responsável e salve a tarefa antes.", { title: "A tarefa precisa de responsável" });
                              return;
                            }
                            setDuplicateError(null); setDuplicateDate(""); setShowDuplicateForm(true);
                          }}
                          className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 border-t border-gray-50 transition-colors"
                        >
                          <Copy size={14} className="text-gray-400" /> Duplicar para data específica
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => requestClose()} className="px-2 sm:px-4 py-2 text-gray-600 font-medium hover:bg-gray-200 rounded-lg">Cancelar</button>
            {canEditContent && (
              <button type="button" onClick={handleSave} disabled={loading} className="px-3 sm:px-8 py-2.5 bg-primary-600 text-white font-bold rounded-xl hover:bg-primary-700 flex items-center gap-2 shadow-lg shadow-primary-200 transition-all disabled:opacity-70 hover:-translate-y-0.5">
                {loading ? <div className="w-5 h-5 animate-spin rounded-full border-2 border-white border-t-transparent"></div> : <Save size={20} />}
                <span className="sm:hidden">{task ? "Salvar" : "Criar"}</span>
                <span className="hidden sm:inline">{task ? "Salvar Alterações" : "Criar Tarefa"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Item 284.2: fechar com texto não salvo (descrição ou comentário) pergunta antes */}
      {closeConfirm && (
        <UnsavedChangesModal
          message={`Há texto não salvo nesta tarefa (${[unsavedDescription ? "descrição" : "", unsavedComment ? "comentário" : ""].filter(Boolean).join(" e ")}).`}
          saving={loading}
          onStay={() => setCloseConfirm(null)}
          onDiscard={closeWithoutSaving}
          onSave={unsavedDescription && canEditContent ? () => { setCloseConfirm(null); void handleSave(); } : undefined}
        />
      )}

      {showRecurrenceForm && task && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Repeat size={20} className="text-primary-600" /> Repetir Tarefa
              </h3>
              <button type="button" onClick={() => setShowRecurrenceForm(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            {recurrenceError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {recurrenceError}
              </div>
            )}

            <div className="space-y-4">
              {/* Item 275.9: a própria tarefa é a primeira repetição — sem data salva, escolher a data dela aqui */}
              {task.due_date ? (
                <p className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                  A própria tarefa é a primeira repetição: <strong>{savedFirstRepetitionLabel()}</strong>.
                </p>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Primeira repetição</label>
                  <input
                    type="date"
                    value={recurrenceFirstDate}
                    onChange={(e) => setRecurrenceFirstDate(e.target.value)}
                    disabled={savingRecurrence}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  <div className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                    <span>das</span>
                    <input
                      type="time"
                      value={recurrenceFirstTimeStart}
                      onChange={(e) => setRecurrenceFirstTimeStart(e.target.value)}
                      disabled={savingRecurrence}
                      className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                    <span>às</span>
                    <input
                      type="time"
                      value={recurrenceFirstTimeEnd}
                      onChange={(e) => setRecurrenceFirstTimeEnd(e.target.value)}
                      disabled={savingRecurrence}
                      className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">A tarefa ainda não tem data: ela recebe esta e vira a primeira repetição. Sem horário, fica o dia inteiro.</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Frequência</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { value: "daily", label: "Diária" },
                    { value: "weekly", label: "Semanal" },
                    { value: "monthly", label: "Mensal" },
                  ] as { value: RecurrenceFrequency; label: string }[]).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRecurrenceFrequency(opt.value)}
                      disabled={savingRecurrence}
                      className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                        recurrenceFrequency === opt.value
                          ? "bg-primary-600 text-white border-primary-600"
                          : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Termina</label>
                <div className="space-y-2">
                  {([
                    { value: "never", label: "Nunca" },
                    { value: "until_date", label: "Até uma data" },
                    { value: "after_count", label: "Depois de N vezes" },
                  ] as { value: RecurrenceEndType; label: string }[]).map((opt) => (
                    <label key={opt.value} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                      <input
                        type="radio"
                        name="recurrence-end-type"
                        checked={recurrenceEndType === opt.value}
                        onChange={() => setRecurrenceEndType(opt.value)}
                        disabled={savingRecurrence}
                        className="text-primary-600"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>

                {recurrenceEndType === "until_date" && (
                  <input
                    type="date"
                    value={recurrenceEndDate}
                    onChange={(e) => setRecurrenceEndDate(e.target.value)}
                    disabled={savingRecurrence}
                    className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                )}

                {recurrenceEndType === "after_count" && (
                  <input
                    type="number"
                    min="1"
                    value={recurrenceEndCount}
                    onChange={(e) => setRecurrenceEndCount(e.target.value)}
                    disabled={savingRecurrence}
                    placeholder="Ex: 10"
                    className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                )}
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowRecurrenceForm(false)}
                disabled={savingRecurrence}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCreateRecurrence}
                disabled={savingRecurrence}
                className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50"
              >
                {savingRecurrence ? "Salvando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDuplicateForm && task && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Copy size={20} className="text-primary-600" /> Duplicar para Data Específica
              </h3>
              <button type="button" onClick={() => setShowDuplicateForm(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>

            {duplicateError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {duplicateError}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Nova data</label>
              <input
                type="date"
                value={duplicateDate}
                onChange={(e) => setDuplicateDate(e.target.value)}
                disabled={savingDuplicate}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowDuplicateForm(false)}
                disabled={savingDuplicate}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDuplicateTask}
                disabled={savingDuplicate}
                className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50"
              >
                {savingDuplicate ? "Duplicando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUnscheduleChoice && task && !unschedulePreview && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-6">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
              <CalendarX size={20} className="text-orange-600" /> Desagendar tarefa recorrente
            </h3>
            <p className="text-sm text-gray-500 mb-4">Esta tarefa faz parte de uma série. O que você quer desagendar?</p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleUnscheduleChoice("only")}
                disabled={loadingUnschedulePreview}
                className="w-full text-left px-4 py-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <span className="block font-medium text-gray-800">Só esta</span>
                <span className="block text-xs text-gray-500">Remove só a data desta ocorrência.</span>
              </button>
              <button
                type="button"
                onClick={() => handleUnscheduleChoice("forward")}
                disabled={loadingUnschedulePreview}
                className="w-full text-left px-4 py-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <span className="block font-medium text-gray-800">Esta e as futuras</span>
                <span className="block text-xs text-gray-500">Remove a data desta e de todas as próximas ocorrências. Não afeta as já passadas.</span>
              </button>
            </div>
            {loadingUnschedulePreview && (
              <p className="text-xs text-gray-400 text-center mt-3">Carregando lista de tarefas afetadas...</p>
            )}
            <button
              type="button"
              onClick={() => setShowUnscheduleChoice(false)}
              disabled={loadingUnschedulePreview}
              className="w-full mt-4 px-4 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {showUnscheduleChoice && task && unschedulePreview && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-2">
              <CalendarX size={20} className="text-orange-600" /> Confirmar desagendamento
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {(() => {
                // Item 299 (D1): as que têm horas ficam como estão (não entram na conta das excluídas)
                const comHoras = unschedulePreview.filter((i) => i.id !== unscheduleKeepId && previewHours?.has(i.id)).length;
                const toDeleteCount = unschedulePreview.length - (unscheduleKeepId ? 1 : 0) - comHoras;
                const ficam = comHoras > 0 ? ` ${comHoras === 1 ? "1 fica como está porque tem horas lançadas." : `${comHoras} ficam como estão porque têm horas lançadas.`}` : "";
                if (comHoras > 0) {
                  return unscheduleKeepId
                    ? `1 tarefa fica sem data (desagendada) e ${toDeleteCount} ${toDeleteCount === 1 ? "será excluída" : "serão excluídas"} permanentemente.${ficam}`
                    : `${toDeleteCount} ${toDeleteCount === 1 ? "tarefa será excluída" : "tarefas serão excluídas"} permanentemente.${ficam}`;
                }
                if (unscheduleKeepId) {
                  return toDeleteCount === 0
                    ? "1 tarefa fica sem data (desagendada), sem mais nenhuma ocorrência futura:"
                    : `1 tarefa fica sem data (desagendada) e ${toDeleteCount} ${toDeleteCount === 1 ? "será excluída" : "serão excluídas"} permanentemente:`;
                }
                return toDeleteCount === 1
                  ? "1 tarefa será excluída permanentemente (nenhuma fica desagendada):"
                  : `${toDeleteCount} tarefas serão excluídas permanentemente (nenhuma fica desagendada):`;
              })()}
            </p>

            <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 mb-4">
              {unschedulePreview.length === 0 ? (
                <p className="text-sm text-gray-400 p-4 text-center">Nenhuma tarefa encontrada.</p>
              ) : (
                unschedulePreview.map((item) => {
                  const willBeKept = item.id === unscheduleKeepId;
                  const horas = !willBeKept ? previewHours?.get(item.id) : undefined; // Item 299 (D1)
                  return (
                    <div key={item.id} className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="block text-sm text-gray-800 truncate">{item.content}</span>
                        <span className={`text-[11px] font-medium ${willBeKept ? "text-orange-600" : horas ? "text-amber-700" : "text-red-500"}`}>
                          {willBeKept ? "Fica sem data (desagendada)" : horas ? `Fica como está — tem ${textoHoras(horas)}` : "Será excluída"}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500 flex-shrink-0">{formatDueDatePreview(item.due_date)}</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => { setUnschedulePreview(null); setUnscheduleKeepId(null); }}
                disabled={processingRecurrenceChoice}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmScopedUnschedule}
                disabled={processingRecurrenceChoice}
                className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50"
              >
                {processingRecurrenceChoice ? "Processando..." : "Desagendar definitivamente"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteChoice && task && !deletePreview && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-6">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
              <Trash2 size={20} className="text-red-600" /> Excluir tarefa recorrente
            </h3>
            <p className="text-sm text-gray-500 mb-4">Esta tarefa faz parte de uma série. O que você quer excluir?</p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleDeleteChoice("only")}
                disabled={loadingDeletePreview}
                className="w-full text-left px-4 py-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <span className="block font-medium text-gray-800">Só esta</span>
                <span className="block text-xs text-gray-500">Apaga só esta ocorrência.</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteChoice("forward")}
                disabled={loadingDeletePreview}
                className="w-full text-left px-4 py-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <span className="block font-medium text-gray-800">Esta e as futuras</span>
                <span className="block text-xs text-gray-500">Apaga esta e todas as próximas ocorrências. Não apaga as já passadas.</span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteChoice("series")}
                disabled={loadingDeletePreview}
                className="w-full text-left px-4 py-3 border border-red-200 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50"
              >
                <span className="block font-medium text-red-700">Série inteira</span>
                <span className="block text-xs text-red-400">Apaga todas as ocorrências, incluindo as já passadas e a original.</span>
              </button>
            </div>
            {loadingDeletePreview && (
              <p className="text-xs text-gray-400 text-center mt-3">Carregando lista de tarefas afetadas...</p>
            )}
            <button
              type="button"
              onClick={() => setShowDeleteChoice(false)}
              disabled={loadingDeletePreview}
              className="w-full mt-4 px-4 py-2 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {showDeleteChoice && task && deletePreview && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl p-6">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-2">
              <Trash2 size={20} className="text-red-600" /> Confirmar exclusão
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {(() => {
                // Item 309 (decisão de 07/11/2026): na série de setor todas saem; as horas das que têm ficam no Escritório
                if (isSectorTaskSaved) {
                  const comHoras = deletePreview.items.filter((i) => previewHours?.has(i.id)).length;
                  const base = deletePreview.items.length === 1 ? "1 tarefa será excluída permanentemente" : `${deletePreview.items.length} tarefas serão excluídas permanentemente`;
                  if (comHoras === 0) return `${base}:`;
                  return `${base}. As horas lançadas ${comHoras === 1 ? "nesta tarefa" : "nestas tarefas"} serão mantidas no Escritório. Se quiser apagar as horas, apague-as uma a uma na aba Tempo de cada tarefa e depois exclua. Se precisar de uma tarefa igual, crie de novo.`;
                }
                // Item 299 (D1, resposta 3): só as ocorrências sem horas saem; as outras ficam
                const ficam = deletePreview.items.filter((i) => previewHours?.has(i.id)).length;
                const saem = deletePreview.items.length - ficam;
                if (saem === 0) return "Nenhuma pode ser excluída: todas têm horas lançadas (as horas nunca saem junto com a tarefa).";
                const base = saem === 1 ? "1 tarefa será excluída permanentemente" : `${saem} tarefas serão excluídas permanentemente`;
                return ficam > 0 ? `${base}; ${ficam === 1 ? "1 fica porque tem horas lançadas" : `${ficam} ficam porque têm horas lançadas`}:` : `${base}:`;
              })()}
            </p>

            <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 mb-4">
              {deletePreview.items.length === 0 ? (
                <p className="text-sm text-gray-400 p-4 text-center">Nenhuma tarefa encontrada.</p>
              ) : (
                deletePreview.items.map((item) => {
                  const horas = previewHours?.get(item.id); // Item 299 (D1)
                  // Item 309: na série de setor, a que tem horas também sai (as horas ficam no Escritório); com o
                  // cronômetro ligado, nada sai até ele parar
                  const ligado = !!horas && (horas.running || horas.hidden);
                  const texto = isSectorTaskSaved
                    ? (ligado ? "Cronômetro ligado — pare o cronômetro para excluir" : horas ? `Será excluída — as horas (${textoHoras(horas)}) ficam no Escritório` : "Será excluída")
                    : (horas ? `Fica — tem ${textoHoras(horas)}` : "Será excluída");
                  return (
                    <div key={item.id} className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="block text-sm text-gray-800 truncate">{item.content}</span>
                        <span className={`text-[11px] font-medium ${horas && (!isSectorTaskSaved || ligado) ? "text-amber-700" : "text-red-500"}`}>
                          {texto}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500 flex-shrink-0">{formatDueDatePreview(item.due_date)}</span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeletePreview(null)}
                disabled={processingRecurrenceChoice}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmScopedDelete}
                disabled={processingRecurrenceChoice || (isSectorTaskSaved
                  // Item 309: na série de setor, só o cronômetro ligado em alguma impede (as horas ficam no Escritório)
                  ? deletePreview.items.length === 0 || deletePreview.items.some((i) => { const h = previewHours?.get(i.id); return !!h && (h.running || h.hidden); })
                  : deletePreview.items.every((i) => previewHours?.has(i.id)))}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {processingRecurrenceChoice ? "Excluindo..." : "Excluir definitivamente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskDetailsModal;