import React from 'react';

// Item 274.20 — barra do Calendário (no lugar da barra padrão do react-big-calendar: mesmas classes e botões) com o
// botão "Ocultar fim de semana" em Semana e Mês. Semana sem fim de semana = a vista "work_week" da biblioteca
// (seg–sex), mostrada ao usuário como "Semana"; Mês sem fim de semana é CSS (.cal-hide-weekends). Componente "burro".

export type CalendarUserView = 'month' | 'week' | 'day' | 'agenda' | 'threeDay';
const USER_VIEWS: CalendarUserView[] = ['month', 'week', 'day', 'agenda'];

interface CalendarToolbarProps {
  label: string;
  view: string; // a vista real do calendário (pode ser 'work_week')
  localizer: { messages: Record<string, string> };
  onNavigate: (action: 'PREV' | 'NEXT' | 'TODAY') => void;
  onView: (view: string) => void;
  hideWeekends: boolean;
  onToggleWeekends: () => void;
  /** Item 280 (C-1): no celular só Dia e Agenda, sem o botão de fim de semana */
  mobile?: boolean;
}

const CalendarToolbar: React.FC<CalendarToolbarProps> = ({ label, view, localizer, onNavigate, onView, hideWeekends, onToggleWeekends, mobile = false }) => {
  const messages = localizer.messages;
  const activeView = view === 'work_week' ? 'week' : view;
  // Item 280 — A-2b: no celular, Dia · 3 dias · Mês · Agenda (sem Semana)
  const views: CalendarUserView[] = mobile ? ['day', 'threeDay', 'month', 'agenda'] : USER_VIEWS;
  const showToggle = !mobile && (activeView === 'week' || activeView === 'month');
  return (
    <div className="rbc-toolbar">
      <span className="rbc-btn-group">
        <button type="button" onClick={() => onNavigate('TODAY')}>{messages.today}</button>
        <button type="button" onClick={() => onNavigate('PREV')}>{messages.previous}</button>
        <button type="button" onClick={() => onNavigate('NEXT')}>{messages.next}</button>
      </span>
      <span className="rbc-toolbar-label">{label}</span>
      <span className="rbc-btn-group">
        {views.map((name) => (
          <button type="button" key={name} className={activeView === name ? 'rbc-active' : ''} onClick={() => onView(name)}>
            {messages[name]}
          </button>
        ))}
      </span>
      {showToggle && (
        <span className="rbc-btn-group rbc-weekend-toggle">
          <button
            type="button"
            className={hideWeekends ? 'rbc-active' : ''}
            onClick={onToggleWeekends}
            title={hideWeekends ? 'Voltar a mostrar sábado e domingo' : 'Esconder sábado e domingo (Semana e Mês); fica lembrado neste navegador'}
          >
            {hideWeekends ? 'Mostrar fim de semana' : 'Ocultar fim de semana'}
          </button>
        </span>
      )}
    </div>
  );
};

export default CalendarToolbar;
