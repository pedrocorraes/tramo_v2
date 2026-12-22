import React, { useEffect, useMemo, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ScheduleRow, ScheduleTaskRow, ScheduleView } from '../../utils/scheduleRows.ts';
import { describeTaskRow, rowSpan } from '../../utils/scheduleRows.ts';
import { localISODate, formatStoredDay } from '../../utils/dateOnly.ts';

// Item 301 (parte 4) — a linha do tempo SÓ LEITURA dos cronogramas (Cronograma do projeto e Cronograma Geral). Em cada
// tarefa: a barra CLARA é o planejado (o agendamento atual) e a barra CHEIA, em pedaços, é o REALIZADO (as horas
// lançadas); ✓ = concluída; ◆ = Prazo final. O nome fica na coluna da esquerda (nunca cortado na borda do período) e a
// barra que começa antes do período aparece entrando pela borda. O clique abre a janela da tarefa.

const PX_PER_DAY: Record<ScheduleView, number> = { day: 36, week: 18, month: 5 };
const ROW_H = 40;
const DAY = 24 * 60 * 60 * 1000;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

interface ScheduleTimelineProps {
  rows: ScheduleRow[];
  view: ScheduleView;
  /** meia-noite local do primeiro dia e do dia seguinte ao último (exclusivo) */
  from: Date;
  to: Date;
  /** projetos recolhidos (as tarefas deles não aparecem) */
  collapsed?: Set<string>;
  onToggleProject?: (projectId: string) => void;
  onTaskClick: (taskId: string) => void;
  /** título da coluna dos nomes ("Projeto / Tarefa", "Tarefa") */
  listTitle: string;
  /** rola até esta data quando ela muda */
  scrollToDate?: Date | null;
  className?: string;
}

interface Box {
  left: number;
  width: number;
  clippedLeft: boolean;
  clippedRight: boolean;
}

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayStart = (dayKey: string) => new Date(`${dayKey}T00:00:00`);

