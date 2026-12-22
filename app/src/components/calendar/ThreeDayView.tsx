import TimeGrid from 'react-big-calendar/lib/TimeGrid';
import { addDays, startOfDay } from 'date-fns';

// Item 280 — A-2b (20/10/2026): a vista "3 dias" do celular (a biblioteca só traz Dia, Semana, Mês e Agenda): a mesma
// grade de horas da Semana, com três colunas a partir do dia escolhido. Anterior/Próximo andam de 3 em 3 dias; o título
// usa o formato da Semana ("20 de out. – 22 de out. de 2026"). Componente "burro": tudo vem do Calendário pelas props.
const ThreeDayView = (props: any) => <TimeGrid {...props} range={ThreeDayView.range(props.date)} eventOffset={15} />;
ThreeDayView.range = (date: Date): Date[] => {
  const first = startOfDay(date);
  return [first, addDays(first, 1), addDays(first, 2)];
};
ThreeDayView.navigate = (date: Date, action: string): Date => {
  if (action === 'PREV') return addDays(date, -3);
  if (action === 'NEXT') return addDays(date, 3);
  return date;
};
ThreeDayView.title = (date: Date, { localizer }: { localizer: { format: (value: unknown, fmt: string) => string } }): string => {
  const first = startOfDay(date);
  return localizer.format({ start: first, end: addDays(first, 2) }, 'dayRangeHeaderFormat');
};

export default ThreeDayView;
