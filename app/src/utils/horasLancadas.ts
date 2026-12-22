// Item 299 (D1) — o texto das horas lançadas nas janelas de exclusão: "2h30 de Lucas Andrade e 15 min de Ana Beatriz
// Ferraz". As horas nunca saem junto com outra coisa; a janela diz quantas são e de quem.

export interface PessoaMinutos {
  userId: string | null;
  name: string;
  minutes: number;
}

/** 15 → "15 min"; 120 → "2h"; 150 → "2h30" */
export const formatHoras = (minutes: number): string => {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

/** "2h de Lucas Andrade, 30 min de Ana e 15 min de Rafael" — as maiores primeiro */
export const descreverPessoas = (people: PessoaMinutos[]): string => {
  const partes = [...people]
    .filter((p) => p.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
    .map((p) => `${formatHoras(p.minutes)} de ${p.name}`);
  if (partes.length <= 1) return partes[0] || '';
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
};

/** "12/11" a partir de uma data do banco ('2026-11-12' ou '2026-11-12T…'); sem data → "sem data" */
export const diaMes = (raw: string | null | undefined): string => {
  if (!raw) return 'sem data';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  return m ? `${m[3]}/${m[2]}` : raw;
};

/** "12/11 e 19/11" */
export const juntarComE = (itens: string[]): string =>
  itens.length <= 1 ? itens[0] || '' : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;

/** Item 299: as horas de uma coisa que não pode ser excluída — "2h30 (2h de Lucas e 30 min de Ana)"; com horas que
 *  esta pessoa não vê (cronômetro rodando de outra pessoa), diz isso. */
export const textoHoras = (h: { minutes: number; people: PessoaMinutos[]; hidden: boolean }): string => {
  if (h.minutes <= 0) return h.hidden ? 'horas lançadas (há um cronômetro em andamento de outra pessoa)' : 'horas lançadas';
  const quem = descreverPessoas(h.people);
  const extra = h.hidden ? '; há também um cronômetro em andamento de outra pessoa' : '';
  return `${formatHoras(h.minutes)} lançadas (${quem}${extra})`;
};

/** Item 299: soma várias (as horas de um projeto, de um setor) numa só, juntando por pessoa */
export const somarHoras = (lista: { minutes: number; people: PessoaMinutos[]; hidden: boolean }[]): { minutes: number; people: PessoaMinutos[]; hidden: boolean } => {
  const people: PessoaMinutos[] = [];
  let minutes = 0;
  let hidden = false;
  for (const h of lista) {
    minutes += h.minutes;
    hidden = hidden || h.hidden;
    for (const p of h.people) {
      const atual = people.find((x) => x.userId === p.userId);
      if (atual) atual.minutes += p.minutes;
      else people.push({ ...p });
    }
  }
  return { minutes, people, hidden };
};
