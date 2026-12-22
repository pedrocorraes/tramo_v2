// Item 234 — visual ÚNICO dos "chips" do Header: cronômetro da tarefa (HeaderTimer) e botão do dia (WorkShiftWidget).
// Mesmo fundo, borda, raio, espaçamento, altura e fonte do tempo; só o conteúdo muda. Tom padrão = tema do
// escritório (primary-*); cinza = tarefa pausada que ficou no cabeçalho (Item 278.8); dia em pausa ('amber') = a pílula
// neutra da tarefa pausada com o âmbar só no ponto, que pulsa, e no texto (Item 278.8-b). O ponto pulsa no cronômetro
// ligado e no dia em pausa; quem desligou as animações no sistema (prefers-reduced-motion) vê o ponto parado. O pulsar (animate-ping) é EXCLUSIVO do cronômetro de tarefa ligado —
// o ponto do dia é fixo. Strings completas para o Tailwind enxergar as classes (content inclui .ts).

export type ChipTone = 'primary' | 'amber' | 'gray';

const TONES: Record<ChipTone, { box: string; dot: string; ping: string; title: string; sub: string; time: string; pill: string }> = {
  primary: {
    box: 'bg-primary-50 border-primary-200',
    dot: 'bg-primary-600',
    ping: 'bg-primary-400',
    title: 'text-primary-800',
    sub: 'text-primary-600',
    time: 'text-primary-700',
    pill: 'border-primary-200 text-primary-700 hover:bg-primary-100'
  },
  // Item 278.8-b: texto em amber-800 (6,8:1 sobre o fundo) e amber-700 (4,8:1) — o amber-600 de antes dava 3,1:1
  amber: {
    box: 'bg-gray-50 border-gray-200',
    dot: 'bg-amber-500',
    ping: 'bg-amber-400',
    title: 'text-amber-800',
    sub: 'text-amber-700',
    time: 'text-amber-700',
    pill: 'border-gray-200 text-gray-700 hover:bg-gray-100'
  },
  gray: {
    box: 'bg-gray-50 border-gray-200',
    dot: 'bg-gray-400',
    ping: 'bg-gray-300',
    title: 'text-gray-800',
    sub: 'text-gray-500',
    time: 'text-gray-600',
    pill: 'border-gray-200 text-gray-700 hover:bg-gray-100'
  }
};

export const chipClasses = (tone: ChipTone = 'primary') => ({
  box: `flex items-center gap-2 md:gap-3 h-11 min-w-0 max-w-full rounded-full border pl-3 pr-1.5 shadow-sm ${TONES[tone].box}`,
  dot: `inline-flex h-2.5 w-2.5 rounded-full shrink-0 ${TONES[tone].dot}`,
  // o anel que pulsa por cima do ponto (dentro de um <span class="relative flex h-2.5 w-2.5">); some com animações desligadas
  ping: `absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping motion-reduce:hidden ${TONES[tone].ping}`,
  title: `text-sm font-bold truncate leading-tight ${TONES[tone].title}`,
  sub: `text-[11px] truncate leading-tight ${TONES[tone].sub}`,
  time: `font-mono tabular-nums text-sm md:text-base font-bold shrink-0 ${TONES[tone].time}`,
  pill: `flex items-center gap-1.5 shrink-0 px-2.5 py-1.5 rounded-full bg-white border text-xs font-bold transition-colors disabled:opacity-60 ${TONES[tone].pill}`
});