const ScheduleTimeline: React.FC<ScheduleTimelineProps> = ({
  rows, view, from, to, collapsed, onToggleProject, onTaskClick, listTitle, scrollToDate, className = '',
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const px = PX_PER_DAY[view];
  const fromMs = from.getTime();
  const totalDays = Math.max(1, Math.round((to.getTime() - fromMs) / DAY));
  const width = totalDays * px;
  const xOf = (ms: number) => ((ms - fromMs) / DAY) * px;

  const box = (start: number, end: number, minWidth = 3): Box | null => {
    const l = xOf(start);
    const r = xOf(end);
    if (r <= 0 || l >= width) return null;
    const left = Math.max(0, l);
    const right = Math.min(width, r);
    return { left, width: Math.max(minWidth, right - left), clippedLeft: l < 0, clippedRight: r > width };
  };

  // cabeçalho: faixa de cima (meses; no "Mês", anos) e de baixo (dias, segundas-feiras ou meses)
  const header = useMemo(() => {
    const top: { key: string; left: number; width: number; label: string }[] = [];
    const bottom: { key: string; left: number; width: number; label: string; weekend?: boolean }[] = [];
    if (view === 'month') {
      for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
        const a = Math.max(fromMs, new Date(y, 0, 1).getTime());
        const b = Math.min(to.getTime(), new Date(y + 1, 0, 1).getTime());
        if (b > a) top.push({ key: `y${y}`, left: xOf(a), width: xOf(b) - xOf(a), label: String(y) });
      }
    } else {
      for (let m = new Date(from.getFullYear(), from.getMonth(), 1); m < to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
        const a = Math.max(fromMs, m.getTime());
        const b = Math.min(to.getTime(), new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime());
        if (b > a) top.push({ key: `m${m.getFullYear()}-${m.getMonth()}`, left: xOf(a), width: xOf(b) - xOf(a), label: `${MESES[m.getMonth()]} ${m.getFullYear()}` });
      }
    }
    if (view === 'day') {
      for (let d = new Date(from); d < to; d = addDays(d, 1)) {
        const wd = d.getDay();
        bottom.push({ key: localISODate(d), left: xOf(d.getTime()), width: px, label: String(d.getDate()), weekend: wd === 0 || wd === 6 });
      }
    } else if (view === 'week') {
      for (let d = new Date(from); d < to; d = addDays(d, 1)) {
        if (d.getDay() !== 1) continue;
        bottom.push({ key: localISODate(d), left: xOf(d.getTime()), width: 7 * px, label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}` });
      }
    } else {
      for (let m = new Date(from.getFullYear(), from.getMonth(), 1); m < to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
        const a = Math.max(fromMs, m.getTime());
        const b = Math.min(to.getTime(), new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime());
        if (b > a) bottom.push({ key: `b${m.getFullYear()}-${m.getMonth()}`, left: xOf(a), width: xOf(b) - xOf(a), label: MESES[m.getMonth()] });
      }
    }
    return { top, bottom };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, fromMs, to.getTime(), px]);

  const visibleRows = useMemo(
    () => rows.filter((r) => r.kind === 'project' || !r.projectId || !collapsed?.has(r.projectId)),
    [rows, collapsed],
  );

  // a faixa do projeto: do começo ao fim do que as tarefas dele desenham
  const projectSpans = useMemo(() => {
    const spans = new Map<string, { start: number; end: number }>();
    rows.forEach((r) => {
      if (r.kind !== 'task' || !r.projectId) return;
      const s = rowSpan(r);
      if (!s) return;
      const cur = spans.get(r.projectId);
      spans.set(r.projectId, cur ? { start: Math.min(cur.start, s.start), end: Math.max(cur.end, s.end) } : s);
    });
    return spans;
  }, [rows]);

  // rola até a data pedida (Hoje, ◀ ▶) quando ela muda — a data fica a 2/3 da área das barras: mais do que já foi feito
  // (o realizado) à esquerda e o que vem à direita
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !scrollToDate) return;
    const listW = window.matchMedia('(min-width: 768px)').matches ? 300 : 150;
    const visible = Math.max(0, el.clientWidth - listW);
    el.scrollLeft = Math.max(0, xOf(scrollToDate.getTime()) - (visible * 2) / 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToDate?.getTime(), fromMs, px]);

  const now = Date.now();
  const todayX = now >= fromMs && now < to.getTime() ? xOf(new Date(new Date().setHours(0, 0, 0, 0)).getTime()) : null;
  const todayKey = localISODate();

  const renderTaskBars = (r: ScheduleTaskRow) => {
    const planned = r.plannedStart && r.plannedEnd ? box(r.plannedStart.getTime(), r.plannedEnd.getTime(), 6) : null;
    const doneMs = r.done ? (r.plannedEnd ? r.plannedEnd.getTime() : r.doneAt ? r.doneAt.getTime() : null) : null;
    const doneX = doneMs != null ? xOf(doneMs) : null;
    const deadlineX = r.deadlineDay ? xOf(addDays(dayStart(r.deadlineDay), 1).getTime()) : null;
    const deadlineLate = !!r.deadlineDay && !r.done && r.deadlineDay < todayKey;
    return (
      <>
        {planned && (
          <div
            className={`absolute top-[9px] h-[22px] ${planned.clippedLeft ? 'rounded-l-none border-l-0' : 'rounded-l'} ${planned.clippedRight ? 'rounded-r-none border-r-0' : 'rounded-r'}`}
            style={{ left: planned.left, width: planned.width, backgroundColor: `${r.color}33`, border: `1px solid ${r.color}88` }}
          />
        )}
        {r.realized?.segments.map((s) => {
          const b = box(dayStart(s.startDay).getTime(), addDays(dayStart(s.endDay), 1).getTime(), 4);
          if (!b) return null;
          return (
            <div
              key={s.startDay}
              className={`absolute top-[15px] h-[10px] ${b.clippedLeft ? '' : 'rounded-l-sm'} ${b.clippedRight ? '' : 'rounded-r-sm'}`}
              style={{ left: b.left, width: b.width, backgroundColor: r.color }}
            />
          );
        })}
        {doneX != null && doneX >= 0 && doneX <= width && (
          <span
            className="absolute top-[12px] flex h-4 w-4 items-center justify-center rounded-full bg-[#00c875] text-white shadow-sm ring-2 ring-white"
            style={{ left: Math.min(width - 16, Math.max(0, doneX - 8)) }}
            aria-hidden="true"
          >
            <Check size={10} strokeWidth={3} />
          </span>
        )}
        {deadlineX != null && deadlineX >= 0 && deadlineX <= width && (
          <span
            className={`absolute top-[16px] h-2 w-2 rotate-45 ${deadlineLate ? 'bg-red-500' : 'bg-gray-500'}`}
            style={{ left: Math.max(0, deadlineX - 4) }}
            aria-hidden="true"
          />
        )}
      </>
    );
  };

  return (
    <div ref={scrollRef} className={`sched-root relative overflow-auto ${className}`}>
      <div className="relative" style={{ width: `calc(var(--sched-list) + ${width}px)` }}>
        <style>{`.sched-root{--sched-list:150px}@media (min-width:768px){.sched-root{--sched-list:300px}}`}</style>
        {/* cabeçalho (fixo no alto) */}
        <div className="sticky top-0 z-20 flex border-b border-gray-200 bg-gray-50" style={{ height: 48 }}>
          <div className="sticky left-0 z-30 flex w-[150px] md:w-[300px] shrink-0 items-end border-r border-gray-200 bg-gray-50 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            <span className="flex-1 truncate">{listTitle}</span>
            <span className="hidden md:block w-20 text-center" title="O Prazo final da tarefa">Prazo final</span>
          </div>
          <div className="relative shrink-0" style={{ width }}>
            {header.top.map((h) => (
              <div key={h.key} className="absolute top-0 h-6 truncate border-l border-gray-200 px-1.5 pt-1 text-[11px] font-semibold text-gray-600" style={{ left: h.left, width: h.width }}>
                {h.label}
              </div>
            ))}
            {header.bottom.map((h) => (
              <div key={h.key} className={`absolute top-6 h-6 truncate border-l border-gray-100 pt-1 text-center text-[10px] ${h.weekend ? 'text-gray-400' : 'text-gray-500'}`} style={{ left: h.left, width: h.width }}>
                {h.label}
              </div>
            ))}
          </div>
        </div>

        {/* linhas da grade, fins de semana (Dia) e hoje — atrás das barras */}
        <div className="pointer-events-none absolute bottom-0 top-12" style={{ left: 'var(--sched-list)', width }} aria-hidden="true">
          {header.bottom.map((h) => (
            <div key={h.key} className={`absolute bottom-0 top-0 border-l ${h.weekend ? 'border-gray-100 bg-gray-100/70' : 'border-gray-100'}`} style={{ left: h.left, width: view === 'day' ? h.width : 0 }} />
          ))}
          {todayX != null && <div className="absolute bottom-0 top-0 w-0.5 bg-primary-400/70" style={{ left: todayX + (view === 'day' ? px / 2 : 0) }} title="Hoje" />}
        </div>

        {/* linhas */}
        {visibleRows.map((r) => {
          if (r.kind === 'project') {
            const span = projectSpans.get(r.id);
            const b = span ? box(span.start, span.end) : null;
            const isCollapsed = !!collapsed?.has(r.id);
            return (
              <div key={`p-${r.id}`} className="relative flex border-b border-gray-100 bg-gray-50/80" style={{ height: ROW_H }}>
                <button
                  type="button"
                  onClick={() => onToggleProject?.(r.id)}
                  className="sticky left-0 z-10 flex w-[150px] md:w-[300px] shrink-0 items-center gap-2 border-r border-gray-200 bg-gray-50 px-3 text-left"
                  title={`${r.name}${r.progress == null ? '' : ` — progresso ${r.progress}%`} (clique para ${isCollapsed ? 'abrir' : 'recolher'})`}
                  aria-expanded={!isCollapsed}
                >
                  <span className="w-3 shrink-0 text-[10px] text-gray-400">{isCollapsed ? '▶' : '▼'}</span>
                  <span className="min-w-0 flex-1 text-xs font-bold leading-tight text-gray-900 line-clamp-2">{r.name}</span>
                  {r.progress != null && <span className="hidden md:block shrink-0 text-[10px] font-semibold text-gray-500">{r.progress}%</span>}
                </button>
                <div className="relative shrink-0" style={{ width }}>
                  {b && (
                    <div className={`absolute top-[16px] h-2 bg-primary-300/70 ${b.clippedLeft ? '' : 'rounded-l'} ${b.clippedRight ? '' : 'rounded-r'}`} style={{ left: b.left, width: b.width }} />
                  )}
                </div>
              </div>
            );
          }
          const tip = describeTaskRow(r);
          return (
            <div
              key={r.id}
              role="button"
              tabIndex={0}
              onClick={() => onTaskClick(r.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTaskClick(r.id); } }}
              className="group relative flex cursor-pointer border-b border-gray-100 hover:bg-primary-50/40"
              style={{ height: ROW_H }}
              title={tip}
            >
              <div className={`sticky left-0 z-10 flex w-[150px] md:w-[300px] shrink-0 items-center border-r border-gray-200 bg-white group-hover:bg-primary-50 ${r.projectId ? 'pl-7' : 'pl-3'} pr-2`}>
                {/* até 3 linhas (o nome inteiro está na dica) — nunca cortado na borda do período */}
                <span className="min-w-0 flex-1 text-[11.5px] leading-[13px] text-gray-700 line-clamp-3">{r.name}</span>
                <span className="hidden md:block w-20 shrink-0 text-center font-mono text-[11px] text-gray-500">
                  {r.deadlineDay ? formatStoredDay(r.deadlineDay) : '—'}
                </span>
              </div>
              <div className="relative shrink-0" style={{ width }}>
                {renderTaskBars(r)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** A legenda das barras e marcas (a mesma nos dois cronogramas) */
export const ScheduleLegend: React.FC = () => (
  <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-gray-600">
    <span className="flex items-center gap-2">
      <span className="inline-block h-3.5 w-8 rounded border border-gray-400/60 bg-gray-400/20" /> Planejado (o agendamento atual)
    </span>
    <span className="flex items-center gap-2">
      <span className="inline-block h-2 w-8 rounded-sm bg-gray-500" /> Realizado (dias com horas lançadas)
    </span>
    <span className="flex items-center gap-2">
      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#00c875] text-white"><Check size={10} strokeWidth={3} /></span> Concluída
    </span>
    <span className="flex items-center gap-2"><span className="inline-block h-2 w-2 rotate-45 bg-gray-500" /> Prazo final</span>
    <span className="flex items-center gap-2"><span className="inline-block h-3 w-0.5 bg-primary-400" /> Hoje</span>
    <span className="flex items-center gap-1.5 text-gray-500">
      Cor = status:
      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#9ca3af]" title="A Fazer" />
      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#fdab3d]" title="Em Andamento" />
      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0073ea]" title="Em Revisão" />
      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#e2445c]" title="Travado" />
      <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#00c875]" title="Concluído" />
    </span>
  </div>
);

/** "◀ Hoje ▶" — a navegação pela data (a mesma nos dois cronogramas; o passo é o de stepScheduleDate) */
export const ScheduleDateNav: React.FC<{ onStep: (direction: -1 | 1) => void; onToday: () => void }> = ({ onStep, onToday }) => (
  <div className="flex items-center bg-gray-100 p-1 rounded-lg">
    <button type="button" onClick={() => onStep(-1)} title="Voltar" className="px-2 py-1 text-xs font-medium rounded-md text-gray-600 hover:bg-white hover:shadow-sm transition-colors"><ChevronLeft size={14} /></button>
    <button type="button" onClick={onToday} title="Ir para hoje" className="px-3 py-1 text-xs font-medium rounded-md text-gray-600 hover:bg-white hover:shadow-sm transition-colors">Hoje</button>
    <button type="button" onClick={() => onStep(1)} title="Avançar" className="px-2 py-1 text-xs font-medium rounded-md text-gray-600 hover:bg-white hover:shadow-sm transition-colors"><ChevronRight size={14} /></button>
  </div>
);

export default ScheduleTimeline;
